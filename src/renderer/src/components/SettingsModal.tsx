import { useMemo, useState } from "react";
import {
  ArrowUpCircle,
  Check,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderPlus,
  Globe,
  GripVertical,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  Category,
  CategoryMode,
  DeckItem,
  DeckSettings,
  DisplayInfo,
  UpdateState,
} from "../../../shared/types";
import { CustomSelect } from "./CustomSelect";
import { FolderIcon } from "./FolderIcon";
import { ToggleSwitch } from "./ToggleSwitch";

type SettingsTab = "general" | "categories" | "data";

const ORG_ITEM_MIME = "application/x-link-org-item";
const ORG_CAT_MIME = "application/x-link-org-cat";

interface SettingsModalProps {
  settings: DeckSettings;
  categories: Category[];
  items: DeckItem[];
  displays: DisplayInfo[];
  updateState: UpdateState | null;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<DeckSettings>) => Promise<{ ok: boolean; error?: string }>;
  onSaveCategories: (categories: Category[]) => Promise<void>;
  onUpdateItem: (
    id: string,
    patch: Partial<Pick<DeckItem, "categoryId" | "tagIds" | "pinned">>
  ) => Promise<void>;
  onImportDesktop: () => Promise<void>;
  onRefreshIcons: () => Promise<void>;
  onPickFiles: () => Promise<void>;
  onPickFolder: () => Promise<void>;
  onAddUrl: (payload: { name: string; url: string; categoryId: string }) => Promise<boolean>;
  onClearAll: () => Promise<void>;
  onRelaunch: () => Promise<void>;
  onCheckUpdates: () => Promise<void>;
  onDownloadUpdate: () => Promise<void>;
  onInstallUpdate: () => Promise<void>;
  onOpenReleasePage: () => Promise<void>;
}

function eventToAccelerator(e: React.KeyboardEvent): string | null {
  const modifiers: string[] = [];
  if (e.ctrlKey) modifiers.push("CommandOrControl");
  if (e.altKey) modifiers.push("Alt");
  if (e.shiftKey) modifiers.push("Shift");

  const ignore = new Set(["Control", "Alt", "Shift", "Meta"]);
  if (ignore.has(e.key) || modifiers.length === 0) return null;

  let key = e.key;
  if (key === " ") key = "Space";
  else if (key.length === 1) key = key.toUpperCase();
  else if (key === "`") key = "`";
  else if (key.startsWith("Arrow")) key = key.replace("Arrow", "");

  return [...modifiers, key].join("+");
}

