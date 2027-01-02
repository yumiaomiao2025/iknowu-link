import PinyinMatch from "pinyin-match";
import type { ItemKind } from "../../shared/types";

export interface SearchableEntry {
  name: string;
  target: string;
  kind: ItemKind;
}

const CJK_RE = /[\u3400-\u9fff]/;
const HTTP_URL_RE = /^https?:\/\//i;
const GENERIC_EXE_STEMS = new Set(["launcher", "client", "app", "main", "start", "run", "game"]);

function extractTargetSearchText(item: SearchableEntry): { text: string; isWebUrl: boolean } {
  const raw = item.target.trim();
  if (!raw) return { text: "", isWebUrl: false };

  if (HTTP_URL_RE.test(raw)) {
    // Web URLs: strip protocol and www. so users can search by domain (e.g. "github")
    const cleaned = raw.replace(HTTP_URL_RE, "").replace(/^www\./i, "");
    return { text: cleaned, isWebUrl: true };
  }

  // Custom protocol URIs (e.g. steam://rungameid/730) have no human-meaningful target text
  if (item.kind === "url" || /^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    return { text: "", isWebUrl: false };
  }

  // Local apps, files, folders: only inspect the final file/folder name without extension
  const cleaned = raw.replace(/[\\/]+$/, "");
  const base = cleaned.split(/[\\/]/).pop() ?? "";
  const stem = base.replace(/\.(exe|lnk|bat|cmd|msi|com)$/i, "");
  if (GENERIC_EXE_STEMS.has(stem.toLowerCase())) {
    return { text: "", isWebUrl: false };
  }
  return { text: stem, isWebUrl: false };
}

function getAsciiInitials(name: string): string {
  // Split on separators and camelCase boundaries (e.g. "VS Code" -> "vc", "KeePassXC" -> "kpx", "ASUS DriverHub" -> "adh")
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s\-_.·/\\]+/)
    .filter(Boolean);
  if (words.length < 2) return "";
  return words.map((w) => w[0]?.toLowerCase() ?? "").join("");
}

function isWordBoundaryMatch(text: string, token: string): boolean {
  const idx = text.indexOf(token);
  if (idx <= 0) return false;
  const prev = text[idx - 1];
  return /[\s\-_.·/\\(（【《]/.test(prev);
}

function scoreToken(item: SearchableEntry, token: string): number {
  const nameLower = item.name.toLowerCase();

  if (nameLower === token) return 100;
  if (nameLower.startsWith(token)) return 90;
  if (isWordBoundaryMatch(nameLower, token)) return 80;

  if (CJK_RE.test(item.name)) {
    const py = PinyinMatch.match(item.name, token);
    if (py !== false) {
      return py[0] === 0 ? 78 : 60;
    }
  }

  const compactName = nameLower.replace(/\s+/g, "");
  if (compactName.startsWith(token)) return 76;

  const initials = getAsciiInitials(item.name);
  if (initials && initials.startsWith(token)) return 72;

  if (nameLower.includes(token)) return 65;

  const { text: targetText, isWebUrl } = extractTargetSearchText(item);
  if (targetText) {
    const targetLower = targetText.toLowerCase();
    if (isWebUrl) {
      if (targetLower.startsWith(token)) return 45;
      if (targetLower.includes(token)) return 30;
    } else if (token.length >= 3 && targetLower.startsWith(token)) {
      // Only match local exe/folder stem by prefix (min 3 chars) to avoid noisy middle-substring hits
      return 40;
    }
  }

  return 0;
}

export function scoreItemSearch(item: SearchableEntry, rawQuery: string): number {
  const tokens = rawQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 1;

  let total = 0;
  for (const token of tokens) {
    const s = scoreToken(item, token);
    if (s === 0) return 0;
    total += s;
  }
  return total / tokens.length;
}

export function filterAndRankItems<T extends SearchableEntry>(items: T[], rawQuery: string): T[] {
  const q = rawQuery.trim();
  if (!q) return items;

  const scored: Array<{ item: T; score: number; index: number }> = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const score = scoreItemSearch(item, q);
    if (score > 0) {
      scored.push({ item, score, index: i });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((entry) => entry.item);
}
