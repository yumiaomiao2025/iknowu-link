import { useState } from "react";
import { X } from "lucide-react";
import { localizeCategoryName, t } from "../../../shared/i18n";
import type { Category, DeckItem, Locale } from "../../../shared/types";
import { CustomSelect } from "./CustomSelect";
import { ToggleSwitch } from "./ToggleSwitch";

interface EditItemModalProps {
  item: DeckItem;
  categories: Category[];
  locale: Locale;
  showPinned: boolean;
  onClose: () => void;
  onSave: (patch: {
    name: string;
    categoryId: string;
    tagIds: string[];
    pinned: boolean;
    target: string;
  }) => void;
}

export function EditItemModal({
  item,
  categories,
  locale,
  showPinned,
  onClose,
  onSave,
}: EditItemModalProps) {
  const groupCategories = categories.filter((c) => c.mode !== "tag");
  const tagCategories = categories.filter((c) => c.mode === "tag");

  const [name, setName] = useState(item.name);
  const [categoryId, setCategoryId] = useState(
    groupCategories.some((c) => c.id === item.categoryId)
      ? item.categoryId
      : (groupCategories[0]?.id ?? item.categoryId)
  );
  const [tagIds, setTagIds] = useState<string[]>(item.tagIds ?? []);
  const [pinned, setPinned] = useState(item.pinned);
  const [target, setTarget] = useState(item.target);

  const toggleTag = (id: string) => {
    setTagIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedTarget = target.trim();
    if (!trimmedName || !trimmedTarget) return;
    onSave({ name: trimmedName, categoryId, tagIds, pinned, target: trimmedTarget });
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal-card" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{t(locale, "edit.title")}</span>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={t(locale, "edit.close")}
          >
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          <label className="field">
            <span>{t(locale, "edit.displayName")}</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </label>

          <div className="field">
            <span>{t(locale, "edit.category")}</span>
            <CustomSelect
              value={categoryId}
              options={groupCategories.map((cat) => ({
                value: cat.id,
                label: localizeCategoryName(cat, locale),
              }))}
              onChange={setCategoryId}
            />
          </div>

          {tagCategories.length > 0 && (
            <div className="field">
              <span>{t(locale, "edit.tags")}</span>
              <div className="tag-pick-list">
                {tagCategories.map((tag) => {
                  const active = tagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      className={`tag-pick-chip ${active ? "active" : ""}`}
                      onClick={() => toggleTag(tag.id)}
                    >
                      {localizeCategoryName(tag, locale)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="field">
            <span>{t(locale, "edit.target")}</span>
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>

          {showPinned && (
            <ToggleSwitch
              label={t(locale, "edit.showInPinned")}
              checked={pinned}
              onChange={setPinned}
            />
          )}

          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              {t(locale, "edit.cancel")}
            </button>
            <button type="submit" className="btn-primary">
              {t(locale, "edit.save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
