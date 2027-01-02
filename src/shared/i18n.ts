import type { LanguageMode, Locale } from "./types";

export function resolveLocale(mode: LanguageMode | undefined, rawLocale?: string): Locale {
  if (mode === "zh-CN" || mode === "en") return mode;
  const normalized = (rawLocale ?? "").toLowerCase();
  return normalized.startsWith("zh") ? "zh-CN" : "en";
}

const DEFAULT_CATEGORY_LABELS: Record<string, { "zh-CN": string; en: string }> = {
  dev: { "zh-CN": "开发", en: "Dev" },
  tools: { "zh-CN": "工具", en: "Tools" },
  games: { "zh-CN": "游戏", en: "Games" },
};

export function getDefaultCategoryName(id: string, locale: Locale): string | undefined {
  return DEFAULT_CATEGORY_LABELS[id]?.[locale];
}

export function localizeCategoryName(
  cat: { id: string; name: string },
  locale: Locale
): string {
  const entry = DEFAULT_CATEGORY_LABELS[cat.id];
  if (!entry) return cat.name;
  // Translate only when the user kept one of the built-in default names
  if (cat.name === entry["zh-CN"] || cat.name === entry.en) {
    return entry[locale];
  }
  return cat.name;
}

const zhCN = {
  // Tabs & built-in groups
  "tab.all": "全部",
  "tab.pinned": "常用",
  "tab.autoGroup": "自动分组",
  "tab.ariaLabel": "分组切换",

  // Search & main viewport
  "search.placeholder": "输入搜索... [{hotkey}]",
  "empty.title": "Link 工作台还是空的",
  "empty.desc": "一键导入当前桌面与公共桌面的软件、游戏和目录快捷方式，或直接将任意文件/文件夹拖入此处",
  "empty.importing": "正在扫描导入...",
  "empty.importDesktop": "一键导入桌面快捷方式",
  "empty.manualAdd": "手动添加",
  "empty.noMatch": "未找到匹配 “{query}” 的快捷方式",
  "empty.searchInstalled": "在电脑已安装应用中搜索 “{query}”",
  "empty.emptyGroup": "「{tab}」中还没有项目，可直接拖入添加",
  "empty.emptyAutoPinned": "「常用」将按启动次数自动收录，多启动几次常用软件就会出现在这里",
  "tile.launchCount": "已启动 {count} 次",
  "drop.hint": "松手添加到「{target}」",

  // Footer
  "footer.hint": "↵ 启动 · Tab 切分组 · Ctrl+V 粘贴添加 · Esc 隐藏",
  "footer.pinTitle": "钉住窗口（方便从桌面或文件夹拖入添加）",
  "footer.unpinTitle": "取消钉住窗口",
  "footer.browseAppsTitle": "搜索并添加电脑已安装应用",
  "footer.importTitle": "一键扫描导入桌面快捷方式",
  "footer.addTitle": "添加文件 / 快捷方式",
  "footer.settingsTitle": "Link 设置",
  "footer.updateReadyTitle": "点击重启并安装新版本",
  "footer.updateDownloadingTitle": "正在后台下载新版本...",
  "footer.updateAvailableTitle": "发现新版本 v{version}",
  "footer.updateReady": "重启更新 v{version}",
  "footer.updateDownloading": "更新中 {progress}%",
  "footer.updateAvailable": "发现新版本 v{version}",
  "footer.dismissUpdateTitle": "暂时忽略此版本",

  // Toasts
  "toast.launchFailed": "启动失败",
  "toast.launchFailedReason": "启动失败：{error}",
  "toast.importedDesktop": "已导入 {count} 个桌面快捷方式",
  "toast.allDesktopImported": "桌面快捷方式已全部在工作台中",
  "toast.addedItems": "已添加 {count} 个项目",
  "toast.addedFolders": "已添加 {count} 个文件夹",
  "toast.addedShortcuts": "已添加 {count} 个快捷方式",
  "toast.itemExists": "该项目已存在于工作台中",
  "toast.refreshingIcons": "正在刷新高清图标...",
  "toast.refreshedIcons": "所有图标已刷新为高清版本",
  "toast.addedUrl": "已添加网址链接",
  "toast.urlExists": "该网址已存在于工作台中",
  "toast.clearedAll": "已清空全部快捷方式",
  "toast.pinned": "已加入「常用」",
  "toast.addedToTag": "已加入「{name}」标签",
  "toast.movedToCat": "已移入「{name}」",
  "toast.removedFromTag": "已移出该标签",
  "toast.removedItem": "已移除「{name}」",
  "toast.savedEdit": "已保存修改",
  "toast.windowPinned": "窗口已钉住，可直接从桌面/文件夹拖入添加",
  "toast.windowUnpinned": "已取消钉住窗口",
  "toast.pathNotFound": "剪贴板中的路径不存在",
  "toast.appAdded": "已添加「{name}」",
  "toast.appExists": "「{name}」已在工作台中",

  // Installed Apps Modal
  "apps.title": "搜索并添加本机应用",
  "apps.searchPlaceholder": "输入应用名、拼音或首字母（如：bdwp、jsq、chrome）...",
  "apps.refreshTitle": "重新扫描本机应用",
  "apps.filterAll": "全部",
  "apps.filterStartMenu": "开始菜单",
  "apps.filterUwp": "商店/系统",
  "apps.filterDesktop": "桌面",
  "apps.loading": "正在扫描本机已安装应用...",
  "apps.empty": "未找到匹配的本机应用",
  "apps.count": "共 {count} 个应用",
  "apps.add": "添加",
  "apps.adding": "添加中...",
  "apps.added": "已添加",
  "apps.sourceStartMenu": "开始菜单",
  "apps.sourceUwp": "商店/系统",
  "apps.sourceDesktop": "桌面",
  "apps.targetHint": "将添加到「{target}」",

  // Context menu
  "ctx.launch": "启动",
  "ctx.unpin": "移出「常用」",
  "ctx.pin": "加入「常用」",
  "ctx.removeFromTag": "移出「{name}」标签",
  "ctx.edit": "编辑名称与分组",
  "ctx.reveal": "打开所在位置",
  "ctx.delete": "移除快捷方式",

  // Edit Item Modal
  "edit.title": "编辑快捷方式",
  "edit.close": "关闭",
  "edit.displayName": "显示名称",
  "edit.category": "所属分类",
  "edit.tags": "多归属标签（可多选）",
  "edit.target": "目标路径 / 链接",
  "edit.showInPinned": "同时显示在「常用」分组",
  "edit.cancel": "取消",
  "edit.save": "保存",

  // Settings Modal
  "settings.brand": "Link 设置",
  "settings.navGeneral": "常规与外观",
  "settings.navCategories": "分组与归类",
  "settings.navData": "导入与数据",
  "settings.totalItems": "共收录 {count} 项",
  "settings.headGeneral": "常规与外观",
  "settings.headCategories": "分组管理与拖拽归类",
  "settings.headData": "导入与数据管理",
  "settings.close": "关闭",

  // Settings: General
  "settings.hotkeyGroup": "全局呼出快捷键",
  "settings.hotkeyRecording": "请直接按下组合键...",
  "settings.hotkeyResetTitle": "恢复默认 Alt + Q",
  "settings.hotkeyDefault": "默认 Alt+Q",
  "settings.hotkeyApplied": "已生效：{hotkey}",
  "settings.hotkeyFailed": "快捷键设置失败",

  "settings.appearanceGroup": "网格与外观",
  "settings.language": "界面语言",
  "settings.langSystem": "跟随系统",
  "settings.langZh": "简体中文",
  "settings.langEn": "English",
  "settings.columns": "每行显示列数",
  "settings.columnsOption": "{count} 列",
  "settings.opacity": "窗口不透明度（{percent}%）",

  "settings.windowGroup": "窗口行为",
  "settings.pinnedMode": "「常用」判定方式",
  "settings.pinnedManual": "手动",
  "settings.pinnedAuto": "自动",
  "settings.pinnedHybrid": "手动+自动",
  "settings.pinnedHintManual": "仅显示你手动星标或拖入「常用」的项目",
  "settings.pinnedHintAuto": "按启动次数自动收录高频应用（最多 15 项），无需手动维护",
  "settings.pinnedHintHybrid": "手动固定的置顶优先展示，下方自动补充高频启动应用",
  "settings.displayTarget": "弹出屏幕",
  "settings.displayCursor": "跟随鼠标所在屏幕",
  "settings.displayPrimary": "始终在主屏幕",
  "settings.displayPrimaryTag": "主屏",
  "settings.displaySecondaryTag": "副屏 {index}",
  "settings.displayDisconnected": "已断开的显示器（当前回退主屏）",
  "settings.hideOnLaunch": "启动项目后自动隐藏窗口",
  "settings.hideOnBlur": "点击窗口外部时自动隐藏",
  "settings.autoStart": "开机自动启动",
  "settings.lowMemory": "低内存模式（关闭硬件加速）",
  "settings.restartHint": "切换硬件加速模式需重启后生效",
  "settings.restartNow": "立即重启",

  "settings.updateGroup": "软件更新",
  "settings.currentVersion": "当前版本 v{version}",
  "settings.portableTag": "（便携版）",
  "settings.installUpdate": "重启并安装 v{version}",
  "settings.openDownload": "前往下载 v{version}",
  "settings.downloadNow": "立即更新 v{version}",
  "settings.checkingUpdate": "正在检查...",
  "settings.downloadingUpdate": "下载中 {progress}%",
  "settings.checkUpdate": "检查更新",
  "settings.upToDate": "当前已是最新版本",

  // Settings: Categories
  "settings.catBucketTitle": "分组（拖入归类 / 拖动手柄排序）",
  "settings.catPinnedName": "★ 常用",
  "settings.catHidePinned": "在顶部栏隐藏「常用」",
  "settings.catShowPinned": "在顶部栏显示「常用」",
  "settings.catTagTooltip": "多归属标签：拖入链接不会移出原分类；按住可上下拖排序",
  "settings.catGroupTooltip": "独占分类：拖入链接将移动到此分类；按住可上下拖排序",
  "settings.catSave": "保存",
  "settings.catDragSort": "按住上下拖拽排序",
  "settings.catHideTab": "在顶部栏隐藏",
  "settings.catShowTab": "在顶部栏显示",
  "settings.catRename": "重命名",
  "settings.catDeleteTag": "删除标签",
  "settings.catDeleteGroup": "删除分类",
  "settings.catModeTooltip": "分类：每项只属一个分类；标签：像常用一样可多归属共存",
  "settings.catModeGroup": "分类",
  "settings.catModeTag": "标签",
  "settings.catNewTagPlaceholder": "新标签名...",
  "settings.catNewGroupPlaceholder": "新分类名...",
  "settings.catAddTitle": "添加",
  "settings.catRightTagTitle": "{name}（多归属标签，共 {count} 项）",
  "settings.catRightGroupTitle": "按住拖拽到左侧分组（{count}）",
  "settings.catEmptyTag": "将「全部」或其他分类里的链接拖到左侧此标签即可加入",
  "settings.catEmptyGroup": "该分组暂无项目",
  "settings.catRemoveFromTagTitle": "移出此标签（保留原链接）",
  "settings.catUnpinTitle": "移出常用",
  "settings.catPinTitle": "加入常用",

  // Settings: Data
  "settings.dataImportGroup": "快捷方式导入与维护",
  "settings.dataBrowseApps": "搜索本机已安装应用",
  "settings.dataScanDesktop": "扫描桌面快捷方式",
  "settings.dataRefreshIcons": "刷新全部高清图标",
  "settings.dataAddFiles": "添加软件 / 文件",
  "settings.dataAddFolder": "添加文件夹",
  "settings.dataUrlGroup": "手动添加网址链接",
  "settings.dataUrlNamePlaceholder": "名称（如：GitHub）",
  "settings.dataUrlPlaceholder": "网址（如：https://github.com）",
  "settings.dataAddUrl": "添加网址",
  "settings.dataResetGroup": "重置工作台",
  "settings.dataClearAll": "清空全部快捷方式（{count}）",
  "settings.dataConfirmClear": "确认清空全部 {count} 项？（不会删除电脑原文件）",
  "settings.dataConfirmBtn": "确认清空",

  // Main process: Tray, dialogs, errors
  "tray.show": "显示 Link ({hotkey})",
  "tray.importDesktop": "导入桌面快捷方式",
  "tray.settings": "设置",
  "tray.updateAvailable": "发现新版本 v{version}",
  "tray.updateDownloading": "正在下载更新 ({progress}%)",
  "tray.updateReady": "重启并安装 v{version}",
  "tray.quit": "退出 Link",
  "dialog.pickFiles": "选择要添加的软件或快捷方式",
  "dialog.pickFolder": "选择要添加的文件夹",
  "error.hotkeyEmpty": "快捷键不能为空",
  "error.hotkeyRegisterFailed": "快捷键 \"{hotkey}\" 注册失败（可能已被其他程序占用）",
  "error.itemNotFound": "项目不存在",
  "error.updateNetwork": "无法连接更新服务器，请检查网络连接",
  "display.fallbackName": "显示器 {index}",
} as const;

