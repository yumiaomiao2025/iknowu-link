import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { app } from "electron";
import type {
  BackgroundPresetId,
  Category,
  DeckItem,
  DeckSettings,
  DeckState,
  LanguageMode,
  PinnedMode,
  ThemeMode,
} from "../shared/types";
import { getDefaultCategoryName, resolveLocale } from "../shared/i18n";

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "dev", name: "开发", mode: "group" },
  { id: "tools", name: "工具", mode: "group" },
  { id: "games", name: "游戏", mode: "group" },
];

const VALID_BG_PRESETS = new Set<BackgroundPresetId>([
  "none",
  "aurora",
  "mist",
  "sunset",
  "forest",
  "lavender",
]);

export const DEFAULT_SETTINGS: DeckSettings = {
  hotkey: "Alt+Q",
  language: "system",
  theme: "dark",
  backgroundPreset: "none",
  backgroundBlur: 4,
  backgroundMask: 0.52,
  autoStart: false,
  hideOnBlur: true,
  hideOnLaunch: true,
  showPinned: true,
  pinnedMode: "manual",
  lowMemoryMode: false,
  displayMode: "cursor",
  opacity: 0.96,
  columns: 5,
};

function getStorePath(): string {
  return path.join(app.getPath("userData"), "link-data.json");
}

export function getIconsDir(): string {
  return path.join(app.getPath("userData"), "icons");
}

export function getBackgroundsDir(): string {
  return path.join(app.getPath("userData"), "backgrounds");
}

export function pruneOrphanAssets(items: DeckItem[], activeBackgroundImage?: string): void {
  try {
    const iconsDir = getIconsDir();
    if (fs.existsSync(iconsDir)) {
      const referenced = new Set<string>();
      for (const item of items) {
        if (item.iconDataUrl?.startsWith("link-icon://")) {
          referenced.add(path.basename(item.iconDataUrl.slice("link-icon://".length).split("?")[0]));
        }
      }
      for (const entry of fs.readdirSync(iconsDir)) {
        if (!referenced.has(entry)) {
          fs.rmSync(path.join(iconsDir, entry), { force: true });
        }
      }
    }
  } catch {
    // ignore cleanup failures
  }

  try {
    const bgDir = getBackgroundsDir();
    if (fs.existsSync(bgDir)) {
      const activeName = activeBackgroundImage?.startsWith("link-bg://")
        ? path.basename(activeBackgroundImage.slice("link-bg://".length).split("?")[0])
        : null;
      for (const entry of fs.readdirSync(bgDir)) {
        if (entry !== activeName) {
          fs.rmSync(path.join(bgDir, entry), { force: true });
        }
      }
    }
  } catch {
    // ignore cleanup failures
  }
}

function externalizeDataUrl(iconDataUrl?: string): { url?: string; changed: boolean } {
  if (!iconDataUrl || !iconDataUrl.startsWith("data:image/png;base64,")) {
    return { url: iconDataUrl, changed: false };
  }
  const b64 = iconDataUrl.slice("data:image/png;base64,".length);
  const buf = Buffer.from(b64, "base64");
  const hash = crypto.createHash("sha1").update(buf).digest("hex").slice(0, 16);
  const fileName = `${hash}.png`;
  const dir = getIconsDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const fullPath = path.join(dir, fileName);
  if (!fs.existsSync(fullPath)) {
    fs.writeFileSync(fullPath, buf);
  }
  return { url: `link-icon://${fileName}`, changed: true };
}

export function externalizeItemIcons(items: DeckItem[]): { items: DeckItem[]; changed: boolean } {
  let anyChanged = false;
  const next = items.map((item) => {
    const res = externalizeDataUrl(item.iconDataUrl);
    if (res.changed) {
      anyChanged = true;
      return { ...item, iconDataUrl: res.url };
    }
    return item;
  });
  return { items: next, changed: anyChanged };
}

