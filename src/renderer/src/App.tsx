import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
  AppWindow,
  ArrowUpCircle,
  Download,
  Globe,
  Pin,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { localizeCategoryName, resolveLocale, t } from "../../shared/i18n";
import type {
  Category,
  DeckItem,
  DeckSettings,
  DeckState,
  DisplayInfo,
  InstalledAppEntry,
  Locale,
  PinnedMode,
  ResolvedTheme,
  UpdateState,
} from "../../shared/types";
import { ContextMenu } from "./components/ContextMenu";
import { FolderIcon } from "./components/FolderIcon";
import { filterAndRankItems } from "./search";

const EditItemModal = lazy(() =>
  import("./components/EditItemModal").then((m) => ({ default: m.EditItemModal }))
);
const InstalledAppsModal = lazy(() =>
  import("./components/InstalledAppsModal").then((m) => ({ default: m.InstalledAppsModal }))
);
const SettingsModal = lazy(() =>
  import("./components/SettingsModal").then((m) => ({ default: m.SettingsModal }))
);

const TILE_DRAG_MIME = "application/x-iknowu-link-tile";

function formatHotkeyLabel(hotkey: string): string {
  return hotkey
    .replace("CommandOrControl", "Ctrl")
    .split("+")
    .map((part) => part.trim())
    .join(" + ");
}

