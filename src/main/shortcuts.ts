import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { app, nativeImage, shell } from "electron";
import type { DeckItem, ItemKind } from "../shared/types";
import { extractWinIconsBatch, type IconExtractRequest } from "./winIcons";

interface ParsedEntry {
  name: string;
  target: string;
  args?: string;
  cwd?: string;
  kind: ItemKind;
  iconSource?: string;
  iconIndex?: number;
}

const SKIP_NAME_PATTERNS = [/uninstall/i, /iknowu\s*(deck|link)/i];

// Generic, platform-level heuristics (no machine-specific personal names)
const GAME_PATTERNS = [
  /^(steam|com\.epicgames\.launcher|uplay|origin|battlenet):\/\//i,
  /\\(steam|steamapps|epic\s*games|ubisoft|ea\s*games|riot\s*games|wegame|xboxgames)\\/i,
  /\b(steam|epic\s*games|ubisoft\s*connect|wegame|battle\.net|riot\s*client)\b/i,
];

const DEV_PATTERNS = [
  /\b(visual\s*studio|vs\s*code|vscode|cursor|windsurf|zed|antigravity|intellij|webstorm|pycharm|datagrip|goland|clion|rider|android\s*studio|xcode|sublime|neovim)\b/i,
  /\b(docker|git|gitbutler|github\s*desktop|sourcetree|postman|apifox|insomnia|dbeaver|navicat|warp|wezterm|alacritty|xshell|xftp|termius|putty|fiddler|charles|wireshark)\b/i,
  /\\(jetbrains|microsoft\s*vs\s*code|docker)\\/i,
];

function cleanDisplayName(rawName: string, target: string): string {
  let name = rawName
    .replace(/\.(lnk|url|exe)$/i, "")
    .replace(/\s*-\s*(快捷方式|Shortcut)$/i, "")
    .replace(/\.exe$/i, "")
    .trim();

  if (/^visual\s*studio\s*code$/i.test(name)) {
    name = "VS Code";
  }
  return name || path.basename(target);
}

function parseUrlFile(filePath: string): { url?: string; iconFile?: string } {
  try {
    const content = fs.readFileSync(filePath, "utf-8");
    const urlMatch = content.match(/^URL=(.+)$/im);
    const iconMatch = content.match(/^IconFile=(.+)$/im);
    return {
      url: urlMatch?.[1]?.trim(),
      iconFile: iconMatch?.[1]?.trim(),
    };
  } catch {
    return {};
  }
}

export function classifyCategory(name: string, target: string, fallbackCategoryId = "tools"): string {
  const combined = `${name} ${target}`;
  if (GAME_PATTERNS.some((re) => re.test(combined))) return "games";
  if (DEV_PATTERNS.some((re) => re.test(combined))) return "dev";
  return fallbackCategoryId;
}

export function normalizeTargetKey(target: string): string {
  return target.trim().replace(/[\\/]+$/, "").toLowerCase();
}

