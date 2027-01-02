import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BrowserWindow,
  app,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  nativeTheme,
  protocol,
  screen,
  shell,
} from "electron";
import { resolveLocale, t } from "../shared/i18n";
import type {
  Category,
  ClipboardAddResult,
  DeckItem,
  DeckSettings,
  DeckState,
  DisplayInfo,
  InstalledAppEntry,
  Locale,
} from "../shared/types";
import {
  clearInstalledAppsCache,
  createDeckItemFromInstalledApp,
  listInstalledApps,
} from "./installedApps";
import {
  createItemsFromPaths,
  launchDeckItem,
  normalizeTargetKey,
  refreshItemIcons,
  scanDesktopItems,
} from "./shortcuts";
import {
  externalizeItemIcons,
  getBackgroundsDir,
  getIconsDir,
  loadState,
  pruneOrphanAssets,
  saveState,
} from "./store";
import { createAppTray, type AppTray } from "./tray";
import {
  checkForUpdates,
  didLastSilentCheckFail,
  downloadUpdate,
  getUpdateState,
  initUpdater,
  installUpdate,
  openReleasePage,
} from "./updater";

// Read persisted preference before app.whenReady so hardware acceleration toggle works
const bootState = loadState();
if (bootState.settings.lowMemoryMode) {
  app.disableHardwareAcceleration();
}
app.commandLine.appendSwitch("disable-http-cache");
app.commandLine.appendSwitch("disable-smooth-scrolling");
app.commandLine.appendSwitch("js-flags", "--max-old-space-size=192");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "link-icon",
    privileges: { standard: false, secure: true, bypassCSP: true },
  },
  {
    scheme: "link-bg",
    privileges: { standard: false, secure: true, bypassCSP: true },
  },
]);

const WINDOW_WIDTH = 864;
const WINDOW_HEIGHT = 548;
const IDLE_COLD_SLEEP_MS = 2 * 60 * 1000;
const STARTUP_PRUNE_DELAY_MS = 30 * 1000;
const STARTUP_UPDATE_DELAY_MS = 15 * 1000;
const STARTUP_UPDATE_RETRY_MS = 2 * 60 * 1000;
const PERIODIC_UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000;
const AUTO_START_ARG = "--hidden";
const launchedHidden = process.argv.includes(AUTO_START_ARG);

let mainWindow: BrowserWindow | null = null;
let tray: AppTray | null = null;
let state: DeckState;
let isQuitting = false;
let suppressBlurHide = false;
let isWindowShown = false;
let idleSleepTimer: ReturnType<typeof setTimeout> | null = null;
let startupPruneTimer: ReturnType<typeof setTimeout> | null = null;
let startupUpdateTimer: ReturnType<typeof setTimeout> | null = null;
let startupRetryTimer: ReturnType<typeof setTimeout> | null = null;
let periodicUpdateTimer: ReturnType<typeof setInterval> | null = null;

function currentLocale(): Locale {
  return resolveLocale(state?.settings.language, app.getLocale());
}

function broadcastState(): void {
  mainWindow?.webContents.send("deck:state-changed", state);
}

function getDisplayList(): DisplayInfo[] {
  const locale = currentLocale();
  const primaryId = screen.getPrimaryDisplay().id;
  const sorted = [...screen.getAllDisplays()].sort((a, b) => {
    if (a.id === primaryId) return -1;
    if (b.id === primaryId) return 1;
    return a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y;
  });
  return sorted.map((d, idx) => ({
    id: d.id,
    label: d.label?.trim() || t(locale, "display.fallbackName", { index: idx + 1 }),
    width: Math.round(d.bounds.width * d.scaleFactor),
    height: Math.round(d.bounds.height * d.scaleFactor),
    isPrimary: d.id === primaryId,
  }));
}

function broadcastDisplays(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("deck:displays-changed", getDisplayList());
  }
}