export type I18nKey = keyof typeof zhCN;

const en: Record<I18nKey, string> = {
  // Tabs & built-in groups
  "tab.all": "All",
  "tab.pinned": "Pinned",
  "tab.autoGroup": "Auto Group",
  "tab.ariaLabel": "Switch groups",

  // Search & main viewport
  "search.placeholder": "Search apps, files, URLs... [{hotkey}]",
  "empty.title": "Your Link deck is empty",
  "empty.desc": "Import shortcuts from your desktop in one click, or drag & drop any app, file, or folder here",
  "empty.importing": "Scanning desktop...",
  "empty.importDesktop": "Import Desktop Shortcuts",
  "empty.manualAdd": "Add Manually",
  "empty.noMatch": "No shortcuts matching “{query}”",
  "empty.searchInstalled": "Search installed Windows apps for “{query}”",
  "empty.emptyGroup": "No items in “{tab}” yet — drag & drop to add",
  "empty.emptyAutoPinned": "“Pinned” automatically collects frequently launched items once you open a few apps",
  "tile.launchCount": "Launched {count} times",
  "drop.hint": "Drop to add to “{target}”",

  // Footer
  "footer.hint": "↵ Launch · Tab Switch · Ctrl+V Paste · Esc Hide",
  "footer.pinTitle": "Pin window on top (for dragging files or URLs in)",
  "footer.unpinTitle": "Unpin window",
  "footer.browseAppsTitle": "Search & add installed Windows apps",
  "footer.importTitle": "Scan & import desktop shortcuts",
  "footer.addTitle": "Add files or shortcuts",
  "footer.settingsTitle": "Link Settings",
  "footer.updateReadyTitle": "Click to restart and install update",
  "footer.updateDownloadingTitle": "Downloading update in background...",
  "footer.updateAvailableTitle": "Update v{version} available",
  "footer.updateReady": "Restart for v{version}",
  "footer.updateDownloading": "Updating {progress}%",
  "footer.updateAvailable": "Update v{version}",
  "footer.dismissUpdateTitle": "Dismiss this version",

  // Toasts
  "toast.launchFailed": "Launch failed",
  "toast.launchFailedReason": "Launch failed: {error}",
  "toast.importedDesktop": "Imported {count} desktop shortcuts",
  "toast.allDesktopImported": "All desktop shortcuts are already in Link",
  "toast.addedItems": "Added {count} item(s)",
  "toast.addedFolders": "Added {count} folder(s)",
  "toast.addedShortcuts": "Added {count} shortcut(s)",
  "toast.itemExists": "Already exists in Link",
  "toast.refreshingIcons": "Refreshing HD icons...",
  "toast.refreshedIcons": "All icons refreshed to HD",
  "toast.addedUrl": "URL shortcut added",
  "toast.urlExists": "This URL already exists in Link",
  "toast.clearedAll": "Cleared all shortcuts",
  "toast.pinned": "Added to Pinned",
  "toast.addedToTag": "Added to “{name}” tag",
  "toast.movedToCat": "Moved to “{name}”",
  "toast.removedFromTag": "Removed from tag",
  "toast.removedItem": "Removed “{name}”",
  "toast.savedEdit": "Changes saved",
  "toast.windowPinned": "Window pinned — drag files or URLs freely",
  "toast.windowUnpinned": "Window unpinned",
  "toast.pathNotFound": "Path in clipboard does not exist",
  "toast.appAdded": "Added “{name}”",
  "toast.appExists": "“{name}” is already in Link",

  // Installed Apps Modal
  "apps.title": "Search Installed Windows Apps",
  "apps.searchPlaceholder": "Search by app name, pinyin, or initials...",
  "apps.refreshTitle": "Rescan installed apps",
  "apps.filterAll": "All",
  "apps.filterStartMenu": "Start Menu",
  "apps.filterUwp": "Store & System",
  "apps.filterDesktop": "Desktop",
  "apps.loading": "Scanning installed apps...",
  "apps.empty": "No matching installed apps found",
  "apps.count": "{count} apps",
  "apps.add": "Add",
  "apps.adding": "Adding...",
  "apps.added": "Added",
  "apps.sourceStartMenu": "Start Menu",
  "apps.sourceUwp": "Store/System",
  "apps.sourceDesktop": "Desktop",
  "apps.targetHint": "Will add to “{target}”",

  // Context menu
  "ctx.launch": "Launch",
  "ctx.unpin": "Remove from Pinned",
  "ctx.pin": "Add to Pinned",
  "ctx.removeFromTag": "Remove from “{name}”",
  "ctx.edit": "Edit Name & Group",
  "ctx.reveal": "Open File Location",
  "ctx.delete": "Remove Shortcut",

  // Edit Item Modal
  "edit.title": "Edit Shortcut",
  "edit.close": "Close",
  "edit.displayName": "Display Name",
  "edit.category": "Category",
  "edit.tags": "Tags (multi-select)",
  "edit.target": "Target Path / URL",
  "edit.showInPinned": "Also show in Pinned",
  "edit.cancel": "Cancel",
  "edit.save": "Save",

  // Settings Modal
  "settings.brand": "Link Settings",
  "settings.navGeneral": "General",
  "settings.navCategories": "Groups & Tags",
  "settings.navData": "Import & Data",
  "settings.totalItems": "{count} items",
  "settings.headGeneral": "General & Appearance",
  "settings.headCategories": "Manage Groups & Drag to Organize",
  "settings.headData": "Import & Data Management",
  "settings.close": "Close",

  // Settings: General
  "settings.hotkeyGroup": "Global Hotkey",
  "settings.hotkeyRecording": "Press shortcut keys...",
  "settings.hotkeyResetTitle": "Reset to default Alt + Q",
  "settings.hotkeyDefault": "Default Alt+Q",
  "settings.hotkeyApplied": "Active: {hotkey}",
  "settings.hotkeyFailed": "Failed to set hotkey",

  "settings.appearanceGroup": "Grid & Appearance",
  "settings.language": "Language",
  "settings.langSystem": "System",
  "settings.langZh": "简体中文",
  "settings.langEn": "English",
  "settings.columns": "Columns per row",
  "settings.columnsOption": "{count} cols",
  "settings.opacity": "Window opacity ({percent}%)",

  "settings.windowGroup": "Window Behavior",
  "settings.pinnedMode": "“Pinned” mode",
  "settings.pinnedManual": "Manual",
  "settings.pinnedAuto": "Auto",
  "settings.pinnedHybrid": "Both",
  "settings.pinnedHintManual": "Show only items you manually pin or drag into Pinned",
  "settings.pinnedHintAuto": "Automatically list your most launched items (top 15) by launch count",
  "settings.pinnedHintHybrid": "Keep manually pinned items at the top, followed by frequently launched ones",
  "settings.displayTarget": "Target display",
  "settings.displayCursor": "Follow mouse cursor",
  "settings.displayPrimary": "Always on primary display",
  "settings.displayPrimaryTag": "Primary",
  "settings.displaySecondaryTag": "Display {index}",
  "settings.displayDisconnected": "Disconnected display (fallback to primary)",
  "settings.hideOnLaunch": "Hide window after launching an item",
  "settings.hideOnBlur": "Hide window when clicking outside",
  "settings.autoStart": "Launch at Windows startup",
  "settings.lowMemory": "Low memory mode (disable GPU acceleration)",
  "settings.restartHint": "Restart required to apply GPU acceleration change",
  "settings.restartNow": "Restart Now",

  "settings.updateGroup": "Software Update",
  "settings.currentVersion": "Current version v{version}",
  "settings.portableTag": " (Portable)",
  "settings.installUpdate": "Restart & Install v{version}",
  "settings.openDownload": "Download v{version}",
  "settings.downloadNow": "Update to v{version}",
  "settings.checkingUpdate": "Checking...",
  "settings.downloadingUpdate": "Downloading {progress}%",
  "settings.checkUpdate": "Check for Updates",
  "settings.upToDate": "You're up to date",

  // Settings: Categories
  "settings.catBucketTitle": "Groups (drop to assign / drag to reorder)",
  "settings.catPinnedName": "★ Pinned",
  "settings.catHidePinned": "Hide Pinned from top bar",
  "settings.catShowPinned": "Show Pinned in top bar",
  "settings.catTagTooltip": "Multi-belong tag: dropping items keeps their primary category; drag to reorder",
  "settings.catGroupTooltip": "Exclusive category: dropping items moves them here; drag to reorder",
  "settings.catSave": "Save",
  "settings.catDragSort": "Drag vertically to reorder",
  "settings.catHideTab": "Hide from top bar",
  "settings.catShowTab": "Show in top bar",
  "settings.catRename": "Rename",
  "settings.catDeleteTag": "Delete tag",
  "settings.catDeleteGroup": "Delete category",
  "settings.catModeTooltip": "Category: exclusive per item; Tag: multi-belong like Pinned",
  "settings.catModeGroup": "Category",
  "settings.catModeTag": "Tag",
  "settings.catNewTagPlaceholder": "New tag name...",
  "settings.catNewGroupPlaceholder": "New category name...",
  "settings.catAddTitle": "Add",
  "settings.catRightTagTitle": "{name} (Tag · {count} items)",
  "settings.catRightGroupTitle": "Drag items onto a group on the left ({count})",
  "settings.catEmptyTag": "Drag items from All or another category onto this tag",
  "settings.catEmptyGroup": "No items in this group",
  "settings.catRemoveFromTagTitle": "Remove from tag (keeps item)",
  "settings.catUnpinTitle": "Remove from Pinned",
  "settings.catPinTitle": "Add to Pinned",

  // Settings: Data
  "settings.dataImportGroup": "Import & Maintenance",
  "settings.dataBrowseApps": "Search Installed Apps",
  "settings.dataScanDesktop": "Scan Desktop Shortcuts",
  "settings.dataRefreshIcons": "Refresh All HD Icons",
  "settings.dataAddFiles": "Add Apps / Files",
  "settings.dataAddFolder": "Add Folders",
  "settings.dataUrlGroup": "Add Web URL",
  "settings.dataUrlNamePlaceholder": "Name (e.g. GitHub)",
  "settings.dataUrlPlaceholder": "URL (e.g. https://github.com)",
  "settings.dataAddUrl": "Add URL",
  "settings.dataResetGroup": "Reset Deck",
  "settings.dataClearAll": "Clear All Shortcuts ({count})",
  "settings.dataConfirmClear": "Clear all {count} items? (Original files on disk will not be deleted)",
  "settings.dataConfirmBtn": "Confirm Clear",

  // Main process: Tray, dialogs, errors
  "tray.show": "Show Link ({hotkey})",
  "tray.importDesktop": "Import Desktop Shortcuts",
  "tray.settings": "Settings",
  "tray.updateAvailable": "Update Available (v{version})",
  "tray.updateDownloading": "Downloading Update ({progress}%)",
  "tray.updateReady": "Restart to Install v{version}",
  "tray.quit": "Quit Link",
  "dialog.pickFiles": "Select apps or shortcuts to add",
  "dialog.pickFolder": "Select folders to add",
  "error.hotkeyEmpty": "Hotkey cannot be empty",
  "error.hotkeyRegisterFailed": "Failed to register \"{hotkey}\" (may be in use by another app)",
  "error.itemNotFound": "Item not found",
  "error.updateNetwork": "Unable to reach update server. Check your internet connection.",
  "display.fallbackName": "Display {index}",
};

const DICT: Record<Locale, Record<I18nKey, string>> = {
  "zh-CN": zhCN,
  en,
};

export function t(
  locale: Locale,
  key: I18nKey,
  params?: Record<string, string | number>
): string {
  let text = DICT[locale][key] ?? DICT["zh-CN"][key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}