export function SettingsModal({
  settings,
  categories,
  items,
  displays,
  updateState,
  onClose,
  onUpdateSettings,
  onSaveCategories,
  onUpdateItem,
  onImportDesktop,
  onRefreshIcons,
  onPickFiles,
  onPickFolder,
  onAddUrl,
  onClearAll,
  onRelaunch,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onOpenReleasePage,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>("general");
  const [initialLowMemory] = useState<boolean>(settings.lowMemoryMode);

  // Hotkey
  const [hotkey, setHotkey] = useState(settings.hotkey);
  const [recording, setRecording] = useState(false);
  const [hotkeyMsg, setHotkeyMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Categories & organizer
  const [localCats, setLocalCats] = useState<Category[]>(categories);
  const [newCatName, setNewCatName] = useState("");
  const [newCatMode, setNewCatMode] = useState<CategoryMode>("group");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  const [viewCatFilter, setViewCatFilter] = useState<string>("all");

  // Drag states (separate for item-assign vs category-reorder)
  const [dragItemId, setDragItemId] = useState<string | null>(null);
  const [hoverDropCatId, setHoverDropCatId] = useState<string | null>(null);
  const [dragCatId, setDragCatId] = useState<string | null>(null);
  const [hoverReorderCatId, setHoverReorderCatId] = useState<string | null>(null);

  // Add URL
  const [urlName, setUrlName] = useState("");
  const [urlValue, setUrlValue] = useState("");
  const [urlCatId, setUrlCatId] = useState(categories[0]?.id ?? "tools");

  // Clear confirmation
  const [confirmClear, setConfirmClear] = useState(false);

  const tagCats = useMemo(() => localCats.filter((c) => c.mode === "tag"), [localCats]);
  const groupCats = useMemo(() => localCats.filter((c) => c.mode !== "tag"), [localCats]);
  const exclusiveGroupCount = groupCats.length;

  const countByCat = useMemo(() => {
    const counts: Record<string, number> = { all: items.length, pinned: 0 };
    for (const c of localCats) counts[c.id] = 0;
    for (const item of items) {
      if (item.pinned) counts.pinned += 1;
      counts[item.categoryId] = (counts[item.categoryId] ?? 0) + 1;
      for (const tid of item.tagIds ?? []) {
        counts[tid] = (counts[tid] ?? 0) + 1;
      }
    }
    return counts;
  }, [items, localCats]);

  const activeViewCat = useMemo(
    () => localCats.find((c) => c.id === viewCatFilter),
    [localCats, viewCatFilter]
  );

  const organizerItems = useMemo(() => {
    if (viewCatFilter === "all") return items;
    if (viewCatFilter === "pinned") return items.filter((i) => i.pinned);
    if (activeViewCat?.mode === "tag") {
      return items.filter((i) => (i.tagIds ?? []).includes(activeViewCat.id));
    }
    return items.filter((i) => i.categoryId === viewCatFilter);
  }, [items, viewCatFilter, activeViewCat]);

  const catNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of localCats) map.set(c.id, c.name);
    return map;
  }, [localCats]);

  const displaySelectValue =
    settings.displayMode === "fixed" && settings.displayId !== undefined
      ? `fixed:${settings.displayId}`
      : settings.displayMode === "primary"
        ? "primary"
        : "cursor";

  const displayOptions = useMemo(() => {
    const opts = [
      { value: "cursor", label: "跟随鼠标所在屏幕" },
      { value: "primary", label: "始终在主屏幕" },
    ];
    displays.forEach((d, idx) => {
      const role = d.isPrimary ? "主屏" : `副屏 ${idx}`;
      opts.push({
        value: `fixed:${d.id}`,
        label: `${role} · ${d.label} (${d.width}×${d.height})`,
      });
    });
    if (
      settings.displayMode === "fixed" &&
      settings.displayId !== undefined &&
      !displays.some((d) => d.id === settings.displayId)
    ) {
      opts.push({
        value: `fixed:${settings.displayId}`,
        label: "已断开的显示器（当前回退主屏）",
      });
    }
    return opts;
  }, [displays, settings.displayMode, settings.displayId]);

  const handleDisplaySelectChange = (val: string) => {
    if (val === "cursor") {
      void onUpdateSettings({ displayMode: "cursor", displayId: undefined });
    } else if (val === "primary") {
      void onUpdateSettings({ displayMode: "primary", displayId: undefined });
    } else if (val.startsWith("fixed:")) {
      const id = Number(val.slice("fixed:".length));
      if (!Number.isNaN(id)) {
        void onUpdateSettings({ displayMode: "fixed", displayId: id });
      }
    }
  };

  const applyHotkey = async (acc: string) => {
    setHotkey(acc);
    const res = await onUpdateSettings({ hotkey: acc });
    if (res.ok) {
      setHotkeyMsg({ type: "ok", text: `已生效：${acc.replace("CommandOrControl", "Ctrl")}` });
    } else {
      setHotkey(settings.hotkey);
      setHotkeyMsg({ type: "err", text: res.error || "快捷键设置失败" });
    }
  };

  const handleHotkeyKeyDown = async (e: React.KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      setRecording(false);
      return;
    }
    const acc = eventToAccelerator(e);
    if (!acc) return;
    setRecording(false);
    await applyHotkey(acc);
  };

  const commitCategories = async (next: Category[]) => {
    setLocalCats(next);
    await onSaveCategories(next);
  };

  const handleAddCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const id = `${newCatMode === "tag" ? "tag" : "cat"}-${Date.now().toString(36)}`;
    const nextCat: Category = { id, name: trimmed, mode: newCatMode, hidden: false };
    setNewCatName("");
    if (newCatMode === "tag") {
      await commitCategories([...tagCats, nextCat, ...groupCats]);
    } else {
      await commitCategories([...tagCats, ...groupCats, nextCat]);
    }
  };

  const handleSaveRename = async (id: string) => {
    const trimmed = editingCatName.trim();
    setEditingCatId(null);
    if (!trimmed) return;
    await commitCategories(localCats.map((c) => (c.id === id ? { ...c, name: trimmed } : c)));
  };

  const handleToggleCatHidden = async (cat: Category) => {
    await commitCategories(
      localCats.map((c) => (c.id === cat.id ? { ...c, hidden: !c.hidden } : c))
    );
  };

  const handleRemoveCategory = async (cat: Category) => {
    if (cat.mode !== "tag" && exclusiveGroupCount <= 1) return;
    if (viewCatFilter === cat.id) setViewCatFilter("all");
    await commitCategories(localCats.filter((c) => c.id !== cat.id));
  };

  const handleReorderCategoryDrop = async (targetCatId: string) => {
    const sourceId = dragCatId;
    setDragCatId(null);
    setHoverReorderCatId(null);
    if (!sourceId || sourceId === targetCatId) return;
    const source = localCats.find((c) => c.id === sourceId);
    const target = localCats.find((c) => c.id === targetCatId);
    if (!source || !target || (source.mode ?? "group") !== (target.mode ?? "group")) return;

    const list = source.mode === "tag" ? [...tagCats] : [...groupCats];
    const fromIdx = list.findIndex((c) => c.id === sourceId);
    const toIdx = list.findIndex((c) => c.id === targetCatId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    await commitCategories(source.mode === "tag" ? [...list, ...groupCats] : [...tagCats, ...list]);
  };

  const handleDropItemOnCategory = async (targetCatId: string) => {
    const movingId = dragItemId;
    setDragItemId(null);
    setHoverDropCatId(null);
    if (!movingId) return;

    if (targetCatId === "pinned") {
      await onUpdateItem(movingId, { pinned: true });
      return;
    }

    const targetCat = localCats.find((c) => c.id === targetCatId);
    if (!targetCat) return;

    if (targetCat.mode === "tag") {
      const existing = items.find((i) => i.id === movingId);
      const curTags = existing?.tagIds ?? [];
      if (!curTags.includes(targetCat.id)) {
        await onUpdateItem(movingId, { tagIds: [...curTags, targetCat.id] });
      }
    } else {
      await onUpdateItem(movingId, { categoryId: targetCat.id });
    }
  };

  const handleRemoveFromTagView = async (item: DeckItem) => {
    if (viewCatFilter === "pinned") {
      await onUpdateItem(item.id, { pinned: false });
    } else if (activeViewCat?.mode === "tag") {
      const nextTags = (item.tagIds ?? []).filter((tid) => tid !== activeViewCat.id);
      await onUpdateItem(item.id, { tagIds: nextTags });
    }
  };

  const handleAddUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlValue.trim()) return;
    const ok = await onAddUrl({ name: urlName, url: urlValue, categoryId: urlCatId });
    if (ok) {
      setUrlName("");
      setUrlValue("");
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal-card modal-settings" onMouseDown={(e) => e.stopPropagation()}>
        {/* Left Navigation Rail */}
        <aside className="settings-sidebar">
          <div className="settings-brand">Link 设置</div>
          <nav className="settings-nav">
            <button
              type="button"
              className={`settings-nav-item ${tab === "general" ? "active" : ""}`}
              onClick={() => setTab("general")}
            >
              <Sliders size={14} />
              <span>常规与外观</span>
            </button>
            <button
              type="button"
              className={`settings-nav-item ${tab === "categories" ? "active" : ""}`}
              onClick={() => setTab("categories")}
            >
              <Layers size={14} />
              <span>分组与归类</span>
            </button>
            <button
              type="button"
              className={`settings-nav-item ${tab === "data" ? "active" : ""}`}
              onClick={() => {
                setTab("data");
                setConfirmClear(false);
              }}
            >
              <Database size={14} />
              <span>导入与数据</span>
            </button>
          </nav>
          <div className="settings-sidebar-foot">共收录 {items.length} 项</div>
        </aside>

        {/* Right Content Pane */}
        <section className="settings-main">
          <div className="settings-main-header">
            <span>
              {tab === "general"
                ? "常规与外观"
                : tab === "categories"
                  ? "分组管理与拖拽归类"
                  : "导入与数据管理"}
            </span>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
              <X size={14} />
            </button>
          </div>

          <div className="settings-main-body">
            {tab === "general" && (
              <>
                <div className="settings-group">
                  <div className="group-title">全局呼出快捷键</div>
                  <div className="hotkey-controls">
                    <button
                      type="button"
                      className={`hotkey-btn ${recording ? "recording" : ""}`}
                      onClick={() => {
                        setRecording(true);
                        setHotkeyMsg(null);
                      }}
                      onKeyDown={recording ? handleHotkeyKeyDown : undefined}
                      onBlur={() => setRecording(false)}
                    >
                      {recording ? "请直接按下组合键..." : hotkey.replace("CommandOrControl", "Ctrl")}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      title="恢复默认 Alt + Q"
                      onClick={() => void applyHotkey("Alt+Q")}
                    >
                      <RotateCcw size={12} />
                      <span>默认 Alt+Q</span>
                    </button>
                  </div>
                  {hotkeyMsg && (
                    <div className={`hint-msg ${hotkeyMsg.type === "err" ? "err" : ""}`}>
                      {hotkeyMsg.text}
                    </div>
                  )}
                </div>

                <div className="settings-group">
                  <div className="group-title">网格与外观</div>
                  <div className="setting-row">
                    <span>每行显示列数</span>
                    <div className="segmented">
                      {([5, 6] as const).map((cols) => (
                        <button
                          key={cols}
                          type="button"
                          className={`seg-btn ${settings.columns === cols ? "active" : ""}`}
                          onClick={() => void onUpdateSettings({ columns: cols })}
                        >
                          {cols} 列
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setting-row">
                    <span>窗口不透明度（{Math.round(settings.opacity * 100)}%）</span>
                    <input
                      type="range"
                      className="opacity-slider"
                      min={0.78}
                      max={1}
                      step={0.02}
                      value={settings.opacity}
                      style={{
                        background: `linear-gradient(to right, rgba(90, 178, 255, 0.52) 0%, rgba(90, 178, 255, 0.52) ${Math.round(((settings.opacity - 0.78) / 0.22) * 100)}%, rgba(255, 255, 255, 0.1) ${Math.round(((settings.opacity - 0.78) / 0.22) * 100)}%, rgba(255, 255, 255, 0.1) 100%)`,
                      }}
                      onChange={(e) =>
                        void onUpdateSettings({ opacity: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>

                <div className="settings-group">
                  <div className="group-title">窗口行为</div>
                  <div className="setting-row">
                    <span>弹出屏幕</span>
                    <CustomSelect
                      className="display-select"
                      value={displaySelectValue}
                      options={displayOptions}
                      onChange={handleDisplaySelectChange}
                    />
                  </div>
                  <ToggleSwitch
                    label="启动项目后自动隐藏窗口"
                    checked={settings.hideOnLaunch}
                    onChange={(next) => void onUpdateSettings({ hideOnLaunch: next })}
                  />
                  <ToggleSwitch
                    label="点击窗口外部时自动隐藏"
                    checked={settings.hideOnBlur}
                    onChange={(next) => void onUpdateSettings({ hideOnBlur: next })}
                  />
                  <ToggleSwitch
                    label="开机自动启动"
                    checked={settings.autoStart}
                    onChange={(next) => void onUpdateSettings({ autoStart: next })}
                  />
                  <ToggleSwitch
                    label="低内存模式（关闭硬件加速）"
                    checked={settings.lowMemoryMode}
                    onChange={(next) => void onUpdateSettings({ lowMemoryMode: next })}
                  />
                  {settings.lowMemoryMode !== initialLowMemory && (
                    <div className="restart-banner">
                      <span>切换硬件加速模式需重启后生效</span>
                      <button
                        type="button"
                        className="btn-primary btn-sm"
                        onClick={() => void onRelaunch()}
                      >
                        立即重启
                      </button>
                    </div>
                  )}
                </div>

                <div className="settings-group">
                  <div className="group-title">软件更新</div>
                  <div className="setting-row">
                    <span>
                      当前版本 v{updateState?.currentVersion ?? "0.2.0"}
                      {updateState?.isPortable ? "（便携版）" : ""}
                    </span>
                    <div className="update-actions">
                      {updateState?.phase === "downloaded" ? (
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          onClick={() => void onInstallUpdate()}
                        >
                          <ArrowUpCircle size={12} />
                          <span>重启并安装 v{updateState.latestVersion}</span>
                        </button>
                      ) : updateState?.phase === "available" ? (
                        updateState.isPortable || updateState.isDev ? (
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            onClick={() => void onOpenReleasePage()}
                          >
                            <ExternalLink size={12} />
                            <span>前往下载 v{updateState.latestVersion}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            onClick={() => void onDownloadUpdate()}
                          >
                            <Download size={12} />
                            <span>立即更新 v{updateState.latestVersion}</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          disabled={
                            updateState?.phase === "checking" ||
                            updateState?.phase === "downloading"
                          }
                          onClick={() => void onCheckUpdates()}
                        >
                          <RefreshCw
                            size={12}
                            className={updateState?.phase === "checking" ? "spin" : ""}
                          />
                          <span>
                            {updateState?.phase === "checking"
                              ? "正在检查..."
                              : updateState?.phase === "downloading"
                                ? `下载中 ${updateState.progress ?? 0}%`
                                : "检查更新"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                  {updateState?.phase === "downloading" && (
                    <div className="update-progress-track">
                      <div
                        className="update-progress-fill"
                        style={{ width: `${updateState.progress ?? 0}%` }}
                      />
                    </div>
                  )}
                  {updateState?.phase === "not-available" && (
                    <div className="hint-msg">当前已是最新版本</div>
                  )}
                  {updateState?.phase === "available" && updateState.releaseNotes && (
                    <div className="update-notes">{updateState.releaseNotes}</div>
                  )}
                  {updateState?.phase === "error" && updateState.error && (
                    <div className="hint-msg err">{updateState.error}</div>
                  )}
                </div>
              </>
            )}

            {tab === "categories" && (
              <div className="organizer-layout">
                {/* Left: Category Drop Buckets + Drag-Reorder + Eye Toggle */}
                <div className="organizer-buckets">
                  <div className="group-title">分组（拖入归类 / 拖动手柄排序）</div>
                  <div className="bucket-list">
                    {/* Built-in: 全部 (cannot delete) */}
                    <button
                      type="button"
                      className={`bucket-row ${viewCatFilter === "all" ? "active" : ""}`}
                      onClick={() => setViewCatFilter("all")}
                    >
                      <span className="bucket-name">全部</span>
                      <span className="bucket-count">{countByCat.all}</span>
                    </button>

                    {/* Built-in: 常用 (eye toggle, cannot delete) */}
                    <div
                      className={[
                        "bucket-row",
                        viewCatFilter === "pinned" ? "active" : "",
                        !settings.showPinned ? "is-hidden" : "",
                        hoverDropCatId === "pinned" ? "drop-target" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => setViewCatFilter("pinned")}
                      onDragOver={(e) => {
                        if (!dragItemId) return;
                        e.preventDefault();
                        setHoverDropCatId("pinned");
                      }}
                      onDragLeave={() => {
                        if (hoverDropCatId === "pinned") setHoverDropCatId(null);
                      }}
                      onDrop={(e) => {
                        if (!dragItemId) return;
                        e.preventDefault();
                        void handleDropItemOnCategory("pinned");
                      }}
                    >
                      <span className="bucket-name">★ 常用</span>
                      <div className="bucket-right" onClick={(e) => e.stopPropagation()}>
                        <span className={`bucket-count ${!settings.showPinned ? "hide-when-always" : ""}`}>
                          {countByCat.pinned}
                        </span>
                        <div className={`bucket-hover-actions ${!settings.showPinned ? "always-show" : ""}`}>
                          <button
                            type="button"
                            className="mini-btn"
                            title={settings.showPinned ? "在顶部栏隐藏「常用」" : "在顶部栏显示「常用」"}
                            onClick={() =>
                              void onUpdateSettings({ showPinned: !settings.showPinned })
                            }
                          >
                            {settings.showPinned ? <Eye size={11} /> : <EyeOff size={11} />}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* User multi-belong tags (right after 常用, above divider) */}
                    {tagCats.map((cat) => {
                      const isHidden = Boolean(cat.hidden);
                      return (
                        <div
                          key={cat.id}
                          draggable={editingCatId !== cat.id}
                          className={[
                            "bucket-row",
                            viewCatFilter === cat.id ? "active" : "",
                            isHidden ? "is-hidden" : "",
                            hoverDropCatId === cat.id ? "drop-target" : "",
                            dragCatId === cat.id ? "cat-dragging" : "",
                            hoverReorderCatId === cat.id ? "cat-reorder-over" : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          onClick={() => setViewCatFilter(cat.id)}
                          onDragStart={(e) => {
                            if (editingCatId === cat.id) return;
                            setDragCatId(cat.id);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData(ORG_CAT_MIME, cat.id);
                          }}
                          onDragOver={(e) => {
                            if (dragItemId) {
                              e.preventDefault();
                              setHoverDropCatId(cat.id);
                            } else if (
                              dragCatId &&
                              dragCatId !== cat.id &&
                              tagCats.some((t) => t.id === dragCatId)
                            ) {
                              e.preventDefault();
                              setHoverReorderCatId(cat.id);
                            }
                          }}
                          onDragLeave={() => {
                            if (hoverDropCatId === cat.id) setHoverDropCatId(null);
                            if (hoverReorderCatId === cat.id) setHoverReorderCatId(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragItemId) {
                              void handleDropItemOnCategory(cat.id);
                            } else if (dragCatId) {
                              void handleReorderCategoryDrop(cat.id);
                            }
                          }}
                          onDragEnd={() => {
                            setDragCatId(null);
                            setHoverReorderCatId(null);
                          }}
                          title="多归属标签：拖入链接不会移出原分类；按住可上下拖排序"
                        >
                          {editingCatId === cat.id ? (
                            <div
                              className="cat-edit-inline"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                value={editingCatName}
                                onChange={(e) => setEditingCatName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") void handleSaveRename(cat.id);
                                  if (e.key === "Escape") setEditingCatId(null);
                                }}
                                autoFocus
                              />
                              <button
                                type="button"
                                className="mini-btn"
                                onClick={() => void handleSaveRename(cat.id)}
                                title="保存"
                              >
                                <Check size={12} />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="bucket-name">{cat.name}</span>
                              <div
                                className="bucket-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className={`bucket-count ${isHidden ? "hide-when-always" : ""}`}>
                                  {countByCat[cat.id] ?? 0}
                                </span>
                                <div className={`bucket-hover-actions ${isHidden ? "show-eye-only" : ""}`}>
                                  <span className="mini-btn drag-handle" title="按住上下拖拽排序">
                                    <GripVertical size={11} />
                                  </span>
                                  <button
                                    type="button"
                                    className="mini-btn eye-btn"
                                    onClick={() => void handleToggleCatHidden(cat)}
                                    title={isHidden ? "在顶部栏显示" : "在顶部栏隐藏"}
                                  >
                                    {isHidden ? <EyeOff size={11} /> : <Eye size={11} />}
                                  </button>
                                  <button
                                    type="button"
                                    className="mini-btn"
                                    onClick={() => {
                                      setEditingCatId(cat.id);
                                      setEditingCatName(cat.name);
                                    }}
                                    title="重命名"
                                  >
                                    <Pencil size={10} />
                                  </button>
                                  <button
                                    type="button"
                                    className="mini-btn danger"
                                    onClick={() => void handleRemoveCategory(cat)}
                                    title="删除标签"
                                  >
                                    <Trash2 size={10} />
                                  </button>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}

                    <div className="bucket-divider" />

                    {/* User exclusive categories (below divider) */}
                    {groupCats.map((cat) => {
                      const canDelete = exclusiveGroupCount > 1;
                      const isHidden = Boolean(cat.hidden);
                      return (
                        <div
                          key={cat.id}
                          draggable={editingCatId !== cat.id}
                          className={[
                            "bucket-row",
                            viewCatFilter === cat.id ? "active" : "",
                            isHidden ? "is-hidden" : "",
                            hoverDropCatId === cat.id ? "drop-target" : "",
                            dragCatId === cat.id ? "cat-dragging" : "",
                            hoverReorderCatId === cat.id ? "cat-reorder-over" : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          onClick={() => setViewCatFilter(cat.id)}
                          onDragStart={(e) => {
                            if (editingCatId === cat.id) return;
                            setDragCatId(cat.id);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData(ORG_CAT_MIME, cat.id);
                          }}
                          onDragOver={(e) => {
                            if (dragItemId) {
                              e.preventDefault();
                              setHoverDropCatId(cat.id);
                            } else if (
                              dragCatId &&
                              dragCatId !== cat.id &&
                              groupCats.some((g) => g.id === dragCatId)
                            ) {
                              e.preventDefault();
                              setHoverReorderCatId(cat.id);
                            }
                          }}
                          onDragLeave={() => {
                            if (hoverDropCatId === cat.id) setHoverDropCatId(null);
                            if (hoverReorderCatId === cat.id) setHoverReorderCatId(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragItemId) {
                              void handleDropItemOnCategory(cat.id);
                            } else if (dragCatId) {
                              void handleReorderCategoryDrop(cat.id);
                            }
                          }}
                          onDragEnd={() => {
                            setDragCatId(null);
                            setHoverReorderCatId(null);
                          }}
                          title="独占分类：拖入链接将移动到此分类；按住可上下拖排序"
                        >
                          {editingCatId === cat.id ? (
                            <div
                              className="cat-edit-inline"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                value={editingCatName}
                                onChange={(e) => setEditingCatName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") void handleSaveRename(cat.id);
                                  if (e.key === "Escape") setEditingCatId(null);
                                }}
                                autoFocus
                              />
                              <button
                                type="button"
                                className="mini-btn"
                                onClick={() => void handleSaveRename(cat.id)}
                                title="保存"
                              >
                                <Check size={12} />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="bucket-name">{cat.name}</span>
                              <div
                                className="bucket-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className={`bucket-count ${isHidden ? "hide-when-always" : ""}`}>
                                  {countByCat[cat.id] ?? 0}
                                </span>
                                <div className={`bucket-hover-actions ${isHidden ? "show-eye-only" : ""}`}>
                                  <span className="mini-btn drag-handle" title="按住上下拖拽排序">
                                    <GripVertical size={11} />
                                  </span>
                                  <button
                                    type="button"
                                    className="mini-btn eye-btn"
                                    onClick={() => void handleToggleCatHidden(cat)}
                                    title={isHidden ? "在顶部栏显示" : "在顶部栏隐藏"}
                                  >
                                    {isHidden ? <EyeOff size={11} /> : <Eye size={11} />}
                                  </button>
                                  <button
                                    type="button"
                                    className="mini-btn"
                                    onClick={() => {
                                      setEditingCatId(cat.id);
                                      setEditingCatName(cat.name);
                                    }}
                                    title="重命名"
                                  >
                                    <Pencil size={10} />
                                  </button>
                                  {canDelete && (
                                    <button
                                      type="button"
                                      className="mini-btn danger"
                                      onClick={() => void handleRemoveCategory(cat)}
                                      title="删除分类"
                                    >
                                      <Trash2 size={10} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="add-cat-box">
                    <div
                      className="mode-toggle-mini"
                      title="分类：每项只属一个分类；标签：像常用一样可多归属共存"
                    >
                      <button
                        type="button"
                        className={newCatMode === "group" ? "active" : ""}
                        onClick={() => setNewCatMode("group")}
                      >
                        分类
                      </button>
                      <button
                        type="button"
                        className={newCatMode === "tag" ? "active" : ""}
                        onClick={() => setNewCatMode("tag")}
                      >
                        标签
                      </button>
                    </div>
                    <div className="add-cat-compact">
                      <input
                        type="text"
                        placeholder={newCatMode === "tag" ? "新标签名..." : "新分类名..."}
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleAddCategory();
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => void handleAddCategory()}
                        title="添加"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right: Draggable Item Chips */}
                <div className="organizer-items">
                  <div className="group-title">
                    {activeViewCat?.mode === "tag"
                      ? `${activeViewCat.name}（多归属标签，共 ${organizerItems.length} 项）`
                      : `按住拖拽到左侧分组（${organizerItems.length}）`}
                  </div>
                  <div className="org-item-list">
                    {organizerItems.length === 0 ? (
                      <div className="org-empty">
                        {activeViewCat?.mode === "tag"
                          ? "将「全部」或其他分类里的链接拖到左侧此标签即可加入"
                          : "该分组暂无项目"}
                      </div>
                    ) : (
                      organizerItems.map((item) => {
                        const inRemovableCollection =
                          viewCatFilter === "pinned" || activeViewCat?.mode === "tag";
                        return (
                          <div
                            key={item.id}
                            draggable
                            className={`org-item-row ${dragItemId === item.id ? "dragging" : ""}`}
                            onDragStart={(e) => {
                              setDragItemId(item.id);
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData(ORG_ITEM_MIME, item.id);
                            }}
                            onDragEnd={() => {
                              setDragItemId(null);
                              setHoverDropCatId(null);
                            }}
                          >
                            <div className="org-item-icon">
                              {item.kind === "folder" ? (
                                <FolderIcon />
                              ) : item.iconDataUrl ? (
                                <img src={item.iconDataUrl} alt="" draggable={false} />
                              ) : (
                                <Globe size={13} />
                              )}
                            </div>
                            <span className="org-item-name" title={item.target}>
                              {item.name}
                            </span>
                            <span className="org-item-tag">
                              {catNameById.get(item.categoryId) ?? ""}
                            </span>
                            {inRemovableCollection ? (
                              <button
                                type="button"
                                className="mini-btn danger"
                                title="移出此标签（保留原链接）"
                                onClick={() => void handleRemoveFromTagView(item)}
                              >
                                <X size={11} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={`mini-btn star ${item.pinned ? "pinned" : ""}`}
                                title={item.pinned ? "移出常用" : "加入常用"}
                                onClick={() =>
                                  void onUpdateItem(item.id, { pinned: !item.pinned })
                                }
                              >
                                <Star size={11} fill={item.pinned ? "currentColor" : "none"} />
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === "data" && (
              <>
                <div className="settings-group">
                  <div className="group-title">快捷方式导入与维护</div>
                  <div className="quick-add-grid">
                    <button type="button" className="btn-ghost btn-sm" onClick={() => void onImportDesktop()}>
                      <Download size={13} />
                      <span>扫描桌面快捷方式</span>
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => void onRefreshIcons()}>
                      <RefreshCw size={13} />
                      <span>刷新全部高清图标</span>
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => void onPickFiles()}>
                      <Plus size={13} />
                      <span>添加软件 / 文件</span>
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => void onPickFolder()}>
                      <FolderPlus size={13} />
                      <span>添加文件夹</span>
                    </button>
                  </div>
                </div>

                <div className="settings-group">
                  <div className="group-title">手动添加网址链接</div>
                  <form className="url-form" onSubmit={(e) => void handleAddUrlSubmit(e)}>
                    <div className="url-form-row">
                      <input
                        type="text"
                        placeholder="名称（如：GitHub）"
                        value={urlName}
                        onChange={(e) => setUrlName(e.target.value)}
                      />
                      <CustomSelect
                        className="url-side-control"
                        value={urlCatId}
                        options={localCats.map((c) => ({
                          value: c.id,
                          label: c.name,
                        }))}
                        onChange={setUrlCatId}
                      />
                    </div>
                    <div className="url-form-row">
                      <input
                        type="text"
                        placeholder="网址（如：https://github.com）"
                        value={urlValue}
                        onChange={(e) => setUrlValue(e.target.value)}
                      />
                      <button type="submit" className="btn-primary btn-sm url-side-control">
                        <Globe size={12} />
                        <span>添加网址</span>
                      </button>
                    </div>
                  </form>
                </div>

                <div className="settings-group danger-zone">
                  <div className="group-title">重置工作台</div>
                  {!confirmClear ? (
                    <button
                      type="button"
                      className="btn-danger-ghost btn-sm"
                      disabled={items.length === 0}
                      onClick={() => setConfirmClear(true)}
                    >
                      <Trash2 size={12} />
                      <span>清空全部快捷方式（{items.length}）</span>
                    </button>
                  ) : (
                    <div className="confirm-clear-row">
                      <span>确认清空全部 {items.length} 项？（不会删除电脑原文件）</span>
                      <div className="confirm-clear-btns">
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          onClick={() => setConfirmClear(false)}
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          className="btn-danger btn-sm"
                          onClick={() => {
                            void onClearAll().then(() => setConfirmClear(false));
                          }}
                        >
                          确认清空
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