function resolveTargetDisplay(): Electron.Display {
  const mode = state?.settings.displayMode ?? "cursor";
  if (mode === "primary") {
    return screen.getPrimaryDisplay();
  }
  if (mode === "fixed" && state?.settings.displayId !== undefined) {
    const matched = screen.getAllDisplays().find((d) => d.id === state.settings.displayId);
    if (matched) return matched;
    return screen.getPrimaryDisplay();
  }
  const cursor = screen.getCursorScreenPoint();
  return screen.getDisplayNearestPoint(cursor);
}

function getTargetPosition(): { x: number; y: number } {
  const display = resolveTargetDisplay();
  const { x, y, width, height } = display.workArea;
  return {
    x: Math.round(x + (width - WINDOW_WIDTH) / 2),
    y: Math.round(y + (height - WINDOW_HEIGHT) / 2.25),
  };
}

function positionOnActiveDisplay(win: BrowserWindow): void {
  const { x: targetX, y: targetY } = getTargetPosition();
  const bounds = win.getBounds();
  if (bounds.width !== WINDOW_WIDTH || bounds.height !== WINDOW_HEIGHT) {
    win.setBounds({ x: targetX, y: targetY, width: WINDOW_WIDTH, height: WINDOW_HEIGHT });
  } else if (bounds.x !== targetX || bounds.y !== targetY) {
    win.setPosition(targetX, targetY);
  }
}

function clearIdleSleepTimer(): void {
  if (idleSleepTimer) {
    clearTimeout(idleSleepTimer);
    idleSleepTimer = null;
  }
}

function showWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  clearIdleSleepTimer();
  isWindowShown = true;
  positionOnActiveDisplay(mainWindow);
  mainWindow.setIgnoreMouseEvents(false);
  mainWindow.setAlwaysOnTop(true);

  if (mainWindow.isVisible()) {
    // Hot path: surface is already alive in memory -> unhide DOM immediately (<16ms)
    mainWindow.webContents.send("deck:shown");
    mainWindow.focus();
  } else {
    // Cold path: first startup or waking from idle sleep (surface is already transparent)
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send("deck:shown");
  }
}

function hideWindow(cold = false): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  clearIdleSleepTimer();
  const wasShown = isWindowShown;
  isWindowShown = false;

  if (!mainWindow.isVisible()) return;

  if (cold || mainWindow.webContents.isDestroyed()) {
    mainWindow.setIgnoreMouseEvents(true);
    mainWindow.setAlwaysOnTop(false);
    mainWindow.hide();
    return;
  }

  if (!wasShown) return;

  // Hot-hide: keep surface warm for instant next show, while becoming completely
  // transparent, click-through, and returning focus to the underlying window.
  mainWindow.setIgnoreMouseEvents(true);
  mainWindow.webContents.send("deck:hot-hide");
  mainWindow.setAlwaysOnTop(false);
  if (mainWindow.isFocused()) {
    mainWindow.blur();
  }

  // Cold-sleep after inactivity to release surface VRAM and decoded caches when idle or gaming
  idleSleepTimer = setTimeout(() => {
    idleSleepTimer = null;
    if (!isWindowShown && mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
      mainWindow.hide();
      clearInstalledAppsCache();
      void mainWindow.webContents.session.clearCache().catch(() => {});
    }
  }, IDLE_COLD_SLEEP_MS);
}

function toggleWindow(): void {
  if (!mainWindow) return;
  if (isWindowShown && mainWindow.isVisible() && mainWindow.isFocused()) {
    hideWindow();
  } else {
    showWindow();
  }
}

