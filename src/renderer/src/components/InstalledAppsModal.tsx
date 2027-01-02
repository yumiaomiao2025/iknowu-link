import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Plus, RefreshCw, Search, X } from "lucide-react";
import { t } from "../../../shared/i18n";
import type {
  DeckItem,
  InstalledAppEntry,
  InstalledAppSource,
  Locale,
} from "../../../shared/types";
import { filterAndRankItems } from "../search";

type SourceFilter = "all" | InstalledAppSource;

interface InstalledAppsModalProps {
  existingItems: DeckItem[];
  targetLabel: string;
  initialQuery?: string;
  locale: Locale;
  onClose: () => void;
  onAddApp: (entry: InstalledAppEntry) => Promise<void>;
}

function normalizeKey(target: string): string {
  return target.trim().replace(/[\\/]+$/, "").toLowerCase();
}

function formatSubtext(entry: InstalledAppEntry): string {
  if (/^shell:/i.test(entry.target)) {
    const appId = entry.target.replace(/^shell:AppsFolder\\/i, "");
    return appId.length > 48 ? `${appId.slice(0, 48)}...` : appId;
  }
  const parts = entry.target.split(/[\\/]/);
  if (parts.length <= 2) return entry.target;
  return `${parts[0]}\\...\\${parts[parts.length - 2]}\\${parts[parts.length - 1]}`;
}

export function InstalledAppsModal({
  existingItems,
  targetLabel,
  initialQuery = "",
  locale,
  onClose,
  onAddApp,
}: InstalledAppsModalProps) {
  const [apps, setApps] = useState<InstalledAppEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [query, setQuery] = useState<string>(initialQuery);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [addingId, setAddingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadApps = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    try {
      const list = await window.deck.listInstalledApps(forceRefresh);
      setApps(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadApps(false);
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [loadApps]);

  const existingTargetKeys = useMemo(
    () => new Set(existingItems.map((item) => normalizeKey(item.target))),
    [existingItems]
  );

  const filtered = useMemo(() => {
    const scoped =
      sourceFilter === "all" ? apps : apps.filter((a) => a.source === sourceFilter);
    return filterAndRankItems(scoped, query);
  }, [apps, sourceFilter, query]);

  const sourceLabel = (source: InstalledAppSource): string => {
    if (source === "start-menu") return t(locale, "apps.sourceStartMenu");
    if (source === "uwp") return t(locale, "apps.sourceUwp");
    return t(locale, "apps.sourceDesktop");
  };

  const handleAdd = async (entry: InstalledAppEntry) => {
    if (addingId) return;
    setAddingId(entry.id);
    try {
      await onAddApp(entry);
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal-card modal-apps" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="apps-header-title">
            <span>{t(locale, "apps.title")}</span>
            <span className="apps-target-pill">
              {t(locale, "apps.targetHint", { target: targetLabel })}
            </span>
          </div>
          <div className="apps-header-actions">
            <button
              type="button"
              className="icon-btn"
              title={t(locale, "apps.refreshTitle")}
              disabled={loading}
              onClick={() => void loadApps(true)}
            >
              <RefreshCw size={13} className={loading ? "spin" : ""} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label={t(locale, "settings.close")}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="apps-toolbar">
          <div className="apps-search-box">
            <Search size={14} className="search-icon" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(locale, "apps.searchPlaceholder")}
            />
            {query && (
              <button
                type="button"
                className="mini-btn"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div className="apps-filter-row">
            <div className="segmented">
              {(
                [
                  { id: "all", label: t(locale, "apps.filterAll") },
                  { id: "start-menu", label: t(locale, "apps.filterStartMenu") },
                  { id: "uwp", label: t(locale, "apps.filterUwp") },
                  { id: "desktop", label: t(locale, "apps.filterDesktop") },
                ] as Array<{ id: SourceFilter; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`seg-btn ${sourceFilter === opt.id ? "active" : ""}`}
                  onClick={() => setSourceFilter(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="apps-count-label">
              {t(locale, "apps.count", { count: filtered.length })}
            </span>
          </div>
        </div>

        <div className="apps-list">
          {loading ? (
            <div className="apps-empty">{t(locale, "apps.loading")}</div>
          ) : filtered.length === 0 ? (
            <div className="apps-empty">{t(locale, "apps.empty")}</div>
          ) : (
            filtered.map((entry) => {
              const isAdded = existingTargetKeys.has(normalizeKey(entry.target));
              const isBusy = addingId === entry.id;
              return (
                <div key={entry.id} className="app-pick-row">
                  <div className="app-pick-info">
                    <div className="app-pick-top">
                      <span className="app-pick-name">{entry.name}</span>
                      <span className={`app-source-tag source-${entry.source}`}>
                        {sourceLabel(entry.source)}
                      </span>
                    </div>
                    <div className="app-pick-sub" title={entry.target}>
                      {formatSubtext(entry)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`btn-sm ${isAdded ? "btn-added" : "btn-primary"}`}
                    disabled={isAdded || isBusy || addingId !== null}
                    onClick={() => void handleAdd(entry)}
                  >
                    {isAdded ? (
                      <>
                        <Check size={12} />
                        <span>{t(locale, "apps.added")}</span>
                      </>
                    ) : (
                      <>
                        <Plus size={12} />
                        <span>{isBusy ? t(locale, "apps.adding") : t(locale, "apps.add")}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
