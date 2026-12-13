import { useEffect, useRef } from "react";
import { ExternalLink, FolderOpen, Pencil, Star, Trash2, XCircle } from "lucide-react";
import type { Category, DeckItem } from "../../../shared/types";

interface ContextMenuProps {
  x: number;
  y: number;
  item: DeckItem;
  showPinned: boolean;
  activeTagCategory?: Category;
  onClose: () => void;
  onLaunch: (item: DeckItem) => void;
  onTogglePin: (item: DeckItem) => void;
  onRemoveFromTag?: (item: DeckItem, tagId: string) => void;
  onEdit: (item: DeckItem) => void;
  onReveal: (item: DeckItem) => void;
  onDelete: (item: DeckItem) => void;
}

export function ContextMenu({
  x,
  y,
  item,
  showPinned,
  activeTagCategory,
  onClose,
  onLaunch,
  onTogglePin,
  onRemoveFromTag,
  onEdit,
  onReveal,
  onDelete,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [onClose]);

  const clampedX = Math.min(x, 600);
  const clampedY = Math.min(y, 280);
  const isWebUrl = /^[a-z]+:\/\//i.test(item.target);

  return (
    <div
      ref={menuRef}
      className="context-menu"
      style={{ left: clampedX, top: clampedY }}
      role="menu"
    >
      <button
        type="button"
        className="context-item"
        onClick={() => {
          onLaunch(item);
          onClose();
        }}
      >
        <ExternalLink size={13} />
        <span>启动</span>
      </button>
      {showPinned && (
        <button
          type="button"
          className="context-item"
          onClick={() => {
            onTogglePin(item);
            onClose();
          }}
        >
          <Star size={13} fill={item.pinned ? "currentColor" : "none"} />
          <span>{item.pinned ? "移出「常用」" : "加入「常用」"}</span>
        </button>
      )}
      {activeTagCategory && onRemoveFromTag && (
        <button
          type="button"
          className="context-item"
          onClick={() => {
            onRemoveFromTag(item, activeTagCategory.id);
            onClose();
          }}
        >
          <XCircle size={13} />
          <span>移出「{activeTagCategory.name}」标签</span>
        </button>
      )}
      <button
        type="button"
        className="context-item"
        onClick={() => {
          onEdit(item);
          onClose();
        }}
      >
        <Pencil size={13} />
        <span>编辑名称与分组</span>
      </button>
      {!isWebUrl && (
        <button
          type="button"
          className="context-item"
          onClick={() => {
            onReveal(item);
            onClose();
          }}
        >
          <FolderOpen size={13} />
          <span>打开所在位置</span>
        </button>
      )}
      <div className="context-divider" />
      <button
        type="button"
        className="context-item danger"
        onClick={() => {
          onDelete(item);
          onClose();
        }}
      >
        <Trash2 size={13} />
        <span>移除快捷方式</span>
      </button>
    </div>
  );
}
