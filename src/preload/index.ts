import { contextBridge, ipcRenderer, webUtils } from "electron";
import type {
  Category,
  DeckBridge,
  DeckItem,
  DeckSettings,
  DeckState,
  DisplayInfo,
  InstalledAppEntry,
  UpdateState,
} from "../shared/types";

const api: DeckBridge = {
  getState: () => ipcRenderer.invoke("deck:getState"),
  launch: (id: string) => ipcRenderer.invoke("deck:launch", id),
  hide: () => ipcRenderer.invoke("deck:hide"),
  importDesktop: () => ipcRenderer.invoke("deck:importDesktop"),
  addPaths: (paths: string[], categoryId: string) =>
    ipcRenderer.invoke("deck:addPaths", paths, categoryId),
  addUrl: (payload: { name: string; url: string; categoryId: string; pinned?: boolean }) =>
    ipcRenderer.invoke("deck:addUrl", payload),
  pickFiles: (categoryId: string) => ipcRenderer.invoke("deck:pickFiles", categoryId),
  pickFolder: (categoryId: string) => ipcRenderer.invoke("deck:pickFolder", categoryId),
  pasteClipboard: (categoryId: string, rawText?: string) =>
    ipcRenderer.invoke("deck:pasteClipboard", categoryId, rawText),
  listInstalledApps: (forceRefresh?: boolean) =>
    ipcRenderer.invoke("deck:listInstalledApps", forceRefresh),
  addInstalledApp: (entry: InstalledAppEntry, categoryId: string) =>
    ipcRenderer.invoke("deck:addInstalledApp", entry, categoryId),
  updateItem: (
    id: string,
    patch: Partial<Pick<DeckItem, "name" | "categoryId" | "tagIds" | "pinned" | "target" | "args">>
  ) => ipcRenderer.invoke("deck:updateItem", id, patch),
  deleteItem: (id: string) => ipcRenderer.invoke("deck:deleteItem", id),
  reorderItems: (orderedIds: string[]) => ipcRenderer.invoke("deck:reorderItems", orderedIds),
  clearAllItems: () => ipcRenderer.invoke("deck:clearAllItems"),
  saveCategories: (categories: Category[]) => ipcRenderer.invoke("deck:saveCategories", categories),
  updateSettings: (patch: Partial<DeckSettings>) => ipcRenderer.invoke("deck:updateSettings", patch),
  pickBackgroundImage: () => ipcRenderer.invoke("deck:pickBackgroundImage"),
  clearBackgroundImage: () => ipcRenderer.invoke("deck:clearBackgroundImage"),
  revealItem: (id: string) => ipcRenderer.invoke("deck:revealItem", id),
  refreshIcons: () => ipcRenderer.invoke("deck:refreshIcons"),
  relaunch: () => ipcRenderer.invoke("deck:relaunch"),
  setPinWindow: (pinned: boolean) => ipcRenderer.invoke("deck:setPinWindow", pinned),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  getDisplays: () => ipcRenderer.invoke("deck:getDisplays"),
  onDisplaysChanged: (cb: (displays: DisplayInfo[]) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, displays: DisplayInfo[]) => cb(displays);
    ipcRenderer.on("deck:displays-changed", handler);
    return () => ipcRenderer.removeListener("deck:displays-changed", handler);
  },
  onShown: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("deck:shown", handler);
    return () => ipcRenderer.removeListener("deck:shown", handler);
  },
  onHotHide: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on("deck:hot-hide", handler);
    return () => ipcRenderer.removeListener("deck:hot-hide", handler);
  },
  onStateChanged: (cb: (state: DeckState) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, next: DeckState) => cb(next);
    ipcRenderer.on("deck:state-changed", handler);
    return () => ipcRenderer.removeListener("deck:state-changed", handler);
  },
  onOpenSettings: (cb: (section?: "update") => void) => {
    const handler = (_e: Electron.IpcRendererEvent, section?: "update") => cb(section);
    ipcRenderer.on("deck:open-settings", handler);
    return () => ipcRenderer.removeListener("deck:open-settings", handler);
  },
  getUpdateState: () => ipcRenderer.invoke("deck:getUpdateState"),
  checkForUpdates: () => ipcRenderer.invoke("deck:checkForUpdates"),
  downloadUpdate: () => ipcRenderer.invoke("deck:downloadUpdate"),
  installUpdate: () => ipcRenderer.invoke("deck:installUpdate"),
  openReleasePage: () => ipcRenderer.invoke("deck:openReleasePage"),
  onUpdateStateChanged: (cb: (state: UpdateState) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, next: UpdateState) => cb(next);
    ipcRenderer.on("deck:update-state", handler);
    return () => ipcRenderer.removeListener("deck:update-state", handler);
  },
};

contextBridge.exposeInMainWorld("deck", api);
