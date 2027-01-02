export type ItemKind = "app" | "folder" | "url" | "file";
export type CategoryMode = "group" | "tag";
export type DisplayMode = "cursor" | "primary" | "fixed";
export type LanguageMode = "system" | "zh-CN" | "en";
export type Locale = "zh-CN" | "en";
export type ThemeMode = "system" | "dark" | "light";
export type ResolvedTheme = "dark" | "light";
export type BackgroundPresetId = "none" | "aurora" | "mist" | "sunset" | "forest" | "lavender";
export type PinnedMode = "manual" | "auto" | "hybrid";
export type InstalledAppSource = "start-menu" | "desktop" | "uwp";

export interface InstalledAppEntry {
  id: string;
  name: string;
  target: string;
  args?: string;
  cwd?: string;
  kind: ItemKind;
  source: InstalledAppSource;
  sourcePath?: string;
  iconSource?: string;
  iconIndex?: number;
}

export interface ClipboardAddResult {
  handled: boolean;
  added: number;
  skipped: number;
  invalid?: boolean;
  state: DeckState;
}

export interface DisplayInfo {
  id: number;
  label: string;
  width: number;
  height: number;
  isPrimary: boolean;
}

export type UpdatePhase =
  | "idle"
  | "checking"
  | "available"
  | "not-available"
  | "downloading"
  | "downloaded"
  | "error";

export interface UpdateState {
  phase: UpdatePhase;
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  progress?: number;
  error?: string;
  isPortable: boolean;
  isDev: boolean;
}

export interface Category {
  id: string;
  name: string;
  mode?: CategoryMode; // "group" = 互斥分类 (default), "tag" = 多归属标签
  hidden?: boolean;
}

export interface DeckItem {
  id: string;
  name: string;
  target: string;
  args?: string;
  cwd?: string;
  kind: ItemKind;
  categoryId: string;
  tagIds?: string[];
  pinned: boolean;
  iconDataUrl?: string;
  launchCount: number;
  createdAt: number;
}

export interface DeckSettings {
  hotkey: string;
  language: LanguageMode;
  theme: ThemeMode;
  backgroundPreset: BackgroundPresetId;
  backgroundImage?: string;
  backgroundBlur: number; // 0 ~ 16 px
  backgroundMask: number; // 0.15 ~ 0.85
  autoStart: boolean;
  hideOnBlur: boolean;
  hideOnLaunch: boolean;
  showPinned: boolean;
  pinnedMode: PinnedMode;
  lowMemoryMode: boolean;
  displayMode: DisplayMode;
  displayId?: number;
  dismissedUpdateVersion?: string;
  opacity: number; // 0.78 ~ 1.0
  columns: 5 | 6;
}

export interface DeckState {
  categories: Category[];
  items: DeckItem[];
  settings: DeckSettings;
}

export interface ImportSummary {
  added: number;
  skipped: number;
  state: DeckState;
}

export interface HotkeyResult {
  ok: boolean;
  error?: string;
  state: DeckState;
}

export interface DeckBridge {
  getState: () => Promise<DeckState>;
  launch: (id: string) => Promise<{ ok: boolean; error?: string }>;
  hide: () => Promise<void>;
  importDesktop: () => Promise<ImportSummary>;
  addPaths: (paths: string[], categoryId: string) => Promise<ImportSummary>;
  addUrl: (payload: { name: string; url: string; categoryId: string; pinned?: boolean }) => Promise<ImportSummary>;
  pickFiles: (categoryId: string) => Promise<ImportSummary>;
  pickFolder: (categoryId: string) => Promise<ImportSummary>;
  pasteClipboard: (categoryId: string, rawText?: string) => Promise<ClipboardAddResult>;
  listInstalledApps: (forceRefresh?: boolean) => Promise<InstalledAppEntry[]>;
  addInstalledApp: (entry: InstalledAppEntry, categoryId: string) => Promise<ImportSummary>;
  updateItem: (
    id: string,
    patch: Partial<Pick<DeckItem, "name" | "categoryId" | "tagIds" | "pinned" | "target" | "args">>
  ) => Promise<DeckState>;
  deleteItem: (id: string) => Promise<DeckState>;
  reorderItems: (orderedIds: string[]) => Promise<DeckState>;
  clearAllItems: () => Promise<DeckState>;
  saveCategories: (categories: Category[]) => Promise<DeckState>;
  updateSettings: (patch: Partial<DeckSettings>) => Promise<HotkeyResult>;
  pickBackgroundImage: () => Promise<{ ok: boolean; canceled?: boolean; error?: string; state: DeckState }>;
  clearBackgroundImage: () => Promise<DeckState>;
  revealItem: (id: string) => Promise<void>;
  refreshIcons: () => Promise<DeckState>;
  relaunch: () => Promise<void>;
  setPinWindow: (pinned: boolean) => Promise<void>;
  getPathForFile: (file: File) => string;
  getDisplays: () => Promise<DisplayInfo[]>;
  onDisplaysChanged: (cb: (displays: DisplayInfo[]) => void) => () => void;
  onShown: (cb: () => void) => () => void;
  onHotHide: (cb: () => void) => () => void;
  onStateChanged: (cb: (state: DeckState) => void) => () => void;
  onOpenSettings: (cb: (section?: "update") => void) => () => void;
  getUpdateState: () => Promise<UpdateState>;
  checkForUpdates: () => Promise<UpdateState>;
  downloadUpdate: () => Promise<void>;
  installUpdate: () => Promise<void>;
  openReleasePage: () => Promise<void>;
  onUpdateStateChanged: (cb: (state: UpdateState) => void) => () => void;
}