function buildIconCandidates(
  entry: ParsedEntry,
  originalPath?: string
): Array<{ path: string; index?: number }> {
  const candidates: Array<{ path: string; index?: number }> = [];
  const push = (p?: string, index = 0) => {
    if (!p || /^[a-z]+:\/\//i.test(p)) return;
    const norm = p.trim();
    if (!norm) return;
    if (!candidates.some((c) => c.path.toLowerCase() === norm.toLowerCase() && (c.index ?? 0) === index)) {
      candidates.push({ path: norm, index });
    }
  };

  const isMsiCacheIcon = Boolean(
    entry.iconSource && /\\Microsoft\\Installer\\/i.test(entry.iconSource)
  );

  // For MSI shortcuts (e.g. CC Switch), prefer the actual .exe target over MSI ProductIcon
  if (isMsiCacheIcon && /\.exe$/i.test(entry.target)) {
    push(entry.target, 0);
    push(entry.iconSource, entry.iconIndex ?? 0);
  } else {
    push(entry.iconSource, entry.iconIndex ?? 0);
    push(entry.target, 0);
  }
  push(originalPath, 0);
  return candidates;
}

async function fallbackFileIcon(
  candidates: Array<{ path: string; index?: number }>
): Promise<string | undefined> {
  for (const c of candidates) {
    if (!fs.existsSync(c.path)) continue;
    const ext = path.extname(c.path).toLowerCase();
    if ([".ico", ".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
      try {
        const img = nativeImage.createFromPath(c.path);
        if (!img.isEmpty()) {
          return img.resize({ width: 64, height: 64, quality: "best" }).toDataURL();
        }
      } catch {
        // continue
      }
    }
    try {
      const img = await app.getFileIcon(c.path, { size: "large" });
      if (!img.isEmpty()) return img.toDataURL();
    } catch {
      // continue
    }
  }
  return undefined;
}

function resolvePathEntry(inputPath: string): ParsedEntry | null {
  if (!fs.existsSync(inputPath)) return null;
  const stat = fs.statSync(inputPath);
  const baseName = path.basename(inputPath);

  if (stat.isDirectory()) {
    return {
      name: cleanDisplayName(baseName, inputPath),
      target: inputPath,
      kind: "folder",
    };
  }

  const ext = path.extname(inputPath).toLowerCase();
  if (ext === ".lnk") {
    try {
      const link = shell.readShortcutLink(inputPath);
      const target = link.target || inputPath;
      let kind: ItemKind = "app";
      if (fs.existsSync(target)) {
        const tStat = fs.statSync(target);
        if (tStat.isDirectory()) {
          kind = "folder";
        } else if (!/\.(exe|bat|cmd|com|msc)$/i.test(target)) {
          kind = "file";
        }
      }
      return {
        name: cleanDisplayName(baseName, target),
        target,
        args: link.args || undefined,
        cwd: link.cwd || undefined,
        kind,
        iconSource: link.icon || target,
        iconIndex: typeof link.iconIndex === "number" ? link.iconIndex : 0,
      };
    } catch {
      return {
        name: cleanDisplayName(baseName, inputPath),
        target: inputPath,
        kind: "app",
        iconSource: inputPath,
      };
    }
  }

  if (ext === ".url") {
    const parsed = parseUrlFile(inputPath);
    if (!parsed.url) return null;
    return {
      name: cleanDisplayName(baseName, parsed.url),
      target: parsed.url,
      kind: "url",
      iconSource: parsed.iconFile,
    };
  }

  const isApp = /\.(exe|bat|cmd|msi|com)$/i.test(ext);
  return {
    name: cleanDisplayName(baseName, inputPath),
    target: inputPath,
    kind: isApp ? "app" : "file",
    iconSource: inputPath,
  };
}

export async function createItemsFromPaths(
  inputPaths: string[],
  categoryId?: string,
  autoClassify = false
): Promise<DeckItem[]> {
  const staged: Array<{
    item: DeckItem;
    candidates: Array<{ path: string; index?: number }>;
  }> = [];

  for (const inputPath of inputPaths) {
    const entry = resolvePathEntry(inputPath);
    if (!entry) continue;
    const resolvedCategory = autoClassify
      ? classifyCategory(entry.name, entry.target, categoryId || "tools")
      : categoryId || classifyCategory(entry.name, entry.target, "tools");

    const item: DeckItem = {
      id: crypto.randomUUID(),
      name: entry.name,
      target: entry.target,
      args: entry.args,
      cwd: entry.cwd,
      kind: entry.kind,
      categoryId: resolvedCategory,
      pinned: false,
      launchCount: 0,
      createdAt: Date.now(),
    };
    const candidates = entry.kind === "folder" ? [] : buildIconCandidates(entry, inputPath);
    staged.push({ item, candidates });
  }

  const iconReqs: IconExtractRequest[] = staged
    .filter((s) => s.candidates.length > 0)
    .map((s) => ({ id: s.item.id, candidates: s.candidates }));

  const extracted = await extractWinIconsBatch(iconReqs);

  for (const s of staged) {
    if (s.item.kind === "folder") continue;
    s.item.iconDataUrl = extracted[s.item.id] ?? (await fallbackFileIcon(s.candidates));
  }

  return staged.map((s) => s.item);
}

export async function refreshItemIcons(items: DeckItem[]): Promise<DeckItem[]> {
  const reqs: IconExtractRequest[] = [];
  for (const item of items) {
    if (item.kind === "folder") continue;
    if (/^shell:/i.test(item.target)) {
      reqs.push({
        id: item.id,
        candidates: [{ path: item.target, index: 0 }],
      });
      continue;
    }
    if (/^[a-z]+:\/\//i.test(item.target)) continue;
    if (!fs.existsSync(item.target)) continue;
    reqs.push({
      id: item.id,
      candidates: [{ path: item.target, index: 0 }],
    });
  }

  const extracted = await extractWinIconsBatch(reqs);
  return items.map((item) => {
    const fresh = extracted[item.id];
    return fresh ? { ...item, iconDataUrl: fresh } : item;
  });
}

export async function scanDesktopItems(existingTargets: Set<string>): Promise<DeckItem[]> {
  const desktopDirs = [app.getPath("desktop"), "C:\\Users\\Public\\Desktop"];
  const candidatePaths: string[] = [];

  for (const dir of desktopDirs) {
    if (!fs.existsSync(dir)) continue;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const dirent of entries) {
      if (dirent.name.startsWith(".") || dirent.name.toLowerCase() === "desktop.ini") {
        continue;
      }
      const fullPath = path.join(dir, dirent.name);
      const base = dirent.name.replace(/\.(lnk|url)$/i, "");
      if (SKIP_NAME_PATTERNS.some((re) => re.test(base))) {
        continue;
      }

      if (dirent.isDirectory()) {
        try {
          if (fs.readdirSync(fullPath).length === 0) continue;
        } catch {
          continue;
        }
      } else {
        const ext = path.extname(dirent.name).toLowerCase();
        if (ext !== ".lnk" && ext !== ".url") {
          continue;
        }
      }

      candidatePaths.push(fullPath);
    }
  }

  const resolvedAll = await createItemsFromPaths(candidatePaths, undefined, true);
  const seen = new Set<string>(existingTargets);
  const added: DeckItem[] = [];
  for (const item of resolvedAll) {
    const key = normalizeTargetKey(item.target);
    if (seen.has(key)) continue;
    seen.add(key);
    added.push(item);
  }
  return added;
}

function splitArgs(raw: string): string[] {
  const result: string[] = [];
  const regex = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    result.push(match[1] ?? match[2] ?? match[3]);
  }
  return result;
}

export async function launchDeckItem(item: DeckItem): Promise<{ ok: boolean; error?: string }> {
  try {
    if (/^shell:/i.test(item.target)) {
      const child = spawn("explorer.exe", [item.target], {
        detached: true,
        stdio: "ignore",
      });
      child.unref();
      return { ok: true };
    }

    if (item.kind === "url" || /^[a-z][a-z0-9+.-]*:\/\//i.test(item.target)) {
      await shell.openExternal(item.target);
      return { ok: true };
    }

    if (item.kind === "folder") {
      const err = await shell.openPath(item.target);
      return err ? { ok: false, error: err } : { ok: true };
    }

    if (item.args && item.args.trim().length > 0 && fs.existsSync(item.target)) {
      const child = spawn(item.target, splitArgs(item.args), {
        cwd: item.cwd && fs.existsSync(item.cwd) ? item.cwd : path.dirname(item.target),
        detached: true,
        stdio: "ignore",
      });
      child.unref();
      return { ok: true };
    }

    const err = await shell.openPath(item.target);
    return err ? { ok: false, error: err } : { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
