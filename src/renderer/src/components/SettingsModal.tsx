import { useEffect, useMemo, useRef, useState } from "react";
import {
  AppWindow,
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
  ImagePlus,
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
import { localizeCategoryName, t } from "../../../shared/i18n";
import type {
  BackgroundPresetId,
  Category,
  CategoryMode,
  DeckItem,
  DeckSettings,
  DisplayInfo,
  LanguageMode,
  Locale,
  PinnedMode,
  ThemeMode,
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
  locale: Locale;
  focusSection?: "update" | null;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<DeckSettings>) => Promise<{ ok: boolean; error?: string }>;
  onSaveCategories: (categories: Category[]) => Promise<void>;
  onUpdateItem: (
    id: string,
    patch: Partial<Pick<DeckItem, "categoryId" | "tagIds" | "pinned">>
  ) => Promise<void>;
  onImportDesktop: () => Promise<void>;
  onOpenAppPicker: () => void;
  onRefreshIcons: () => Promise<void>;
  onPickFiles: () => Promise<void>;
  onPickFolder: () => Promise<void>;
  onAddUrl: (payload: { name: string; url: string; categoryId: string }) => Promise<boolean>;
  onClearAll: () => Promise<void>;
  onPickBackground: () => Promise<void>;
  onClearBackground: () => Promise<void>;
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
  locale,
  focusSection,
  onClose,
  onUpdateSettings,
  onSaveCategories,
  onUpdateItem,
  onImportDesktop,
  onOpenAppPicker,
  onRefreshIcons,
  onPickFiles,
  onPickFolder,
  onAddUrl,
  onClearAll,
  onPickBackground,
  onClearBackground,
  onRelaunch,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onOpenReleasePage,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>("general");
  const [initialLowMemory] = useState<boolean>(settings.lowMemoryMode);
  const updateGroupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusSection === "update") {
      setTab("general");
      window.requestAnimationFrame(() => {
        updateGroupRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      });
    }
  }, [focusSection]);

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
    for (const c of localCats) map.set(c.id, localizeCategoryName(c, locale));
    return map;
  }, [localCats, locale]);

  const displaySelectValue =
    settings.displayMode === "fixed" && settings.displayId !== undefined
      ? `fixed:${settings.displayId}`
      : settings.displayMode === "primary"
        ? "primary"
        : "cursor";

  const displayOptions = useMemo(() => {
    const opts = [
      { value: "cursor", label: t(locale, "settings.displayCursor") },
      { value: "primary", label: t(locale, "settings.displayPrimary") },
    ];
    displays.forEach((d, idx) => {
      const role = d.isPrimary
        ? t(locale, "settings.displayPrimaryTag")
        : t(locale, "settings.displaySecondaryTag", { index: idx });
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
        label: t(locale, "settings.displayDisconnected"),
      });
    }
    return opts;
  }, [displays, settings.displayMode, settings.displayId, locale]);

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
      setHotkeyMsg({
        type: "ok",
        text: t(locale, "settings.hotkeyApplied", {
          hotkey: acc.replace("CommandOrControl", "Ctrl"),
        }),
      });
    } else {
      setHotkey(settings.hotkey);
      setHotkeyMsg({ type: "err", text: res.error || t(locale, "settings.hotkeyFailed") });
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
          <div className="settings-brand">{t(locale, "settings.brand")}</div>
          <nav className="settings-nav">
            <button
              type="button"
              className={`settings-nav-item ${tab === "general" ? "active" : ""}`}
              onClick={() => setTab("general")}
            >
              <Sliders size={14} />
              <span>{t(locale, "settings.navGeneral")}</span>
            </button>
            <button
              type="button"
              className={`settings-nav-item ${tab === "categories" ? "active" : ""}`}
              onClick={() => setTab("categories")}
            >
              <Layers size={14} />
              <span>{t(locale, "settings.navCategories")}</span>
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
              <span>{t(locale, "settings.navData")}</span>
            </button>
          </nav>
          <div className="settings-sidebar-foot">
            {t(locale, "settings.totalItems", { count: items.length })}
          </div>
        </aside>

        {/* Right Content Pane */}
        <section className="settings-main">
          <div className="settings-main-header">
            <span>
              {tab === "general"
                ? t(locale, "settings.headGeneral")
                : tab === "categories"
                  ? t(locale, "settings.headCategories")
                  : t(locale, "settings.headData")}
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label={t(locale, "settings.close")}
            >
              <X size={14} />
            </button>
          </div>

          <div className="settings-main-body">
            {tab === "general" && (
              <>
                <div className="settings-group">
                  <div className="group-title">{t(locale, "settings.hotkeyGroup")}</div>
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
                      {recording
                        ? t(locale, "settings.hotkeyRecording")
                        : hotkey.replace("CommandOrControl", "Ctrl")}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      title={t(locale, "settings.hotkeyResetTitle")}
                      onClick={() => void applyHotkey("Alt+Q")}
                    >
                      <RotateCcw size={12} />
                      <span>{t(locale, "settings.hotkeyDefault")}</span>
                    </button>
                  </div>
                  {hotkeyMsg && (
                    <div className={`hint-msg ${hotkeyMsg.type === "err" ? "err" : ""}`}>
                      {hotkeyMsg.text}
                    </div>
                  )}
                </div>

                <div className="settings-group">
                  <div className="group-title">{t(locale, "settings.appearanceGroup")}</div>
                  <div className="setting-row">
                    <span>{t(locale, "settings.language")}</span>
                    <div className="segmented">
                      {(
                        [
                          { id: "system", label: t(locale, "settings.langSystem") },
                          { id: "zh-CN", label: t(locale, "settings.langZh") },
                          { id: "en", label: t(locale, "settings.langEn") },
                        ] as Array<{ id: LanguageMode; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`seg-btn ${(settings.language ?? "system") === opt.id ? "active" : ""}`}
                          onClick={() => void onUpdateSettings({ language: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setting-row">
                    <span>{t(locale, "settings.theme")}</span>
                    <div className="segmented">
                      {(
                        [
                          { id: "system", label: t(locale, "settings.themeSystem") },
                          { id: "dark", label: t(locale, "settings.themeDark") },
                          { id: "light", label: t(locale, "settings.themeLight") },
                        ] as Array<{ id: ThemeMode; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`seg-btn ${(settings.theme ?? "dark") === opt.id ? "active" : ""}`}
                          onClick={() => void onUpdateSettings({ theme: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setting-block">
                    <div className="setting-row">
                      <span>{t(locale, "settings.background")}</span>
                      <div className="bg-picker-actions">
                        <button
                          type="button"
                          className="btn-ghost btn-xs"
                          onClick={() => void onPickBackground()}
                        >
                          <ImagePlus size={12} />
                          <span>
                            {t(
                              locale,
                              settings.backgroundImage ? "settings.bgChange" : "settings.bgPick"
                            )}
                          </span>
                        </button>
                        {settings.backgroundImage && (
                          <button
                            type="button"
                            className="icon-btn danger"
                            title={t(locale, "settings.bgClear")}
                            aria-label={t(locale, "settings.bgClear")}
                            onClick={() => void onClearBackground()}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="bg-swatch-row">
                      {(
                        [
                          { id: "none", label: t(locale, "settings.bgNone") },
                          { id: "aurora", label: t(locale, "settings.bgAurora") },
                          { id: "mist", label: t(locale, "settings.bgMist") },
                          { id: "sunset", label: t(locale, "settings.bgSunset") },
                          { id: "forest", label: t(locale, "settings.bgForest") },
                          { id: "lavender", label: t(locale, "settings.bgLavender") },
                        ] as Array<{ id: BackgroundPresetId; label: string }>
                      ).map((preset) => {
                        const isActive =
                          !settings.backgroundImage &&
                          (settings.backgroundPreset ?? "none") === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            className={`bg-swatch swatch-${preset.id} ${isActive ? "active" : ""}`}
                            onClick={() =>
                              void onUpdateSettings({
                                backgroundPreset: preset.id,
                                backgroundImage: undefined,
                              })
                            }
                            title={preset.label}
                          >
                            <span className="bg-swatch-preview" aria-hidden="true" />
                            <span className="bg-swatch-label">{preset.label}</span>
                          </button>
                        );
                      })}
                      {settings.backgroundImage && (
                        <button
                          type="button"
                          className="bg-swatch swatch-custom active"
                          onClick={() => void onPickBackground()}
                          title={t(locale, "settings.bgChange")}
                        >
                          <span
                            className="bg-swatch-preview"
                            style={{ backgroundImage: `url("${settings.backgroundImage}")` }}
                            aria-hidden="true"
                          />
                          <span className="bg-swatch-label">{t(locale, "settings.bgPick")}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {settings.backgroundImage && (
                    <>
                      <div className="setting-row">
                        <span>
                          {t(locale, "settings.bgMask", {
                            percent: Math.round((settings.backgroundMask ?? 0.52) * 100),
                          })}
                        </span>
                        <input
                          type="range"
                          className="opacity-slider"
                          min={0.15}
                          max={0.85}
                          step={0.05}
                          value={settings.backgroundMask ?? 0.52}
                          style={{
                            background: `linear-gradient(to right, var(--slider-fill) 0%, var(--slider-fill) ${Math.round((((settings.backgroundMask ?? 0.52) - 0.15) / 0.7) * 100)}%, var(--slider-track) ${Math.round((((settings.backgroundMask ?? 0.52) - 0.15) / 0.7) * 100)}%, var(--slider-track) 100%)`,
                          }}
                          onChange={(e) =>
                            void onUpdateSettings({ backgroundMask: Number(e.target.value) })
                          }
                        />
                      </div>
                      <div className="setting-row">
                        <span>
                          {t(locale, "settings.bgBlur", {
                            px: settings.backgroundBlur ?? 4,
                          })}
                        </span>
                        <input
                          type="range"
                          className="opacity-slider"
                          min={0}
                          max={16}
                          step={1}
                          value={settings.backgroundBlur ?? 4}
                          style={{
                            background: `linear-gradient(to right, var(--slider-fill) 0%, var(--slider-fill) ${Math.round(((settings.backgroundBlur ?? 4) / 16) * 100)}%, var(--slider-track) ${Math.round(((settings.backgroundBlur ?? 4) / 16) * 100)}%, var(--slider-track) 100%)`,
                          }}
                          onChange={(e) =>
                            void onUpdateSettings({ backgroundBlur: Number(e.target.value) })
                          }
                        />
                      </div>
                    </>
                  )}
                  <div className="setting-row">
                    <span>{t(locale, "settings.columns")}</span>
                    <div className="segmented">
                      {([5, 6] as const).map((cols) => (
                        <button
                          key={cols}
                          type="button"
                          className={`seg-btn ${settings.columns === cols ? "active" : ""}`}
                          onClick={() => void onUpdateSettings({ columns: cols })}
                        >
                          {t(locale, "settings.columnsOption", { count: cols })}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setting-row">
                    <span>
                      {t(locale, "settings.opacity", {
                        percent: Math.round(settings.opacity * 100),
                      })}
                    </span>
                    <input
                      type="range"
                      className="opacity-slider"
                      min={0.78}
                      max={1}
                      step={0.02}
                      value={settings.opacity}
                      style={{
                        background: `linear-gradient(to right, var(--slider-fill) 0%, var(--slider-fill) ${Math.round(((settings.opacity - 0.78) / 0.22) * 100)}%, var(--slider-track) ${Math.round(((settings.opacity - 0.78) / 0.22) * 100)}%, var(--slider-track) 100%)`,
                      }}
                      onChange={(e) =>
                        void onUpdateSettings({ opacity: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>

                <div className="settings-group">
                  <div className="group-title">{t(locale, "settings.windowGroup")}</div>
                  <div className="setting-row">
                    <span>{t(locale, "settings.displayTarget")}</span>
                    <CustomSelect
                      className="display-select"
                      value={displaySelectValue}
                      options={displayOptions}
                      onChange={handleDisplaySelectChange}
                    />
                  </div>
                  <div className="setting-row">
                    <span>{t(locale, "settings.pinnedMode")}</span>
                    <div className="segmented">
                      {(
                        [
                          { id: "manual", label: t(locale, "settings.pinnedManual") },
                          { id: "auto", label: t(locale, "settings.pinnedAuto") },
                          { id: "hybrid", label: t(locale, "settings.pinnedHybrid") },
                        ] as Array<{ id: PinnedMode; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`seg-btn ${(settings.pinnedMode ?? "manual") === opt.id ? "active" : ""}`}
                          onClick={() => void onUpdateSettings({ pinnedMode: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setting-subhint">
                    {t(
                      locale,
                      settings.pinnedMode === "auto"
                        ? "settings.pinnedHintAuto"
                        : settings.pinnedMode === "hybrid"
                          ? "settings.pinnedHintHybrid"
                          : "settings.pinnedHintManual"
                    )}
                  </div>
                  <ToggleSwitch
                    label={t(locale, "settings.hideOnLaunch")}
                    checked={settings.hideOnLaunch}
                    onChange={(next) => void onUpdateSettings({ hideOnLaunch: next })}
                  />
                  <ToggleSwitch
                    label={t(locale, "settings.hideOnBlur")}
                    checked={settings.hideOnBlur}
                    onChange={(next) => void onUpdateSettings({ hideOnBlur: next })}
                  />
                  <ToggleSwitch
                    label={t(locale, "settings.autoStart")}
                    checked={settings.autoStart}
                    onChange={(next) => void onUpdateSettings({ autoStart: next })}
                  />
                  <ToggleSwitch
                    label={t(locale, "settings.lowMemory")}
                    checked={settings.lowMemoryMode}
                    onChange={(next) => void onUpdateSettings({ lowMemoryMode: next })}
                  />
                  {settings.lowMemoryMode !== initialLowMemory && (
                    <div className="restart-banner">
                      <span>{t(locale, "settings.restartHint")}</span>
                      <button
                        type="button"
                        className="btn-primary btn-sm"
                        onClick={() => void onRelaunch()}
                      >
                        {t(locale, "settings.restartNow")}
                      </button>
                    </div>
                  )}
                </div>

                <div ref={updateGroupRef} className="settings-group">
                  <div className="group-title">{t(locale, "settings.updateGroup")}</div>
                  <div className="setting-row">
                    <span>
                      {t(locale, "settings.currentVersion", {
                        version: updateState?.currentVersion ?? "0.4.0",
                      })}
                      {updateState?.isPortable ? t(locale, "settings.portableTag") : ""}
                    </span>
                    <div className="update-actions">
                      {updateState?.phase === "downloaded" ? (
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          onClick={() => void onInstallUpdate()}
                        >
                          <ArrowUpCircle size={12} />
                          <span>
                            {t(locale, "settings.installUpdate", {
                              version: updateState.latestVersion ?? "",
                            })}
                          </span>
                        </button>
                      ) : updateState?.phase === "available" ? (
                        updateState.isPortable || updateState.isDev ? (
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            onClick={() => void onOpenReleasePage()}
                          >
                            <ExternalLink size={12} />
                            <span>
                              {t(locale, "settings.openDownload", {
                                version: updateState.latestVersion ?? "",
                              })}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            onClick={() => void onDownloadUpdate()}
                          >
                            <Download size={12} />
                            <span>
                              {t(locale, "settings.downloadNow", {
                                version: updateState.latestVersion ?? "",
                              })}
                            </span>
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
                              ? t(locale, "settings.checkingUpdate")
                              : updateState?.phase === "downloading"
                                ? t(locale, "settings.downloadingUpdate", {
                                    progress: updateState.progress ?? 0,
                                  })
                                : t(locale, "settings.checkUpdate")}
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
                    <div className="hint-msg">{t(locale, "settings.upToDate")}</div>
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
                  <div className="group-title">{t(locale, "settings.catBucketTitle")}</div>
                  <div className="bucket-list">
                    {/* Built-in: All (cannot delete) */}
                    <button
                      type="button"
                      className={`bucket-row ${viewCatFilter === "all" ? "active" : ""}`}
                      onClick={() => setViewCatFilter("all")}
                    >
                      <span className="bucket-name">{t(locale, "tab.all")}</span>
                      <span className="bucket-count">{countByCat.all}</span>
                    </button>

                    {/* Built-in: Pinned (eye toggle, cannot delete) */}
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
                      <span className="bucket-name">{t(locale, "settings.catPinnedName")}</span>
                      <div className="bucket-right" onClick={(e) => e.stopPropagation()}>
                        <span className={`bucket-count ${!settings.showPinned ? "hide-when-always" : ""}`}>
                          {countByCat.pinned}
                        </span>
                        <div className={`bucket-hover-actions ${!settings.showPinned ? "always-show" : ""}`}>
                          <button
                            type="button"
                            className="mini-btn"
                            title={t(
                              locale,
                              settings.showPinned
                                ? "settings.catHidePinned"
                                : "settings.catShowPinned"
                            )}
                            onClick={() =>
                              void onUpdateSettings({ showPinned: !settings.showPinned })
                            }
                          >
                            {settings.showPinned ? <Eye size={11} /> : <EyeOff size={11} />}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* User multi-belong tags (right after Pinned, above divider) */}
                    {tagCats.map((cat) => {
                      const isHidden = Boolean(cat.hidden);
                      const displayName = localizeCategoryName(cat, locale);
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
                              tagCats.some((tCat) => tCat.id === dragCatId)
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
                          title={t(locale, "settings.catTagTooltip")}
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
                                title={t(locale, "settings.catSave")}
                              >
                                <Check size={12} />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="bucket-name">{displayName}</span>
                              <div
                                className="bucket-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className={`bucket-count ${isHidden ? "hide-when-always" : ""}`}>
                                  {countByCat[cat.id] ?? 0}
                                </span>
                                <div className={`bucket-hover-actions ${isHidden ? "show-eye-only" : ""}`}>
                                  <span
                                    className="mini-btn drag-handle"
                                    title={t(locale, "settings.catDragSort")}
                                  >
                                    <GripVertical size={11} />
                                  </span>
                                  <button
                                    type="button"
                                    className="mini-btn eye-btn"
                                    onClick={() => void handleToggleCatHidden(cat)}
                                    title={t(
                                      locale,
                                      isHidden ? "settings.catShowTab" : "settings.catHideTab"
                                    )}
                                  >
                                    {isHidden ? <EyeOff size={11} /> : <Eye size={11} />}
                                  </button>
                                  <button
                                    type="button"
                                    className="mini-btn"
                                    onClick={() => {
                                      setEditingCatId(cat.id);
                                      setEditingCatName(displayName);
                                    }}
                                    title={t(locale, "settings.catRename")}
                                  >
                                    <Pencil size={10} />
                                  </button>
                                  <button
                                    type="button"
                                    className="mini-btn danger"
                                    onClick={() => void handleRemoveCategory(cat)}
                                    title={t(locale, "settings.catDeleteTag")}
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
                      const displayName = localizeCategoryName(cat, locale);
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
                          title={t(locale, "settings.catGroupTooltip")}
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
                                title={t(locale, "settings.catSave")}
                              >
                                <Check size={12} />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="bucket-name">{displayName}</span>
                              <div
                                className="bucket-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className={`bucket-count ${isHidden ? "hide-when-always" : ""}`}>
                                  {countByCat[cat.id] ?? 0}
                                </span>
                                <div className={`bucket-hover-actions ${isHidden ? "show-eye-only" : ""}`}>
                                  <span
                                    className="mini-btn drag-handle"
                                    title={t(locale, "settings.catDragSort")}
                                  >
                                    <GripVertical size={11} />
                                  </span>
                                  <button
                                    type="button"
                                    className="mini-btn eye-btn"
                                    onClick={() => void handleToggleCatHidden(cat)}
                                    title={t(
                                      locale,
                                      isHidden ? "settings.catShowTab" : "settings.catHideTab"
                                    )}
                                  >
                                    {isHidden ? <EyeOff size={11} /> : <Eye size={11} />}
                                  </button>
                                  <button
                                    type="button"
                                    className="mini-btn"
                                    onClick={() => {
                                      setEditingCatId(cat.id);
                                      setEditingCatName(displayName);
                                    }}
                                    title={t(locale, "settings.catRename")}
                                  >
                                    <Pencil size={10} />
                                  </button>
                                  {canDelete && (
                                    <button
                                      type="button"
                                      className="mini-btn danger"
                                      onClick={() => void handleRemoveCategory(cat)}
                                      title={t(locale, "settings.catDeleteGroup")}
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
                      title={t(locale, "settings.catModeTooltip")}
                    >
                      <button
                        type="button"
                        className={newCatMode === "group" ? "active" : ""}
                        onClick={() => setNewCatMode("group")}
                      >
                        {t(locale, "settings.catModeGroup")}
                      </button>
                      <button
                        type="button"
                        className={newCatMode === "tag" ? "active" : ""}
                        onClick={() => setNewCatMode("tag")}
                      >
                        {t(locale, "settings.catModeTag")}
                      </button>
                    </div>
                    <div className="add-cat-compact">
                      <input
                        type="text"
                        placeholder={t(
                          locale,
                          newCatMode === "tag"
                            ? "settings.catNewTagPlaceholder"
                            : "settings.catNewGroupPlaceholder"
                        )}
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
                        title={t(locale, "settings.catAddTitle")}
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
                      ? t(locale, "settings.catRightTagTitle", {
                          name: localizeCategoryName(activeViewCat, locale),
                          count: organizerItems.length,
                        })
                      : t(locale, "settings.catRightGroupTitle", {
                          count: organizerItems.length,
                        })}
                  </div>
                  <div className="org-item-list">
                    {organizerItems.length === 0 ? (
                      <div className="org-empty">
                        {t(
                          locale,
                          activeViewCat?.mode === "tag"
                            ? "settings.catEmptyTag"
                            : "settings.catEmptyGroup"
                        )}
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
                                title={t(locale, "settings.catRemoveFromTagTitle")}
                                onClick={() => void handleRemoveFromTagView(item)}
                              >
                                <X size={11} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={`mini-btn star ${item.pinned ? "pinned" : ""}`}
                                title={t(
                                  locale,
                                  item.pinned
                                    ? "settings.catUnpinTitle"
                                    : "settings.catPinTitle"
                                )}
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
                  <div className="group-title">{t(locale, "settings.dataImportGroup")}</div>
                  <div className="quick-add-grid">
                    <button type="button" className="btn-primary btn-sm quick-add-span" onClick={onOpenAppPicker}>
                      <AppWindow size={13} />
                      <span>{t(locale, "settings.dataBrowseApps")}</span>
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => void onImportDesktop()}>
                      <Download size={13} />
                      <span>{t(locale, "settings.dataScanDesktop")}</span>
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => void onRefreshIcons()}>
                      <RefreshCw size={13} />
                      <span>{t(locale, "settings.dataRefreshIcons")}</span>
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => void onPickFiles()}>
                      <Plus size={13} />
                      <span>{t(locale, "settings.dataAddFiles")}</span>
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => void onPickFolder()}>
                      <FolderPlus size={13} />
                      <span>{t(locale, "settings.dataAddFolder")}</span>
                    </button>
                  </div>
                </div>

                <div className="settings-group">
                  <div className="group-title">{t(locale, "settings.dataUrlGroup")}</div>
                  <form className="url-form" onSubmit={(e) => void handleAddUrlSubmit(e)}>
                    <div className="url-form-row">
                      <input
                        type="text"
                        placeholder={t(locale, "settings.dataUrlNamePlaceholder")}
                        value={urlName}
                        onChange={(e) => setUrlName(e.target.value)}
                      />
                      <CustomSelect
                        className="url-side-control"
                        value={urlCatId}
                        options={localCats.map((c) => ({
                          value: c.id,
                          label: localizeCategoryName(c, locale),
                        }))}
                        onChange={setUrlCatId}
                      />
                    </div>
                    <div className="url-form-row">
                      <input
                        type="text"
                        placeholder={t(locale, "settings.dataUrlPlaceholder")}
                        value={urlValue}
                        onChange={(e) => setUrlValue(e.target.value)}
                      />
                      <button type="submit" className="btn-primary btn-sm url-side-control">
                        <Globe size={12} />
                        <span>{t(locale, "settings.dataAddUrl")}</span>
                      </button>
                    </div>
                  </form>
                </div>

                <div className="settings-group danger-zone">
                  <div className="group-title">{t(locale, "settings.dataResetGroup")}</div>
                  {!confirmClear ? (
                    <button
                      type="button"
                      className="btn-danger-ghost btn-sm"
                      disabled={items.length === 0}
                      onClick={() => setConfirmClear(true)}
                    >
                      <Trash2 size={12} />
                      <span>{t(locale, "settings.dataClearAll", { count: items.length })}</span>
                    </button>
                  ) : (
                    <div className="confirm-clear-row">
                      <span>
                        {t(locale, "settings.dataConfirmClear", { count: items.length })}
                      </span>
                      <div className="confirm-clear-btns">
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          onClick={() => setConfirmClear(false)}
                        >
                          {t(locale, "edit.cancel")}
                        </button>
                        <button
                          type="button"
                          className="btn-danger btn-sm"
                          onClick={() => {
                            void onClearAll().then(() => setConfirmClear(false));
                          }}
                        >
                          {t(locale, "settings.dataConfirmBtn")}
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
