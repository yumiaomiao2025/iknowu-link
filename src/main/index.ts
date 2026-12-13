import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  BrowserWindow,
  Tray,
  app,
  dialog,
  globalShortcut,
  ipcMain,
  protocol,
  screen,
  shell,
} from "electron";
import type { Category, DeckItem, DeckSettings, DeckState } from "../shared/types";
import {
  createItemsFromPaths,
  launchDeckItem,
  normalizeTargetKey,
  refreshItemIcons,
  scanDesktopItems,
} from "./shortcuts";
import { externalizeItemIcons, getIconsDir, loadState, saveState } from "./store";
import { createAppTray } from "./tray";

// Read persisted preference before app.whenReady so hardware acceleration toggle works
const bootState = loadState();
if (bootState.settings.lowMemoryMode) {
  app.disableHardwareAcceleration();
}
app.commandLine.appendSwitch("disable-http-cache");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "link-icon",
    privileges: { standard: false, secure: true, bypassCSP: true },
  },
]);

const WINDOW_WIDTH = 824;
const WINDOW_HEIGHT = 508;

let mainWindow: BrowserWindow | null = null;
let tray: (Tray & { updateHotkeyMenu?: (hk: string) => void }) | null = null;
let state: DeckState;
let isQuitting = false;
let suppressBlurHide = false;

function broadcastState(): void {
  mainWindow?.webContents.send("deck:state-changed", state);
}

function positionOnActiveDisplay(win: BrowserWindow): void {
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const { x, y, width, height } = display.workArea;
  const targetX = Math.round(x + (width - WINDOW_WIDTH) / 2);
  const targetY = Math.round(y + (height - WINDOW_HEIGHT) / 2.25);
  win.setBounds({ x: targetX, y: targetY, width: WINDOW_WIDTH, height: WINDOW_HEIGHT });
}

function showWindow(): void {
  if (!mainWindow) return;
  positionOnActiveDisplay(mainWindow);
  mainWindow.show();
  mainWindow.focus();
  mainWindow.webContents.send("deck:shown");
}

function hideWindow(): void {
  if (!mainWindow || !mainWindow.isVisible()) return;
  mainWindow.hide();
}

function toggleWindow(): void {
  if (!mainWindow) return;
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    hideWindow();
  } else {
    showWindow();
  }
}

function registerHotkey(hotkey: string): { ok: boolean; error?: string } {
  globalShortcut.unregisterAll();
  const trimmed = hotkey.trim();
  if (!trimmed) {
    return { ok: false, error: "快捷键不能为空" };
  }
  try {
    const ok = globalShortcut.register(trimmed, () => {
      toggleWindow();
    });
    if (!ok) {
      return { ok: false, error: `快捷键 "${trimmed}" 注册失败（可能已被其他程序占用）` };
    }
    tray?.updateHotkeyMenu?.(trimmed);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function applyAutoStart(enabled: boolean): void {
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: enabled });
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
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
      backgroundThrottling: true,
    },
  });

  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });

  win.on("blur", () => {
    if (state.settings.hideOnBlur && !suppressBlurHide) {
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

async function handleRefreshIcons() {
  const updated = externalizeItemIcons(await refreshItemIcons(state.items)).items;
  state = { ...state, items: updated };
  saveState(state);
  broadcastState();
  return state;
}

function registerIpcHandlers(): void {
  ipcMain.handle("deck:getState", () => state);

  ipcMain.handle("deck:hide", () => {
    hideWindow();
  });

  ipcMain.handle("deck:setPinWindow", (_e, pinned: boolean) => {
    suppressBlurHide = pinned;
  });

  ipcMain.handle("deck:launch", async (_e, id: string) => {
    const item = state.items.find((i) => i.id === id);
    if (!item) return { ok: false, error: "项目不存在" };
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
    ) => {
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
        pinned: Boolean(payload.pinned),
        launchCount: 0,
        createdAt: Date.now(),
      };
      state = { ...state, items: [...state.items, item] };
      saveState(state);
      broadcastState();
      return { added: 1, skipped: 0, state };
    }
  );

  ipcMain.handle("deck:pickFiles", async (_e, categoryId: string) => {
    suppressBlurHide = true;
    try {
      const res = await dialog.showOpenDialog(mainWindow!, {
        title: "选择要添加的软件或快捷方式",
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
        title: "选择要添加的文件夹",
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
    state = { ...state, settings: nextSettings };
    saveState(state);
    broadcastState();
    return { ok: true, state };
  });

  ipcMain.handle("deck:revealItem", (_e, id: string) => {
    const item = state.items.find((i) => i.id === id);
    if (!item || /^[a-z]+:\/\//i.test(item.target)) return;
    shell.showItemInFolder(item.target);
  });

  ipcMain.handle("deck:refreshIcons", () => handleRefreshIcons());

  ipcMain.handle("deck:relaunch", () => {
    isQuitting = true;
    app.relaunch();
    app.quit();
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    showWindow();
  });

  void app.whenReady().then(() => {
    protocol.handle("link-icon", (req) => {
      const fileName = path.basename(req.url.replace(/^link-icon:\/\//i, "").split("?")[0]);
      const fullPath = path.join(getIconsDir(), fileName);
      if (!fileName || !fs.existsSync(fullPath)) {
        return new Response(null, { status: 404 });
      }
      const data = fs.readFileSync(fullPath);
      return new Response(data, {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    });

    state = bootState;
    registerIpcHandlers();
    mainWindow = createWindow();
    tray = createAppTray(state.settings.hotkey, {
      onToggle: toggleWindow,
      onImportDesktop: () => {
        showWindow();
        void handleImportDesktop();
      },
      onOpenSettings: () => {
        showWindow();
        mainWindow?.webContents.send("deck:open-settings");
      },
      onQuit: () => {
        isQuitting = true;
        app.quit();
      },
    });
    registerHotkey(state.settings.hotkey);
  });

  app.on("will-quit", () => {
    globalShortcut.unregisterAll();
  });

  app.on("window-all-closed", () => {
    // Keep alive in system tray on Windows
  });
}
