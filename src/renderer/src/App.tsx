import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpCircle, Download, Globe, Plus, Search, Settings, SlidersHorizontal } from "lucide-react";
import type {
  Category,
  DeckItem,
  DeckSettings,
  DeckState,
  DisplayInfo,
  UpdateState,
} from "../../shared/types";
import { ContextMenu } from "./components/ContextMenu";
import { EditItemModal } from "./components/EditItemModal";
import { FolderIcon } from "./components/FolderIcon";
import { SettingsModal } from "./components/SettingsModal";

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
  const [importing, setImporting] = useState<boolean>(false);
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);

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
    const offSettings = window.deck.onOpenSettings(() => {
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
    const pinned = Boolean(editingItem || showSettings);
    void window.deck.setPinWindow(pinned);
  }, [editingItem, showSettings]);

  const showPinned = state?.settings.showPinned ?? true;

  const tabs = useMemo(() => {
    const visibleCats = (state?.categories ?? []).filter((c) => !c.hidden);
    const visibleTags = visibleCats.filter((c) => c.mode === "tag");
    const visibleGroups = visibleCats.filter((c) => c.mode !== "tag");
    const base = [{ id: "all", name: "全部", mode: "group" as const }];
    if (showPinned) {
      base.push({ id: "pinned", name: "常用", mode: "group" as const });
    }
    return [
      ...base,
      ...visibleTags.map((c) => ({ id: c.id, name: c.name, mode: "tag" as const })),
      ...visibleGroups.map((c) => ({ id: c.id, name: c.name, mode: "group" as const })),
    ];
  }, [state?.categories, showPinned]);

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
    const q = query.trim().toLowerCase();

    return items.filter((item) => {
      if (activeTab === "pinned" && !item.pinned) return false;
      if (activeTab !== "all" && activeTab !== "pinned") {
        if (activeCategoryObj?.mode === "tag") {
          if (!(item.tagIds ?? []).includes(activeTab)) return false;
        } else if (item.categoryId !== activeTab) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.target.toLowerCase().includes(q)
      );
    });
  }, [state?.items, activeTab, activeCategoryObj, query]);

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
        showToast(res.error ? `启动失败：${res.error}` : "启动失败");
      }
    },
    [showToast]
  );

  const handleImportDesktop = useCallback(async () => {
    setImporting(true);
    try {
      const res = await window.deck.importDesktop();
      setState(res.state);
      if (res.added > 0) {
        showToast(`已导入 ${res.added} 个桌面快捷方式`);
      } else {
        showToast("桌面快捷方式已全部在工作台中");
      }
    } finally {
      setImporting(false);
    }
  }, [showToast]);

  const handlePickFiles = useCallback(async () => {
    const res = await window.deck.pickFiles(activeTab);
    setState(res.state);
    if (res.added > 0) showToast(`已添加 ${res.added} 个项目`);
  }, [activeTab, showToast]);

  const handlePickFolder = useCallback(async () => {
    const res = await window.deck.pickFolder(activeTab);
    setState(res.state);
    if (res.added > 0) showToast(`已添加 ${res.added} 个文件夹`);
  }, [activeTab, showToast]);

  const handleRefreshIcons = useCallback(async () => {
    showToast("正在刷新高清图标...");
    const next = await window.deck.refreshIcons();
    setState(next);
    showToast("所有图标已刷新为高清版本");
  }, [showToast]);

  const handleAddUrl = useCallback(
    async (payload: { name: string; url: string; categoryId: string }) => {
      const res = await window.deck.addUrl(payload);
      setState(res.state);
      if (res.added > 0) {
        showToast("已添加网址链接");
        return true;
      }
      showToast("该网址已存在于工作台中");
      return false;
    },
    [showToast]
  );

  const handleClearAll = useCallback(async () => {
    const next = await window.deck.clearAllItems();
    setState(next);
    showToast("已清空全部快捷方式");
  }, [showToast]);

  // Global keyboard handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isHidingRef.current) return;
      if (editingItem || showSettings) {
        if (e.key === "Escape") {
          setEditingItem(null);
          setShowSettings(false);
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

      const isInputFocused = document.activeElement === searchInputRef.current;
      const allowHorizontal = !isInputFocused || query.length === 0;

      if (e.key === "ArrowRight" && allowHorizontal) {
        e.preventDefault();
        keyboardNavRef.current = true;
        setSelectedIndex((i) => Math.min(filteredItems.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" && allowHorizontal) {
        e.preventDefault();
        keyboardNavRef.current = true;
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        keyboardNavRef.current = true;
        setSelectedIndex((i) => Math.min(filteredItems.length - 1, i + columns));
      } else if (e.key === "ArrowUp") {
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
    showSettings,
    tabs,
  ]);

  // External file drag & drop
  const isExternalFileDrag = (e: React.DragEvent) =>
    !draggingTileId &&
    e.dataTransfer.types.includes("Files") &&
    !e.dataTransfer.types.includes(TILE_DRAG_MIME);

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

    if (paths.length === 0) return;
    const res = await window.deck.addPaths(paths, activeTab);
    setState(res.state);
    if (res.added > 0) {
      showToast(`已添加 ${res.added} 个快捷方式`);
    } else if (res.skipped > 0) {
      showToast("该项目已存在于工作台中");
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
      showToast("已加入「常用」");
    } else {
      const targetTab = tabs.find((t) => t.id === tabId);
      if (targetTab?.mode === "tag") {
        const curItem = state?.items.find((i) => i.id === movingId);
        const curTags = curItem?.tagIds ?? [];
        const nextTags = curTags.includes(tabId) ? curTags : [...curTags, tabId];
        const next = await window.deck.updateItem(movingId, { tagIds: nextTags });
        setState(next);
        showToast(`已加入「${targetTab.name}」标签`);
      } else {
        const next = await window.deck.updateItem(movingId, { categoryId: tabId });
        setState(next);
        if (targetTab) showToast(`已移入「${targetTab.name}」`);
      }
    }
  };

  const activeTabLabel = tabs.find((t) => t.id === activeTab)?.name ?? "全部";
  const hotkeyLabel = formatHotkeyLabel(state?.settings.hotkey ?? "Alt+Q");
  const totalItems = state?.items.length ?? 0;

  return (
    <div
      ref={viewportRef}
      className="viewport"
      onDragEnter={handleViewportDragEnter}
      onDragOver={handleViewportDragOver}
      onDragLeave={handleViewportDragLeave}
      onDrop={(e) => void handleViewportDrop(e)}
    >
      <div
        className="deck-shell"
        style={{ background: `rgba(17, 23, 29, ${opacity})` }}
      >
        {/* Top unified bar */}
        <header className="deck-header">
          <div className="search-wrap">
            <Search size={15} className="search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              className="search-input"
              placeholder={`输入搜索... [${hotkeyLabel}]`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>

          <nav
            className="tab-strip"
            aria-label="分组切换"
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
              <div className="empty-title">Link 工作台还是空的</div>
              <div className="empty-desc">
                一键导入当前桌面与公共桌面的软件、游戏和目录快捷方式，或直接将任意文件/文件夹拖入此处
              </div>
              <div className="empty-actions">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={importing}
                  onClick={() => void handleImportDesktop()}
                >
                  <Download size={14} />
                  <span>{importing ? "正在扫描导入..." : "一键导入桌面快捷方式"}</span>
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => void handlePickFiles()}
                >
                  <Plus size={14} />
                  <span>手动添加</span>
                </button>
              </div>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="empty-state subtle">
              <div className="empty-desc">
                {query ? `未找到匹配 “${query}” 的快捷方式` : `「${activeTabLabel}」中还没有项目，可直接拖入添加`}
              </div>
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
                    title={`${item.name}\n${item.target}`}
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

          {isFileDragging && (
            <div className="drop-overlay">
              <div className="drop-card">
                松手添加到「{activeTab === "all" ? "自动分组" : activeTabLabel}」
              </div>
            </div>
          )}
        </main>

        {/* Minimal bottom footer */}
        <footer className="deck-footer">
          <div className="footer-left">
            {updateState &&
              (updateState.phase === "available" ||
                updateState.phase === "downloading" ||
                updateState.phase === "downloaded") && (
                <button
                  type="button"
                  className={`footer-update-btn ${updateState.phase === "downloaded" ? "ready" : ""}`}
                  title={
                    updateState.phase === "downloaded"
                      ? "点击重启并安装新版本"
                      : updateState.phase === "downloading"
                        ? "正在后台下载新版本..."
                        : `发现新版本 v${updateState.latestVersion ?? ""}`
                  }
                  onClick={() => {
                    if (updateState.phase === "downloaded") {
                      void window.deck.installUpdate();
                    } else {
                      setShowSettings(true);
                    }
                  }}
                >
                  <ArrowUpCircle size={12} />
                  <span>
                    {updateState.phase === "downloaded"
                      ? `重启更新 v${updateState.latestVersion ?? ""}`
                      : updateState.phase === "downloading"
                        ? `更新中 ${updateState.progress ?? 0}%`
                        : `发现新版本 v${updateState.latestVersion ?? ""}`}
                  </span>
                </button>
              )}
          </div>
          <div className="footer-hint">↵ 启动 · Tab 切分组 · Esc 隐藏</div>
          <div className="footer-tools">
            <button
              type="button"
              className="footer-icon-btn"
              title="一键扫描导入桌面快捷方式"
              onClick={() => void handleImportDesktop()}
            >
              <Download size={13} />
            </button>
            <button
              type="button"
              className="footer-icon-btn"
              title="添加文件 / 快捷方式"
              onClick={() => void handlePickFiles()}
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              className="footer-icon-btn"
              title="Link 设置"
              onClick={() => setShowSettings(true)}
            >
              {totalItems > 0 ? <SlidersHorizontal size={13} /> : <Settings size={13} />}
            </button>
          </div>
        </footer>

        {toast && <div className="toast-pill">{toast}</div>}

        {contextMenu && (
          <ContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            item={contextMenu.item}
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
                showToast("已移出该标签");
              });
            }}
            onEdit={(item) => setEditingItem(item)}
            onReveal={(item) => void window.deck.revealItem(item.id)}
            onDelete={(item) => {
              void window.deck.deleteItem(item.id).then((next) => {
                setState(next);
                showToast(`已移除「${item.name}」`);
              });
            }}
          />
        )}

        {editingItem && state && (
          <EditItemModal
            item={editingItem}
            categories={state.categories}
            showPinned={showPinned}
            onClose={() => setEditingItem(null)}
            onSave={(patch) => {
              void window.deck.updateItem(editingItem.id, patch).then((next) => {
                setState(next);
                setEditingItem(null);
                showToast("已保存修改");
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
            onClose={() => setShowSettings(false)}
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
            onRefreshIcons={handleRefreshIcons}
            onPickFiles={handlePickFiles}
            onPickFolder={handlePickFolder}
            onAddUrl={handleAddUrl}
            onClearAll={handleClearAll}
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
      </div>
    </div>
  );
}
