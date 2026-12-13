import { useState } from "react";
import { X } from "lucide-react";
import type { Category, DeckItem } from "../../../shared/types";
import { CustomSelect } from "./CustomSelect";
import { ToggleSwitch } from "./ToggleSwitch";

interface EditItemModalProps {
  item: DeckItem;
  categories: Category[];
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
          <span>编辑快捷方式</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          <label className="field">
            <span>显示名称</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </label>

          <div className="field">
            <span>所属分类</span>
            <CustomSelect
              value={categoryId}
              options={groupCategories.map((cat) => ({ value: cat.id, label: cat.name }))}
              onChange={setCategoryId}
            />
          </div>

          {tagCategories.length > 0 && (
            <div className="field">
              <span>多归属标签（可多选）</span>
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
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="field">
            <span>目标路径 / 链接</span>
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>

          {showPinned && (
            <ToggleSwitch
              label="同时显示在「常用」分组"
              checked={pinned}
              onChange={setPinned}
            />
          )}

          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn-primary">
              保存
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