function getFallbackMonogram(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "?";
  const words = cleaned.split(/[\s\-_]+/).filter(Boolean);
  if (words.length >= 2 && /^[a-zA-Z]/.test(words[0]) && /^[a-zA-Z]/.test(words[1])) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function App() {
  const [state, setState] = useState<DeckState | null>(null);
  const [activeTab, setActiveTab] = useState<string>("all");
  const [query, setQuery] = useState<string>("");
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [isFileDragging, setIsFileDragging] = useState<boolean>(false);
  const [draggingTileId, setDraggingTileId] = useState<string | null>(null);
  const [dragOverTileId, setDragOverTileId] = useState<string | null>(null);
  const [dragOverTabId, setDragOverTabId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    item: DeckItem;
  } | null>(null);
  const [editingItem, setEditingItem] = useState<DeckItem | null>(null);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [settingsFocusSection, setSettingsFocusSection] = useState<"update" | null>(null);
  const [showAppPicker, setShowAppPicker] = useState<boolean>(false);
  const [appPickerInitialQuery, setAppPickerInitialQuery] = useState<string>("");
  const [userPinned, setUserPinned] = useState<boolean>(false);
  const [importing, setImporting] = useState<boolean>(false);
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );

  const viewportRef = useRef<HTMLDivElement>(null);
  const gridWrapRef = useRef<HTMLElement>(null);
  const isHidingRef = useRef<boolean>(false);
  const keyboardNavRef = useRef<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const dragDepthRef = useRef<number>(0);

  const columns: 5 | 6 = state?.settings.columns === 6 ? 6 : 5;
  const opacity = state?.settings.opacity ?? 0.96;
  const locale: Locale = resolveLocale(state?.settings.language, navigator.language);
  const themeMode = state?.settings.theme ?? "dark";
  const resolvedTheme: ResolvedTheme =
    themeMode === "light" ? "light" : themeMode === "dark" ? "dark" : systemPrefersDark ? "dark" : "light";
  const bgPreset = state?.settings.backgroundPreset ?? "none";
  const bgImage = state?.settings.backgroundImage;
  const bgBlur = state?.settings.backgroundBlur ?? 4;
  const bgMask = state?.settings.backgroundMask ?? 0.52;
  const hasCustomBg = Boolean(bgImage);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2400);
  }, []);

  useEffect(() => {
    void window.deck.getState().then(setState);
    void window.deck.getDisplays().then(setDisplays);
    void window.deck.getUpdateState().then(setUpdateState);

    const offState = window.deck.onStateChanged((next) => setState(next));
    const offDisplays = window.deck.onDisplaysChanged((next) => setDisplays(next));
    const offUpdate = window.deck.onUpdateStateChanged((next) => setUpdateState(next));
    const offShown = window.deck.onShown(() => {
      // Bypass React state reconciliation for instant (<16ms) visual reveal
      isHidingRef.current = false;
      viewportRef.current?.classList.remove("is-hiding");
      searchInputRef.current?.focus();
      window.requestAnimationFrame(() => {
        if (!isHidingRef.current) {
          searchInputRef.current?.focus();
        }
      });
    });
    const offHotHide = window.deck.onHotHide(() => {
      isHidingRef.current = true;
      viewportRef.current?.classList.add("is-hiding");
      // Reset transient UI state while hidden so next show() needs zero re-render
      setQuery("");
      setSelectedIndex(0);
      setContextMenu(null);
    });
    const offSettings = window.deck.onOpenSettings((section) => {
      setSettingsFocusSection(section === "update" ? "update" : null);
      setShowSettings(true);
    });
    return () => {
      offState();
      offDisplays();
      offUpdate();
      offShown();
      offHotHide();
      offSettings();
    };
  }, []);

  useEffect(() => {
    const pinned = Boolean(editingItem || showSettings || showAppPicker || userPinned);
    void window.deck.setPinWindow(pinned);
  }, [editingItem, showSettings, showAppPicker, userPinned]);

  const showPinned = state?.settings.showPinned ?? true;
  const pinnedMode: PinnedMode = state?.settings.pinnedMode ?? "manual";

  const tabs = useMemo(() => {
    const visibleCats = (state?.categories ?? []).filter((c) => !c.hidden);
    const visibleTags = visibleCats.filter((c) => c.mode === "tag");
    const visibleGroups = visibleCats.filter((c) => c.mode !== "tag");
    const base = [{ id: "all", name: t(locale, "tab.all"), mode: "group" as const }];
    if (showPinned) {
      base.push({ id: "pinned", name: t(locale, "tab.pinned"), mode: "group" as const });
    }
    return [
      ...base,
      ...visibleTags.map((c) => ({
        id: c.id,
        name: localizeCategoryName(c, locale),
        mode: "tag" as const,
      })),
      ...visibleGroups.map((c) => ({
        id: c.id,
        name: localizeCategoryName(c, locale),
        mode: "group" as const,
      })),
    ];
  }, [state?.categories, showPinned, locale]);

  useEffect(() => {
    if (!tabs.some((t) => t.id === activeTab)) {
      setActiveTab("all");
    }
  }, [tabs, activeTab]);

  const activeCategoryObj = useMemo(
    () => state?.categories.find((c) => c.id === activeTab),
    [state?.categories, activeTab]
  );

  const filteredItems = useMemo(() => {
    const items = state?.items ?? [];
    let scoped: DeckItem[];
    if (activeTab === "pinned") {
      if (pinnedMode === "auto") {
        scoped = items
          .filter((item) => item.launchCount > 0)
          .sort((a, b) => b.launchCount - a.launchCount)
          .slice(0, 15);
      } else if (pinnedMode === "hybrid") {
        const manual = items.filter((item) => item.pinned);
        const auto = items
          .filter((item) => !item.pinned && item.launchCount > 0)
          .sort((a, b) => b.launchCount - a.launchCount)
          .slice(0, 10);
        scoped = [...manual, ...auto];
      } else {
        scoped = items.filter((item) => item.pinned);
      }
    } else if (activeTab === "all") {
      scoped = items;
    } else if (activeCategoryObj?.mode === "tag") {
      scoped = items.filter((item) => (item.tagIds ?? []).includes(activeTab));
    } else {
      scoped = items.filter((item) => item.categoryId === activeTab);
    }
    return filterAndRankItems(scoped, query);
  }, [state?.items, activeTab, activeCategoryObj, pinnedMode, query]);

  useEffect(() => {
    setSelectedIndex((prev) => {
      if (filteredItems.length === 0) return 0;
      return Math.min(prev, filteredItems.length - 1);
    });
  }, [filteredItems.length]);

  useEffect(() => {
    keyboardNavRef.current = false;
    setSelectedIndex(0);
    if (gridWrapRef.current) {
      gridWrapRef.current.scrollTop = 0;
    }
    tabRefs.current[activeTab]?.scrollIntoView({
      behavior: "instant",
      inline: "nearest",
      block: "nearest",
    });
  }, [activeTab, query]);

  useEffect(() => {
    if (!keyboardNavRef.current) return;
    keyboardNavRef.current = false;
    const el = tileRefs.current[selectedIndex];
    el?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [selectedIndex]);

  const handleLaunch = useCallback(
    async (item: DeckItem) => {
      const res = await window.deck.launch(item.id);
      if (!res.ok) {
        showToast(
          res.error
            ? t(locale, "toast.launchFailedReason", { error: res.error })
            : t(locale, "toast.launchFailed")
        );
      }
    },
    [locale, showToast]
  );

  const handleImportDesktop = useCallback(async () => {
    setImporting(true);
    try {
      const res = await window.deck.importDesktop();
      setState(res.state);
      if (res.added > 0) {
        showToast(t(locale, "toast.importedDesktop", { count: res.added }));
      } else {
        showToast(t(locale, "toast.allDesktopImported"));
      }
    } finally {
      setImporting(false);
    }
  }, [locale, showToast]);

  const handlePickFiles = useCallback(async () => {
    const res = await window.deck.pickFiles(activeTab);
    setState(res.state);
    if (res.added > 0) showToast(t(locale, "toast.addedItems", { count: res.added }));
  }, [activeTab, locale, showToast]);

  const handlePickFolder = useCallback(async () => {
    const res = await window.deck.pickFolder(activeTab);
    setState(res.state);
    if (res.added > 0) showToast(t(locale, "toast.addedFolders", { count: res.added }));
  }, [activeTab, locale, showToast]);

  const handleRefreshIcons = useCallback(async () => {
    showToast(t(locale, "toast.refreshingIcons"));
    const next = await window.deck.refreshIcons();
    setState(next);
    showToast(t(locale, "toast.refreshedIcons"));
  }, [locale, showToast]);

  const handleAddUrl = useCallback(
    async (payload: { name: string; url: string; categoryId: string }) => {
      const res = await window.deck.addUrl(payload);
      setState(res.state);
      if (res.added > 0) {
        showToast(t(locale, "toast.addedUrl"));
        return true;
      }
      showToast(t(locale, "toast.urlExists"));
      return false;
    },
    [locale, showToast]
  );

  const handleClearAll = useCallback(async () => {
    const next = await window.deck.clearAllItems();
    setState(next);
    showToast(t(locale, "toast.clearedAll"));
  }, [locale, showToast]);

  const handlePickBackground = useCallback(async () => {
    const res = await window.deck.pickBackgroundImage();
    setState(res.state);
    if (res.ok) {
      showToast(t(locale, "toast.bgUpdated"));
    } else if (!res.canceled) {
      showToast(res.error || t(locale, "toast.bgInvalid"));
    }
  }, [locale, showToast]);

  const handleClearBackground = useCallback(async () => {
    const next = await window.deck.clearBackgroundImage();
    setState(next);
    showToast(t(locale, "toast.bgCleared"));
  }, [locale, showToast]);

  const handleAddInstalledApp = useCallback(
    async (entry: InstalledAppEntry) => {
      const res = await window.deck.addInstalledApp(entry, activeTab);
      setState(res.state);
      if (res.added > 0) {
        showToast(t(locale, "toast.appAdded", { name: entry.name }));
      } else {
        showToast(t(locale, "toast.appExists", { name: entry.name }));
      }
    },
    [activeTab, locale, showToast]
  );

  // Global Ctrl+V paste-to-add (files, local paths, or http(s) URLs; ordinary text still pastes into search)
  useEffect(() => {
    const looksLikePathOrUrlText = (raw: string): boolean => {
      const lines = raw
        .trim()
        .split(/\r?\n/)
        .map((line) => line.trim().replace(/^["'](.*)["']$/, "$1").trim())
        .filter(Boolean);
      if (lines.length === 0) return false;
      return lines.every((line) => /^https?:\/\/\S+$/i.test(line) || /^([a-zA-Z]:[\\/]|\\\\)/.test(line));
    };

    const onPaste = async (e: ClipboardEvent) => {
      if (isHidingRef.current || editingItem || showSettings || showAppPicker) return;

      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length > 0) {
        const paths = files
          .map((f) => window.deck.getPathForFile(f))
          .filter((p): p is string => Boolean(p));
        if (paths.length > 0) {
          e.preventDefault();
          const res = await window.deck.addPaths(paths, activeTab);
          setState(res.state);
          if (res.added > 0) {
            showToast(t(locale, "toast.addedShortcuts", { count: res.added }));
          } else if (res.skipped > 0) {
            showToast(t(locale, "toast.itemExists"));
          }
          return;
        }
      }

      const text = e.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim()) {
        // Explorer Ctrl+C files often carry CF_HDROP / FileNameW with empty text/plain
        e.preventDefault();
        const res = await window.deck.pasteClipboard(activeTab);
        if (res.handled) {
          setState(res.state);
          if (res.added > 0) {
            showToast(t(locale, "toast.addedShortcuts", { count: res.added }));
          } else if (res.skipped > 0) {
            showToast(t(locale, "toast.itemExists"));
          } else if (res.invalid) {
            showToast(t(locale, "toast.pathNotFound"));
          }
        }
        return;
      }

      if (looksLikePathOrUrlText(text)) {
        e.preventDefault();
        const res = await window.deck.pasteClipboard(activeTab, text);
        if (res.handled) {
          setState(res.state);
          if (res.added > 0) {
            showToast(t(locale, "toast.addedShortcuts", { count: res.added }));
          } else if (res.skipped > 0) {
            showToast(t(locale, "toast.itemExists"));
          } else if (res.invalid) {
            showToast(t(locale, "toast.pathNotFound"));
          }
        }
      }
    };

    const handler = (e: ClipboardEvent) => {
      void onPaste(e);
    };
    window.addEventListener("paste", handler);
    return () => window.removeEventListener("paste", handler);
  }, [activeTab, editingItem, locale, showAppPicker, showSettings, showToast]);

  // Global keyboard handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isHidingRef.current) return;
      if (e.isComposing || e.keyCode === 229) return;
      if (editingItem || showSettings || showAppPicker) {
        if (e.key === "Escape") {
          setEditingItem(null);
          setShowSettings(false);
          setShowAppPicker(false);
        }
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        if (contextMenu) {
          setContextMenu(null);
        } else if (query) {
          setQuery("");
        } else {
          setUserPinned(false);
          void window.deck.hide();
        }
        return;
      }

      if (e.key === "Tab") {
        e.preventDefault();
        const curIdx = tabs.findIndex((t) => t.id === activeTab);
        const dir = e.shiftKey ? -1 : 1;
        const nextIdx = (curIdx + dir + tabs.length) % tabs.length;
        setActiveTab(tabs[nextIdx].id);
        return;
      }

      if (filteredItems.length === 0) return;

      const hasModifier = e.ctrlKey || e.altKey || e.metaKey || e.shiftKey;

      if (e.key === "ArrowRight" && !hasModifier) {
        e.preventDefault();
        keyboardNavRef.current = true;
        setSelectedIndex((i) => Math.min(filteredItems.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" && !hasModifier) {
        e.preventDefault();
        keyboardNavRef.current = true;
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowDown" && !hasModifier) {
        e.preventDefault();
        keyboardNavRef.current = true;
        setSelectedIndex((i) => Math.min(filteredItems.length - 1, i + columns));
      } else if (e.key === "ArrowUp" && !hasModifier) {
        e.preventDefault();
        keyboardNavRef.current = true;
        setSelectedIndex((i) => Math.max(0, i - columns));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const target = filteredItems[selectedIndex];
        if (target) {
          void handleLaunch(target);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeTab,
    columns,
    contextMenu,
    editingItem,
    filteredItems,
    handleLaunch,
    query,
    selectedIndex,
    showAppPicker,
    showSettings,
    tabs,
  ]);

  // External file or web URL drag & drop
  const isExternalFileDrag = (e: React.DragEvent) =>
    !draggingTileId &&
    !e.dataTransfer.types.includes(TILE_DRAG_MIME) &&
    (e.dataTransfer.types.includes("Files") || e.dataTransfer.types.includes("text/uri-list"));

  const handleViewportDragEnter = (e: React.DragEvent) => {
    if (!isExternalFileDrag(e)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsFileDragging(true);
  };

  const handleViewportDragOver = (e: React.DragEvent) => {
    if (!isExternalFileDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleViewportDragLeave = (e: React.DragEvent) => {
    if (!isExternalFileDrag(e)) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsFileDragging(false);
    }
  };

  const handleViewportDrop = async (e: React.DragEvent) => {
    if (!isExternalFileDrag(e)) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsFileDragging(false);

    const files = Array.from(e.dataTransfer.files);
    const paths = files
      .map((f) => window.deck.getPathForFile(f))
      .filter((p): p is string => Boolean(p));

    if (paths.length > 0) {
      const res = await window.deck.addPaths(paths, activeTab);
      setState(res.state);
      if (res.added > 0) {
        showToast(t(locale, "toast.addedShortcuts", { count: res.added }));
      } else if (res.skipped > 0) {
        showToast(t(locale, "toast.itemExists"));
      }
      return;
    }

    const uriRaw =
      e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain") || "";
    const firstUrl = uriRaw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => /^https?:\/\/\S+$/i.test(line));
    if (firstUrl) {
      await handleAddUrl({ name: "", url: firstUrl, categoryId: activeTab });
    }
  };

  // Internal tile drag-to-reorder
  const handleTileDragStart = (e: React.DragEvent, id: string) => {
    setDraggingTileId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(TILE_DRAG_MIME, id);
  };

  const handleTileDragOver = (e: React.DragEvent, targetId: string) => {
    if (!draggingTileId || draggingTileId === targetId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverTileId !== targetId) {
      setDragOverTileId(targetId);
    }
  };

  const handleTileDrop = async (e: React.DragEvent, targetId: string) => {
    if (!draggingTileId || draggingTileId === targetId || !state) return;
    e.preventDefault();
    e.stopPropagation();

    const ids = state.items.map((i) => i.id);
    const fromIdx = ids.indexOf(draggingTileId);
    const toIdx = ids.indexOf(targetId);
    setDraggingTileId(null);
    setDragOverTileId(null);

    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);

    const next = await window.deck.reorderItems(ids);
    setState(next);
  };

  const handleTileDragEnd = () => {
    setDraggingTileId(null);
    setDragOverTileId(null);
    setDragOverTabId(null);
  };

  const handleDropTileOnTab = async (tabId: string) => {
    const movingId = draggingTileId;
    setDraggingTileId(null);
    setDragOverTileId(null);
    setDragOverTabId(null);
    if (!movingId || tabId === "all") return;
    if (tabId === "pinned") {
      const next = await window.deck.updateItem(movingId, { pinned: true });
      setState(next);
      showToast(t(locale, "toast.pinned"));
    } else {
      const targetTab = tabs.find((tItem) => tItem.id === tabId);
      if (targetTab?.mode === "tag") {
        const curItem = state?.items.find((i) => i.id === movingId);
        const curTags = curItem?.tagIds ?? [];
        const nextTags = curTags.includes(tabId) ? curTags : [...curTags, tabId];
        const next = await window.deck.updateItem(movingId, { tagIds: nextTags });
        setState(next);
        showToast(t(locale, "toast.addedToTag", { name: targetTab.name }));
      } else {
        const next = await window.deck.updateItem(movingId, { categoryId: tabId });
        setState(next);
        if (targetTab) showToast(t(locale, "toast.movedToCat", { name: targetTab.name }));
      }
    }
  };

  const activeTabLabel = tabs.find((tItem) => tItem.id === activeTab)?.name ?? t(locale, "tab.all");
  const hotkeyLabel = formatHotkeyLabel(state?.settings.hotkey ?? "Alt+Q");
  const totalItems = state?.items.length ?? 0;
  const isUpdateDismissed =
    updateState?.phase === "available" &&
    Boolean(updateState.latestVersion) &&
    state?.settings.dismissedUpdateVersion === updateState.latestVersion;
  const showUpdateBadge =
    Boolean(updateState) &&
    (updateState?.phase === "downloaded" ||
      updateState?.phase === "downloading" ||
      (updateState?.phase === "available" && !isUpdateDismissed));

  return (
    <div
      ref={viewportRef}
      className="viewport"
      onMouseDown={(e) => {
        if (
          e.target === viewportRef.current &&
          state?.settings.hideOnBlur &&
          !editingItem &&
          !showSettings &&
          !showAppPicker &&
          !userPinned
        ) {
          void window.deck.hide();
        }
      }}
      onDragEnter={handleViewportDragEnter}
      onDragOver={handleViewportDragOver}
      onDragLeave={handleViewportDragLeave}
      onDrop={(e) => void handleViewportDrop(e)}
    >
      <div
        className={[
          "deck-shell",
          hasCustomBg ? "has-custom-bg" : "",
          !hasCustomBg && bgPreset !== "none" ? `bg-preset-${bgPreset}` : "",
        ]
          .filter(Boolean)
          .join(" ")}
        style={{ "--shell-opacity": String(opacity) } as CSSProperties}
      >
        {hasCustomBg && bgImage && (
          <>
            <div
              className="deck-bg-image"
              style={{
                backgroundImage: `url("${bgImage}")`,
                filter: bgBlur > 0 ? `blur(${bgBlur}px)` : undefined,
                transform: bgBlur > 0 ? "scale(1.06)" : undefined,
              }}
              aria-hidden="true"
            />
            <div
              className="deck-bg-mask"
              style={{ opacity: bgMask }}
              aria-hidden="true"
            />
          </>
        )}
        {/* Top unified bar */}
        <header className="deck-header">
          <div className="search-wrap">
            <Search size={15} className="search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              className="search-input"
              placeholder={t(locale, "search.placeholder", { hotkey: hotkeyLabel })}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>

          <nav
            className="tab-strip"
            aria-label={t(locale, "tab.ariaLabel")}
            onWheel={(e) => {
              if (e.deltaY !== 0) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
          >
            {tabs.map((tab) => {
              const isActive = tab.id === activeTab;
              const isDropHover = dragOverTabId === tab.id && tab.id !== "all";
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  className={`tab-pill ${isActive ? "active" : ""} ${isDropHover ? "drop-hover" : ""}`}
                  onClick={() => {
                    setActiveTab(tab.id);
                    searchInputRef.current?.focus();
                  }}
                  onDragOver={(e) => {
                    if (!draggingTileId || tab.id === "all") return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverTabId !== tab.id) setDragOverTabId(tab.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverTabId === tab.id) setDragOverTabId(null);
                  }}
                  onDrop={(e) => {
                    if (!draggingTileId || tab.id === "all") return;
                    e.preventDefault();
                    e.stopPropagation();
                    void handleDropTileOnTab(tab.id);
                  }}
                >
                  {tab.name}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Main tile grid */}
        <main ref={gridWrapRef} className="deck-grid-wrap">
          {totalItems === 0 ? (
            <div className="empty-state">
              <div className="empty-title">{t(locale, "empty.title")}</div>
              <div className="empty-desc">{t(locale, "empty.desc")}</div>
              <div className="empty-actions">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={importing}
                  onClick={() => void handleImportDesktop()}
                >
                  <Download size={14} />
                  <span>{t(locale, importing ? "empty.importing" : "empty.importDesktop")}</span>
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => void handlePickFiles()}
                >
                  <Plus size={14} />
                  <span>{t(locale, "empty.manualAdd")}</span>
                </button>
              </div>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="empty-state subtle">
              <div className="empty-desc">
                {query
                  ? t(locale, "empty.noMatch", { query })
                  : activeTab === "pinned" && pinnedMode === "auto"
                    ? t(locale, "empty.emptyAutoPinned")
                    : t(locale, "empty.emptyGroup", { tab: activeTabLabel })}
              </div>
              {query.trim() && (
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => {
                    setAppPickerInitialQuery(query.trim());
                    setShowAppPicker(true);
                  }}
                >
                  <AppWindow size={13} />
                  <span>{t(locale, "empty.searchInstalled", { query: query.trim() })}</span>
                </button>
              )}
            </div>
          ) : (
            <div
              className={`deck-grid cols-${columns}`}
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
              role="grid"
            >
              {filteredItems.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                const isDraggingSelf = draggingTileId === item.id;
                const isDragOver = dragOverTileId === item.id;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      tileRefs.current[idx] = el;
                    }}
                    type="button"
                    draggable
                    className={[
                      "deck-tile",
                      isSelected ? "selected" : "",
                      isDraggingSelf ? "dragging" : "",
                      isDragOver ? "drag-over" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onMouseEnter={() => {
                      if (!draggingTileId) setSelectedIndex(idx);
                    }}
                    onClick={() => void handleLaunch(item)}
                    onDragStart={(e) => handleTileDragStart(e, item.id)}
                    onDragOver={(e) => handleTileDragOver(e, item.id)}
                    onDrop={(e) => void handleTileDrop(e, item.id)}
                    onDragEnd={handleTileDragEnd}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setSelectedIndex(idx);
                      setContextMenu({ x: e.clientX, y: e.clientY, item });
                    }}
                    title={
                      item.launchCount > 0
                        ? `${item.name} · ${t(locale, "tile.launchCount", { count: item.launchCount })}\n${item.target}`
                        : `${item.name}\n${item.target}`
                    }
                  >
                    {isSelected && !draggingTileId && (
                      <span className="tile-enter-badge" aria-hidden="true">
                        ↵
                      </span>
                    )}
                    <div className="tile-icon-box">
                      {item.kind === "folder" ? (
                        <FolderIcon />
                      ) : item.iconDataUrl ? (
                        <img
                          src={item.iconDataUrl}
                          alt=""
                          className="tile-icon-img"
                          loading="lazy"
                          decoding="async"
                          draggable={false}
                        />
                      ) : item.kind === "url" ? (
                        <div className="tile-monogram tile-url-icon">
                          <Globe size={18} />
                        </div>
                      ) : (
                        <div className="tile-monogram">{getFallbackMonogram(item.name)}</div>
                      )}
                    </div>
                    <span className="tile-label">{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </main>

        {isFileDragging && (
          <div className="drop-overlay">
            <div className="drop-card">
              {t(locale, "drop.hint", {
                target: activeTab === "all" ? t(locale, "tab.autoGroup") : activeTabLabel,
              })}
            </div>
          </div>
        )}

        {/* Minimal bottom footer */}
        <footer className="deck-footer">
          <div className="footer-left">
            {showUpdateBadge && updateState && (
              <div
                className={`footer-update-pill ${updateState.phase === "downloaded" ? "ready" : ""}`}
              >
                <button
                  type="button"
                  className="footer-update-btn"
                  title={
                    updateState.phase === "downloaded"
                      ? t(locale, "footer.updateReadyTitle")
                      : updateState.phase === "downloading"
                        ? t(locale, "footer.updateDownloadingTitle")
                        : t(locale, "footer.updateAvailableTitle", {
                            version: updateState.latestVersion ?? "",
                          })
                  }
                  onClick={() => {
                    if (updateState.phase === "downloaded") {
                      void window.deck.installUpdate();
                    } else {
                      setSettingsFocusSection("update");
                      setShowSettings(true);
                    }
                  }}
                >
                  <ArrowUpCircle size={12} />
                  <span>
                    {updateState.phase === "downloaded"
                      ? t(locale, "footer.updateReady", {
                          version: updateState.latestVersion ?? "",
                        })
                      : updateState.phase === "downloading"
                        ? t(locale, "footer.updateDownloading", {
                            progress: updateState.progress ?? 0,
                          })
                        : t(locale, "footer.updateAvailable", {
                            version: updateState.latestVersion ?? "",
                          })}
                  </span>
                </button>
                {updateState.phase === "available" && updateState.latestVersion && (
                  <button
                    type="button"
                    className="footer-update-dismiss"
                    title={t(locale, "footer.dismissUpdateTitle")}
                    aria-label={t(locale, "footer.dismissUpdateTitle")}
                    onClick={() => {
                      void window.deck
                        .updateSettings({ dismissedUpdateVersion: updateState.latestVersion })
                        .then((res) => setState(res.state));
                    }}
                  >
                    <X size={10} />
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="footer-hint">{t(locale, "footer.hint")}</div>
          <div className="footer-tools">
            <button
              type="button"
              className={`footer-icon-btn ${userPinned ? "pinned" : ""}`}
              title={t(locale, userPinned ? "footer.unpinTitle" : "footer.pinTitle")}
              onClick={() => {
                setUserPinned((prev) => {
                  const next = !prev;
                  showToast(t(locale, next ? "toast.windowPinned" : "toast.windowUnpinned"));
                  return next;
                });
              }}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              className="footer-icon-btn"
              title={t(locale, "footer.browseAppsTitle")}
              onClick={() => {
                setAppPickerInitialQuery("");
                setShowAppPicker(true);
              }}
            >
              <AppWindow size={13} />
            </button>
            <button
              type="button"
              className="footer-icon-btn"
              title={t(locale, "footer.importTitle")}
              onClick={() => void handleImportDesktop()}
            >
              <Download size={13} />
            </button>
            <button
              type="button"
              className="footer-icon-btn"
              title={t(locale, "footer.addTitle")}
              onClick={() => void handlePickFiles()}
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              className="footer-icon-btn"
              title={t(locale, "footer.settingsTitle")}
              onClick={() => {
                setSettingsFocusSection(showUpdateBadge ? "update" : null);
                setShowSettings(true);
              }}
            >
              {totalItems > 0 ? <SlidersHorizontal size={13} /> : <Settings size={13} />}
              {showUpdateBadge && (
                <span
                  className={`footer-icon-dot ${updateState?.phase === "downloaded" ? "ready" : ""}`}
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </footer>

        {toast && <div className="toast-pill">{toast}</div>}

        {contextMenu && (
          <ContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            item={contextMenu.item}
            locale={locale}
            showPinned={showPinned}
            activeTagCategory={activeCategoryObj?.mode === "tag" ? activeCategoryObj : undefined}
            onClose={() => setContextMenu(null)}
            onLaunch={(item) => void handleLaunch(item)}
            onTogglePin={(item) => {
              void window.deck.updateItem(item.id, { pinned: !item.pinned }).then(setState);
            }}
            onRemoveFromTag={(item, tagId) => {
              const nextTags = (item.tagIds ?? []).filter((tid) => tid !== tagId);
              void window.deck.updateItem(item.id, { tagIds: nextTags }).then((next) => {
                setState(next);
                showToast(t(locale, "toast.removedFromTag"));
              });
            }}
            onEdit={(item) => setEditingItem(item)}
            onReveal={(item) => void window.deck.revealItem(item.id)}
            onDelete={(item) => {
              void window.deck.deleteItem(item.id).then((next) => {
                setState(next);
                showToast(t(locale, "toast.removedItem", { name: item.name }));
              });
            }}
          />
        )}

        <Suspense fallback={null}>
          {editingItem && state && (
            <EditItemModal
              item={editingItem}
              categories={state.categories}
              locale={locale}
              showPinned={showPinned}
              onClose={() => setEditingItem(null)}
              onSave={(patch) => {
                void window.deck.updateItem(editingItem.id, patch).then((next) => {
                  setState(next);
                  setEditingItem(null);
                  showToast(t(locale, "toast.savedEdit"));
                });
              }}
            />
          )}

          {showSettings && state && (
            <SettingsModal
              settings={state.settings}
              categories={state.categories}
              items={state.items}
              displays={displays}
              updateState={updateState}
              locale={locale}
              focusSection={settingsFocusSection}
              onClose={() => {
                setShowSettings(false);
                setSettingsFocusSection(null);
              }}
              onUpdateSettings={async (patch: Partial<DeckSettings>) => {
                const res = await window.deck.updateSettings(patch);
                setState(res.state);
                return { ok: res.ok, error: res.error };
              }}
              onSaveCategories={async (categories: Category[]) => {
                const next = await window.deck.saveCategories(categories);
                setState(next);
              }}
              onUpdateItem={async (id, patch) => {
                const next = await window.deck.updateItem(id, patch);
                setState(next);
              }}
              onImportDesktop={handleImportDesktop}
              onOpenAppPicker={() => {
                setShowSettings(false);
                setSettingsFocusSection(null);
                setAppPickerInitialQuery("");
                setShowAppPicker(true);
              }}
              onRefreshIcons={handleRefreshIcons}
              onPickFiles={handlePickFiles}
              onPickFolder={handlePickFolder}
              onAddUrl={handleAddUrl}
              onClearAll={handleClearAll}
              onPickBackground={handlePickBackground}
              onClearBackground={handleClearBackground}
              onRelaunch={() => window.deck.relaunch()}
              onCheckUpdates={async () => {
                const next = await window.deck.checkForUpdates();
                setUpdateState(next);
              }}
              onDownloadUpdate={() => window.deck.downloadUpdate()}
              onInstallUpdate={() => window.deck.installUpdate()}
              onOpenReleasePage={() => window.deck.openReleasePage()}
            />
          )}

          {showAppPicker && state && (
            <InstalledAppsModal
              existingItems={state.items}
              targetLabel={activeTab === "all" ? t(locale, "tab.autoGroup") : activeTabLabel}
              initialQuery={appPickerInitialQuery}
              locale={locale}
              onClose={() => {
                setShowAppPicker(false);
                setAppPickerInitialQuery("");
                window.requestAnimationFrame(() => {
                  searchInputRef.current?.focus();
                });
              }}
              onAddApp={handleAddInstalledApp}
            />
          )}
        </Suspense>
      </div>
    </div>
  );
}