function findLegacyStorePath(): string | null {
  const candidates = [
    path.join(app.getPath("userData"), "deck-data.json"),
    path.join(app.getPath("appData"), "iknowu-deck", "deck-data.json"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export function createDefaultState(): DeckState {
  const locale = resolveLocale("system", app.getLocale());
  return {
    categories: DEFAULT_CATEGORIES.map((c) => ({
      ...c,
      name: getDefaultCategoryName(c.id, locale) ?? c.name,
    })),
    items: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadState(): DeckState {
  let filePath = getStorePath();
  let migrated = false;

  if (!fs.existsSync(filePath)) {
    const legacy = findLegacyStorePath();
    if (!legacy) return createDefaultState();
    filePath = legacy;
    migrated = true;
  }

  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<DeckState>;
    const categories =
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories.map((c) => ({
            ...c,
            mode: c.mode === "tag" ? ("tag" as const) : ("group" as const),
            hidden: Boolean(c.hidden),
          }))
        : DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    const rawItems = Array.isArray(parsed.items)
      ? parsed.items.map((item) => ({
          ...item,
          tagIds: Array.isArray(item.tagIds) ? item.tagIds : [],
        }))
      : [];
    const ext = externalizeItemIcons(rawItems);
    const items = ext.items;
    const rawOpacity = parsed.settings?.opacity;
    const opacity =
      typeof rawOpacity === "number" && rawOpacity >= 0.75 && rawOpacity <= 1
        ? rawOpacity
        : DEFAULT_SETTINGS.opacity;
    const columns: 5 | 6 = parsed.settings?.columns === 6 ? 6 : 5;
    const rawDisplayMode = parsed.settings?.displayMode;
    const displayMode =
      rawDisplayMode === "primary" || rawDisplayMode === "fixed" ? rawDisplayMode : "cursor";
    const displayId =
      typeof parsed.settings?.displayId === "number" ? parsed.settings.displayId : undefined;
    const rawLang = parsed.settings?.language;
    const language: LanguageMode =
      rawLang === "zh-CN" || rawLang === "en" ? rawLang : "system";
    const rawTheme = parsed.settings?.theme;
    const theme: ThemeMode =
      rawTheme === "system" || rawTheme === "light" || rawTheme === "dark"
        ? rawTheme
        : DEFAULT_SETTINGS.theme;
    const rawBgPreset = parsed.settings?.backgroundPreset;
    const backgroundPreset: BackgroundPresetId =
      typeof rawBgPreset === "string" && VALID_BG_PRESETS.has(rawBgPreset as BackgroundPresetId)
        ? (rawBgPreset as BackgroundPresetId)
        : "none";
    const rawBgImage = parsed.settings?.backgroundImage;
    let backgroundImage: string | undefined =
      typeof rawBgImage === "string" && rawBgImage.startsWith("link-bg://")
        ? rawBgImage
        : undefined;
    if (backgroundImage) {
      const bgFile = path.basename(backgroundImage.slice("link-bg://".length).split("?")[0]);
      if (!bgFile || !fs.existsSync(path.join(getBackgroundsDir(), bgFile))) {
        backgroundImage = undefined;
      }
    }
    const rawBgBlur = parsed.settings?.backgroundBlur;
    const backgroundBlur =
      typeof rawBgBlur === "number" && rawBgBlur >= 0 && rawBgBlur <= 16
        ? rawBgBlur
        : DEFAULT_SETTINGS.backgroundBlur;
    const rawBgMask = parsed.settings?.backgroundMask;
    const backgroundMask =
      typeof rawBgMask === "number" && rawBgMask >= 0.15 && rawBgMask <= 0.85
        ? rawBgMask
        : DEFAULT_SETTINGS.backgroundMask;
    const dismissedUpdateVersion =
      typeof parsed.settings?.dismissedUpdateVersion === "string"
        ? parsed.settings.dismissedUpdateVersion
        : undefined;
    const rawPinnedMode = parsed.settings?.pinnedMode;
    const pinnedMode: PinnedMode =
      rawPinnedMode === "auto" || rawPinnedMode === "hybrid" ? rawPinnedMode : "manual";
    const settings: DeckSettings = {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings ?? {}),
      language,
      theme,
      backgroundPreset,
      backgroundImage,
      backgroundBlur,
      backgroundMask,
      pinnedMode,
      displayMode,
      displayId,
      dismissedUpdateVersion,
      opacity,
      columns,
    };
    const next: DeckState = { categories, items, settings };
    if (migrated || ext.changed) {
      saveState(next);
    }
    return next;
  } catch {
    return createDefaultState();
  }
}

export function saveState(state: DeckState): void {
  const { items } = externalizeItemIcons(state.items);
  const toWrite: DeckState = items === state.items ? state : { ...state, items };
  const filePath = getStorePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(toWrite, null, 2), "utf-8");
  fs.renameSync(tmpPath, filePath);
}