function registerHotkey(hotkey: string): { ok: boolean; error?: string } {
  const locale = currentLocale();
  globalShortcut.unregisterAll();
  const trimmed = hotkey.trim();
  if (!trimmed) {
    return { ok: false, error: t(locale, "error.hotkeyEmpty") };
  }
  try {
    const ok = globalShortcut.register(trimmed, () => {
      toggleWindow();
    });
    if (!ok) {
      return { ok: false, error: t(locale, "error.hotkeyRegisterFailed", { hotkey: trimmed }) };
    }
    tray?.updateTrayMenu(trimmed, locale, getUpdateState());
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function applyAutoStart(enabled: boolean): void {
  if (!app.isPackaged) return;
  app.setLoginItemSettings({
    openAtLogin: enabled,
    path: process.execPath,
    args: enabled ? [AUTO_START_ARG] : [],
  });
}

function createWindow(): BrowserWindow {
  const { x, y } = getTargetPosition();
  const win = new BrowserWindow({
    x,
    y,
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });

  win.on("blur", () => {
    if (isWindowShown && state.settings.hideOnBlur && !suppressBlurHide) {
      hideWindow();
    }
  });

  win.on("close", (e) => {
    if (!isQuitting) {
      e.preventDefault();
      hideWindow();
    }
  });

  const devUrl = process.env["ELECTRON_RENDERER_URL"];
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }

  win.once("ready-to-show", () => {
    if (launchedHidden) {
      win.setIgnoreMouseEvents(true);
      win.setAlwaysOnTop(false);
      win.webContents.send("deck:hot-hide");
      return;
    }
    showWindow();
  });

  return win;
}

async function handleImportDesktop() {
  const existingKeys = new Set(state.items.map((item) => normalizeTargetKey(item.target)));
  const beforeCount = state.items.length;
  const newItems = externalizeItemIcons(await scanDesktopItems(existingKeys)).items;
  if (newItems.length > 0) {
    state = { ...state, items: [...state.items, ...newItems] };
    saveState(state);
    broadcastState();
  }
  return {
    added: newItems.length,
    skipped: beforeCount > 0 && newItems.length === 0 ? 1 : 0,
    state,
  };
}

async function handleAddPaths(paths: string[], categoryId: string) {
  const existingKeys = new Set(state.items.map((item) => normalizeTargetKey(item.target)));
  const added: DeckItem[] = [];
  let skipped = 0;

  const activeCatObj = state.categories.find((c) => c.id === categoryId);
  const isTagTarget = activeCatObj?.mode === "tag";
  const targetCategory =
    categoryId === "all" || categoryId === "pinned" || isTagTarget
      ? undefined
      : categoryId;

  const created = externalizeItemIcons(
    await createItemsFromPaths(paths, targetCategory, !targetCategory)
  ).items;
  for (const item of created) {
    const key = normalizeTargetKey(item.target);
    if (existingKeys.has(key)) {
      skipped++;
      continue;
    }
    if (categoryId === "pinned") {
      item.pinned = true;
    }
    if (isTagTarget && activeCatObj) {
      item.tagIds = [activeCatObj.id];
    }
    existingKeys.add(key);
    added.push(item);
  }
  skipped += Math.max(0, paths.length - created.length);

  if (added.length > 0) {
    state = { ...state, items: [...state.items, ...added] };
    saveState(state);
    broadcastState();
  }

  return { added: added.length, skipped, state };
}

async function handleAddInstalledApp(entry: InstalledAppEntry, categoryId: string) {
  const existingKeys = new Set(state.items.map((item) => normalizeTargetKey(item.target)));
  const key = normalizeTargetKey(entry.target);
  if (existingKeys.has(key)) {
    return { added: 0, skipped: 1, state };
  }

  const activeCatObj = state.categories.find((c) => c.id === categoryId);
  const isTagTarget = activeCatObj?.mode === "tag";
  const targetCategory =
    categoryId === "all" || categoryId === "pinned" || isTagTarget ? undefined : categoryId;

  const rawItem = await createDeckItemFromInstalledApp(entry, targetCategory, !targetCategory);
  const item = externalizeItemIcons([rawItem]).items[0];
  if (categoryId === "pinned") {
    item.pinned = true;
  }
  if (isTagTarget && activeCatObj) {
    item.tagIds = [activeCatObj.id];
  }

  state = { ...state, items: [...state.items, item] };
  saveState(state);
  broadcastState();
  return { added: 1, skipped: 0, state };
}

function addUrlToState(payload: {
  name: string;
  url: string;
  categoryId: string;
  pinned?: boolean;
}) {
  const rawUrl = payload.url.trim();
  const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  const name = payload.name.trim() || url.replace(/^https?:\/\//i, "").split("/")[0];
  const existingKeys = new Set(state.items.map((item) => normalizeTargetKey(item.target)));
  if (existingKeys.has(normalizeTargetKey(url))) {
    return { added: 0, skipped: 1, state };
  }
  const groupCats = state.categories.filter((c) => c.mode !== "tag");
  const fallbackCat = groupCats[0]?.id ?? state.categories[0]?.id ?? "tools";
  const chosen = state.categories.find((c) => c.id === payload.categoryId);
  const isTag = chosen?.mode === "tag";
  const item: DeckItem = {
    id: crypto.randomUUID(),
    name,
    target: url,
    kind: "url",
    categoryId: !isTag && chosen ? chosen.id : fallbackCat,
    tagIds: isTag && chosen ? [chosen.id] : [],
    pinned: Boolean(payload.pinned || payload.categoryId === "pinned"),
    launchCount: 0,
    createdAt: Date.now(),
  };
  state = { ...state, items: [...state.items, item] };
  saveState(state);
  broadcastState();
  return { added: 1, skipped: 0, state };
}

async function readNativeClipboardFiles(): Promise<string[]> {
  const found: string[] = [];
  const pushIfExists = (raw: string) => {
    const p = raw.trim();
    if (!p || !fs.existsSync(p)) return;
    if (!found.some((x) => x.toLowerCase() === p.toLowerCase())) {
      found.push(p);
    }
  };

  try {
    const items = await clipboard.read();
    for (const item of items) {
      if (item.types.includes("text/uri-list")) {
        const blob = await item.getType("text/uri-list");
        if ("text" in blob) {
          const uriList = await blob.text();
          for (const line of uriList.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (trimmed.startsWith("file://")) {
              try {
                pushIfExists(fileURLToPath(trimmed));
              } catch {
                // ignore malformed URI
              }
            }
          }
        }
      }

      if (found.length === 0 && process.platform === "win32") {
        const fileNameWType = item.types.find((tp) => /FileNameW/i.test(tp));
        if (fileNameWType) {
          const blob = await item.getType(fileNameWType);
          if ("arrayBuffer" in blob) {
            const buf = Buffer.from(await blob.arrayBuffer());
            const decoded = buf.toString("utf16le").replace(/\0+$/, "");
            pushIfExists(decoded);
          }
        }
      }
    }
  } catch {
    // ignore clipboard read failure
  }

  return found;
}

async function handlePasteClipboard(
  categoryId: string,
  rawText?: string
): Promise<ClipboardAddResult> {
  if (!rawText) {
    const copiedFiles = await readNativeClipboardFiles();
    if (copiedFiles.length > 0) {
      const res = await handleAddPaths(copiedFiles, categoryId);
      return { handled: true, added: res.added, skipped: res.skipped, state: res.state };
    }
  }

  const text = (rawText ?? (await clipboard.readText()) ?? "").trim();
  if (!text) {
    return { handled: false, added: 0, skipped: 0, state };
  }

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^["'](.*)["']$/, "$1").trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { handled: false, added: 0, skipped: 0, state };
  }

  const localPaths: string[] = [];
  const webUrls: string[] = [];
  let missingPathCount = 0;

  for (const line of lines) {
    if (/^https?:\/\/\S+$/i.test(line)) {
      webUrls.push(line);
    } else if (/^([a-zA-Z]:[\\/]|\\\\)/.test(line)) {
      if (fs.existsSync(line)) {
        localPaths.push(line);
      } else {
        missingPathCount += 1;
      }
    } else {
      // Contains ordinary non-path text -> let normal search input paste handle it
      return { handled: false, added: 0, skipped: 0, state };
    }
  }

  if (localPaths.length === 0 && webUrls.length === 0) {
    return {
      handled: true,
      added: 0,
      skipped: 0,
      invalid: missingPathCount > 0,
      state,
    };
  }

  let totalAdded = 0;
  let totalSkipped = 0;

  if (localPaths.length > 0) {
    const res = await handleAddPaths(localPaths, categoryId);
    totalAdded += res.added;
    totalSkipped += res.skipped;
  }

  for (const url of webUrls) {
    const res = addUrlToState({ name: "", url, categoryId });
    totalAdded += res.added;
    totalSkipped += res.skipped;
  }

  return { handled: true, added: totalAdded, skipped: totalSkipped, state };
}

async function handleRefreshIcons() {
  const updated = externalizeItemIcons(await refreshItemIcons(state.items)).items;
  state = { ...state, items: updated };
  saveState(state);
  pruneOrphanAssets(state.items, state.settings.backgroundImage);
  broadcastState();
  return state;
}

function importBackgroundImageFile(sourcePath: string): string | null {
  if (!sourcePath || !fs.existsSync(sourcePath)) return null;
  const ext = path.extname(sourcePath).toLowerCase();
  const dir = getBackgroundsDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  let outBuf: Buffer | null = null;
  let outExt = ".jpg";

  const img = nativeImage.createFromPath(sourcePath);
  if (!img.isEmpty()) {
    const { width, height } = img.getSize();
    const maxEdge = 1600;
    const processed =
      width > maxEdge || height > maxEdge
        ? width >= height
          ? img.resize({ width: maxEdge, quality: "better" })
          : img.resize({ height: maxEdge, quality: "better" })
        : img;
    if (ext === ".png") {
      outBuf = processed.toPNG();
      outExt = ".png";
    } else {
      outBuf = processed.toJPEG(88);
      outExt = ".jpg";
    }
  } else if (ext === ".webp" || ext === ".png" || ext === ".jpg" || ext === ".jpeg") {
    // Fallback for formats (like animated/unusual WebP) nativeImage couldn't decode directly
    outBuf = fs.readFileSync(sourcePath);
    outExt = ext === ".jpeg" ? ".jpg" : ext;
  }

  if (!outBuf || outBuf.length === 0) return null;
  const hash = crypto.createHash("sha1").update(outBuf).digest("hex").slice(0, 14);
  const fileName = `bg-${hash}${outExt}`;
  const fullPath = path.join(dir, fileName);
  if (!fs.existsSync(fullPath)) {
    fs.writeFileSync(fullPath, outBuf);
  }
  return `link-bg://${fileName}`;
}

function registerIpcHandlers(): void {
  ipcMain.handle("deck:getState", () => state);

  ipcMain.handle("deck:getDisplays", () => getDisplayList());

  ipcMain.handle("deck:hide", () => {
    hideWindow();
  });

  ipcMain.handle("deck:setPinWindow", (_e, pinned: boolean) => {
    suppressBlurHide = pinned;
  });

  ipcMain.handle("deck:launch", async (_e, id: string) => {
    const item = state.items.find((i) => i.id === id);
    if (!item) return { ok: false, error: t(currentLocale(), "error.itemNotFound") };
    const result = await launchDeckItem(item);
    if (result.ok) {
      state = {
        ...state,
        items: state.items.map((i) =>
          i.id === id ? { ...i, launchCount: i.launchCount + 1 } : i
        ),
      };
      saveState(state);
      broadcastState();
      if (state.settings.hideOnLaunch) {
        hideWindow();
      }
    }
    return result;
  });

  ipcMain.handle("deck:importDesktop", () => handleImportDesktop());

  ipcMain.handle("deck:addPaths", (_e, paths: string[], categoryId: string) =>
    handleAddPaths(paths, categoryId)
  );

  ipcMain.handle(
    "deck:addUrl",
    (
      _e,
      payload: { name: string; url: string; categoryId: string; pinned?: boolean }
    ) => addUrlToState(payload)
  );

  ipcMain.handle("deck:pasteClipboard", (_e, categoryId: string, rawText?: string) =>
    handlePasteClipboard(categoryId, rawText)
  );

  ipcMain.handle("deck:listInstalledApps", (_e, forceRefresh = false) =>
    listInstalledApps(Boolean(forceRefresh))
  );

  ipcMain.handle(
    "deck:addInstalledApp",
    (_e, entry: InstalledAppEntry, categoryId: string) => handleAddInstalledApp(entry, categoryId)
  );

  ipcMain.handle("deck:pickFiles", async (_e, categoryId: string) => {
    suppressBlurHide = true;
    try {
      const res = await dialog.showOpenDialog(mainWindow!, {
        title: t(currentLocale(), "dialog.pickFiles"),
        properties: ["openFile", "multiSelections"],
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { added: 0, skipped: 0, state };
      }
      return await handleAddPaths(res.filePaths, categoryId);
    } finally {
      suppressBlurHide = false;
      mainWindow?.focus();
    }
  });

  ipcMain.handle("deck:pickFolder", async (_e, categoryId: string) => {
    suppressBlurHide = true;
    try {
      const res = await dialog.showOpenDialog(mainWindow!, {
        title: t(currentLocale(), "dialog.pickFolder"),
        properties: ["openDirectory", "multiSelections"],
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { added: 0, skipped: 0, state };
      }
      return await handleAddPaths(res.filePaths, categoryId);
    } finally {
      suppressBlurHide = false;
      mainWindow?.focus();
    }
  });

  ipcMain.handle(
    "deck:updateItem",
    (
      _e,
      id: string,
      patch: Partial<Pick<DeckItem, "name" | "categoryId" | "tagIds" | "pinned" | "target" | "args">>
    ) => {
      state = {
        ...state,
        items: state.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      };
      saveState(state);
      broadcastState();
      return state;
    }
  );

  ipcMain.handle("deck:deleteItem", (_e, id: string) => {
    state = {
      ...state,
      items: state.items.filter((item) => item.id !== id),
    };
    saveState(state);
    broadcastState();
    return state;
  });

  ipcMain.handle("deck:reorderItems", (_e, orderedIds: string[]) => {
    const byId = new Map(state.items.map((item) => [item.id, item]));
    const nextItems: DeckItem[] = [];
    for (const id of orderedIds) {
      const found = byId.get(id);
      if (found) {
        nextItems.push(found);
        byId.delete(id);
      }
    }
    for (const remaining of byId.values()) {
      nextItems.push(remaining);
    }
    state = { ...state, items: nextItems };
    saveState(state);
    broadcastState();
    return state;
  });

  ipcMain.handle("deck:clearAllItems", () => {
    state = { ...state, items: [] };
    saveState(state);
    pruneOrphanAssets(state.items, state.settings.backgroundImage);
    broadcastState();
    return state;
  });

  ipcMain.handle("deck:saveCategories", (_e, categories: Category[]) => {
    const groupIds = new Set(categories.filter((c) => c.mode !== "tag").map((c) => c.id));
    const tagIdsSet = new Set(categories.filter((c) => c.mode === "tag").map((c) => c.id));
    const fallbackId = categories.find((c) => c.mode !== "tag")?.id ?? categories[0]?.id ?? "tools";
    state = {
      ...state,
      categories,
      items: state.items.map((item) => ({
        ...item,
        categoryId: groupIds.has(item.categoryId) ? item.categoryId : fallbackId,
        tagIds: (item.tagIds ?? []).filter((tid) => tagIdsSet.has(tid)),
      })),
    };
    saveState(state);
    broadcastState();
    return state;
  });

  ipcMain.handle("deck:updateSettings", (_e, patch: Partial<DeckSettings>) => {
    const nextSettings: DeckSettings = { ...state.settings, ...patch };
    if (patch.hotkey !== undefined && patch.hotkey !== state.settings.hotkey) {
      const reg = registerHotkey(nextSettings.hotkey);
      if (!reg.ok) {
        // Restore previous hotkey
        registerHotkey(state.settings.hotkey);
        return { ok: false, error: reg.error, state };
      }
    }
    if (patch.autoStart !== undefined) {
      applyAutoStart(patch.autoStart);
    }
    if (patch.theme !== undefined) {
      nativeTheme.themeSource = nextSettings.theme;
    }
    state = { ...state, settings: nextSettings };
    saveState(state);
    if ("backgroundImage" in patch) {
      pruneOrphanAssets(state.items, state.settings.backgroundImage);
    }
    broadcastState();
    if (patch.language !== undefined) {
      tray?.updateTrayMenu(state.settings.hotkey, currentLocale(), getUpdateState());
      broadcastDisplays();
    }
    if (
      (patch.displayMode !== undefined || patch.displayId !== undefined) &&
      isWindowShown &&
      mainWindow &&
      !mainWindow.isDestroyed()
    ) {
      positionOnActiveDisplay(mainWindow);
    }
    return { ok: true, state };
  });

  ipcMain.handle("deck:pickBackgroundImage", async () => {
    suppressBlurHide = true;
    try {
      const locale = currentLocale();
      const res = await dialog.showOpenDialog(mainWindow!, {
        title: t(locale, "dialog.pickBackground"),
        properties: ["openFile"],
        filters: [
          {
            name: t(locale, "dialog.imageFilter"),
            extensions: ["png", "jpg", "jpeg", "webp"],
          },
        ],
      });
      if (res.canceled || res.filePaths.length === 0) {
        return { ok: false, canceled: true, state };
      }
      const bgUrl = importBackgroundImageFile(res.filePaths[0]);
      if (!bgUrl) {
        return { ok: false, error: t(locale, "toast.bgInvalid"), state };
      }
      state = {
        ...state,
        settings: {
          ...state.settings,
          backgroundImage: bgUrl,
        },
      };
      saveState(state);
      pruneOrphanAssets(state.items, state.settings.backgroundImage);
      broadcastState();
      return { ok: true, state };
    } finally {
      suppressBlurHide = false;
      mainWindow?.focus();
    }
  });

  ipcMain.handle("deck:clearBackgroundImage", () => {
    state = {
      ...state,
      settings: {
        ...state.settings,
        backgroundImage: undefined,
      },
    };
    saveState(state);
    pruneOrphanAssets(state.items, undefined);
    broadcastState();
    return state;
  });

  ipcMain.handle("deck:revealItem", (_e, id: string) => {
    const item = state.items.find((i) => i.id === id);
    if (!item || /^[a-z]+:\/\//i.test(item.target)) return;
    shell.showItemInFolder(item.target);
  });

  ipcMain.handle("deck:refreshIcons", () => handleRefreshIcons());

  ipcMain.handle("deck:relaunch", () => {
    isQuitting = true;
    const args = process.argv.slice(1).filter((arg) => arg !== AUTO_START_ARG);
    app.relaunch({ args });
    app.quit();
  });

  ipcMain.handle("deck:getUpdateState", () => getUpdateState());
  ipcMain.handle("deck:checkForUpdates", () => checkForUpdates(false));
  ipcMain.handle("deck:downloadUpdate", () => downloadUpdate());
  ipcMain.handle("deck:installUpdate", () => {
    installUpdate();
  });
  ipcMain.handle("deck:openReleasePage", () => openReleasePage());
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    showWindow();
  });

  void app.whenReady().then(() => {
    protocol.handle("link-icon", async (req) => {
      const fileName = path.basename(req.url.replace(/^link-icon:\/\//i, "").split("?")[0]);
      const fullPath = path.join(getIconsDir(), fileName);
      if (!fileName) return new Response(null, { status: 404 });
      try {
        const data = await fs.promises.readFile(fullPath);
        return new Response(data, {
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      } catch {
        return new Response(null, { status: 404 });
      }
    });

    protocol.handle("link-bg", async (req) => {
      const fileName = path.basename(req.url.replace(/^link-bg:\/\//i, "").split("?")[0]);
      const fullPath = path.join(getBackgroundsDir(), fileName);
      if (!fileName) return new Response(null, { status: 404 });
      try {
        const data = await fs.promises.readFile(fullPath);
        const ext = path.extname(fileName).toLowerCase();
        const mime =
          ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
        return new Response(data, {
          headers: {
            "Content-Type": mime,
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      } catch {
        return new Response(null, { status: 404 });
      }
    });

    state = bootState;
    nativeTheme.themeSource = state.settings.theme;
    if (state.settings.autoStart) {
      // Ensure existing Windows login item entry includes --hidden for silent boot
      applyAutoStart(true);
    }
    startupPruneTimer = setTimeout(() => {
      startupPruneTimer = null;
      pruneOrphanAssets(state.items, state.settings.backgroundImage);
    }, STARTUP_PRUNE_DELAY_MS);
    registerIpcHandlers();
    mainWindow = createWindow();
    screen.on("display-added", broadcastDisplays);
    screen.on("display-removed", broadcastDisplays);
    screen.on("display-metrics-changed", broadcastDisplays);

    initUpdater({
      onStateChanged: (next) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("deck:update-state", next);
        }
        tray?.updateTrayMenu(state.settings.hotkey, currentLocale(), next);
      },
      onBeforeQuitInstall: () => {
        isQuitting = true;
      },
      getLocale: currentLocale,
    });
    if (app.isPackaged) {
      startupUpdateTimer = setTimeout(() => {
        startupUpdateTimer = null;
        void checkForUpdates(true).then(() => {
          if (didLastSilentCheckFail()) {
            startupRetryTimer = setTimeout(() => {
              startupRetryTimer = null;
              void checkForUpdates(true);
            }, STARTUP_UPDATE_RETRY_MS);
          }
        });
      }, STARTUP_UPDATE_DELAY_MS);

      periodicUpdateTimer = setInterval(() => {
        void checkForUpdates(true);
      }, PERIODIC_UPDATE_INTERVAL_MS);
    }

    tray = createAppTray(state.settings.hotkey, currentLocale(), {
      onToggle: toggleWindow,
      onImportDesktop: () => {
        showWindow();
        void handleImportDesktop();
      },
      onOpenSettings: () => {
        showWindow();
        mainWindow?.webContents.send("deck:open-settings");
      },
      onOpenUpdate: () => {
        showWindow();
        mainWindow?.webContents.send("deck:open-settings", "update");
      },
      onInstallUpdate: () => {
        installUpdate();
      },
      onQuit: () => {
        isQuitting = true;
        app.quit();
      },
    });
    registerHotkey(state.settings.hotkey);
  });

  app.on("will-quit", () => {
    clearIdleSleepTimer();
    if (startupPruneTimer) {
      clearTimeout(startupPruneTimer);
      startupPruneTimer = null;
    }
    if (startupUpdateTimer) {
      clearTimeout(startupUpdateTimer);
      startupUpdateTimer = null;
    }
    if (startupRetryTimer) {
      clearTimeout(startupRetryTimer);
      startupRetryTimer = null;
    }
    if (periodicUpdateTimer) {
      clearInterval(periodicUpdateTimer);
      periodicUpdateTimer = null;
    }
    globalShortcut.unregisterAll();
  });

  app.on("window-all-closed", () => {
    // Keep alive in system tray on Windows
  });
}
