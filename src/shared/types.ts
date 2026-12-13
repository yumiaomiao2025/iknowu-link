export type ItemKind = "app" | "folder" | "url" | "file";
export type CategoryMode = "group" | "tag";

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
  autoStart: boolean;
  hideOnBlur: boolean;
  hideOnLaunch: boolean;
  showPinned: boolean;
  lowMemoryMode: boolean;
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
  updateItem: (
    id: string,
    patch: Partial<Pick<DeckItem, "name" | "categoryId" | "tagIds" | "pinned" | "target" | "args">>
  ) => Promise<DeckState>;
  deleteItem: (id: string) => Promise<DeckState>;
  reorderItems: (orderedIds: string[]) => Promise<DeckState>;
  clearAllItems: () => Promise<DeckState>;
  saveCategories: (categories: Category[]) => Promise<DeckState>;
  updateSettings: (patch: Partial<DeckSettings>) => Promise<HotkeyResult>;
  revealItem: (id: string) => Promise<void>;
  refreshIcons: () => Promise<DeckState>;
  relaunch: () => Promise<void>;
  setPinWindow: (pinned: boolean) => Promise<void>;
  getPathForFile: (file: File) => string;
  onShown: (cb: () => void) => () => void;
  onStateChanged: (cb: (state: DeckState) => void) => () => void;
  onOpenSettings: (cb: () => void) => () => void;
}
