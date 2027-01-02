import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { app, shell } from "electron";
import type { DeckItem, InstalledAppEntry, ItemKind } from "../shared/types";
import { classifyCategory, normalizeTargetKey } from "./shortcuts";
import { extractWinIconsBatch } from "./winIcons";

const SKIP_APP_NAME_PATTERNS = [
  /uninstall/i,
  /卸载/,
  /iknowu\s*(deck|link)/i,
  /\b(readme|help|manual|documentation|release\s*notes|changelog|license|website|visit\s|troubleshoot|repair|modify)\b/i,
  /(帮助文档|说明文档|自述文件|官方网站|更新日志|修复工具)/,
];

const SKIP_TARGET_EXTS = new Set([".chm", ".txt", ".html", ".htm", ".pdf", ".md", ".rtf", ".ini"]);

let cachedApps: InstalledAppEntry[] | null = null;

export function clearInstalledAppsCache(): void {
  cachedApps = null;
}

function cleanAppName(rawName: string): string {
  let name = rawName
    .replace(/\.(lnk|url|exe)$/i, "")
    .replace(/\s*-\s*(快捷方式|Shortcut)$/i, "")
    .replace(/\.exe$/i, "")
    .trim();
  if (/^visual\s*studio\s*code$/i.test(name)) {
    name = "VS Code";
  }
  return name;
}

function shouldSkipName(name: string): boolean {
  if (!name || name.length > 120) return true;
  return SKIP_APP_NAME_PATTERNS.some((re) => re.test(name));
}

function walkFiles(dir: string, exts: Set<string>, maxDepth = 4): string[] {
  const out: string[] = [];
  if (!dir || !fs.existsSync(dir)) return out;

  const visit = (cur: string, depth: number) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name.toLowerCase() === "desktop.ini") continue;
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        if (depth < maxDepth) visit(full, depth + 1);
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        if (exts.has(ext)) out.push(full);
      }
    }
  };

  visit(dir, 0);
  return out;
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

function scanShortcutDirs(
  dirs: string[],
  source: "start-menu" | "desktop",
  maxDepth: number
): InstalledAppEntry[] {
  const exts = source === "desktop" ? new Set([".lnk", ".url"]) : new Set([".lnk"]);
  const entries: InstalledAppEntry[] = [];

  for (const dir of dirs) {
    const files = walkFiles(dir, exts, maxDepth);
    for (const fullPath of files) {
      const ext = path.extname(fullPath).toLowerCase();
      const baseName = cleanAppName(path.basename(fullPath));
      if (shouldSkipName(baseName)) continue;

      if (ext === ".url") {
        const parsed = parseUrlFile(fullPath);
        if (!parsed.url) continue;
        // On desktop, keep Steam / Epic / game launcher URLs (skip generic web bookmarks unless game)
        if (!/^(steam|com\.epicgames\.launcher|uplay|origin|battlenet):\/\//i.test(parsed.url)) {
          continue;
        }
        entries.push({
          id: `${source}:${normalizeTargetKey(parsed.url)}`,
          name: baseName,
          target: parsed.url,
          kind: "url",
          source,
          sourcePath: fullPath,
          iconSource: parsed.iconFile,
        });
        continue;
      }

      try {
        const link = shell.readShortcutLink(fullPath);
        const target = link.target?.trim();
        if (!target || !fs.existsSync(target)) continue;
        const targetExt = path.extname(target).toLowerCase();
        if (SKIP_TARGET_EXTS.has(targetExt)) continue;
        if (shouldSkipName(path.basename(target))) continue;

        const stat = fs.statSync(target);
        if (stat.isDirectory()) continue;

        const kind: ItemKind = /\.(exe|bat|cmd|com|msc)$/i.test(targetExt) ? "app" : "file";
        if (kind !== "app") continue;

        entries.push({
          id: `${source}:${normalizeTargetKey(target)}`,
          name: baseName,
          target,
          args: link.args || undefined,
          cwd: link.cwd || undefined,
          kind: "app",
          source,
          sourcePath: fullPath,
          iconSource: link.icon || target,
          iconIndex: typeof link.iconIndex === "number" ? link.iconIndex : 0,
        });
      } catch {
        // skip unreadable shortcut
      }
    }
  }

  return entries;
}

function queryStartAppsPowerShell(): Promise<Array<{ Name?: string; AppID?: string }>> {
  if (process.platform !== "win32") return Promise.resolve([]);
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress",
      ],
      { maxBuffer: 8 * 1024 * 1024, timeout: 12000, windowsHide: true },
      (_err, stdout) => {
        try {
          const trimmed = stdout.trim();
          if (!trimmed) {
            resolve([]);
            return;
          }
          const parsed = JSON.parse(trimmed) as
            | Array<{ Name?: string; AppID?: string }>
            | { Name?: string; AppID?: string };
          resolve(Array.isArray(parsed) ? parsed : [parsed]);
        } catch {
          resolve([]);
        }
      }
    );
  });
}

export async function listInstalledApps(forceRefresh = false): Promise<InstalledAppEntry[]> {
  if (cachedApps && !forceRefresh) {
    return cachedApps;
  }

  const startMenuDirs = [
    path.join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs"),
    "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs",
  ];
  const desktopDirs = [app.getPath("desktop"), "C:\\Users\\Public\\Desktop"];

  const startMenuEntries = scanShortcutDirs(startMenuDirs, "start-menu", 4);
  const desktopEntries = scanShortcutDirs(desktopDirs, "desktop", 0);
  const startAppsRaw = await queryStartAppsPowerShell();

  const seenTargets = new Set<string>();
  const seenNames = new Set<string>();
  const merged: InstalledAppEntry[] = [];

  const pushUnique = (entry: InstalledAppEntry) => {
    const tKey = normalizeTargetKey(entry.target);
    const nKey = entry.name.toLowerCase();
    if (seenTargets.has(tKey) || seenNames.has(nKey)) return;
    seenTargets.add(tKey);
    seenNames.add(nKey);
    merged.push(entry);
  };

  for (const e of startMenuEntries) pushUnique(e);
  for (const e of desktopEntries) pushUnique(e);

  for (const raw of startAppsRaw) {
    const name = cleanAppName(String(raw.Name ?? ""));
    const appId = String(raw.AppID ?? "").trim();
    if (!name || !appId || shouldSkipName(name)) continue;

    const ext = path.extname(appId).toLowerCase();
    if (SKIP_TARGET_EXTS.has(ext)) continue;

    // If AppID is an existing local .exe path that wasn't caught via .lnk, use it directly
    if (/^[a-zA-Z]:\\/.test(appId) && fs.existsSync(appId) && /\.exe$/i.test(appId)) {
      pushUnique({
        id: `start-menu:${normalizeTargetKey(appId)}`,
        name,
        target: appId,
        kind: "app",
        source: "start-menu",
        iconSource: appId,
      });
      continue;
    }

    const shellTarget = `shell:AppsFolder\\${appId}`;
    pushUnique({
      id: `uwp:${normalizeTargetKey(shellTarget)}`,
      name,
      target: shellTarget,
      kind: "app",
      source: "uwp",
      iconSource: shellTarget,
    });
  }

  merged.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
  cachedApps = merged;
  return merged;
}

export async function createDeckItemFromInstalledApp(
  entry: InstalledAppEntry,
  categoryId?: string,
  autoClassify = false
): Promise<DeckItem> {
  const resolvedCategory = autoClassify
    ? classifyCategory(entry.name, entry.target, categoryId || "tools")
    : categoryId || classifyCategory(entry.name, entry.target, "tools");

  const id = crypto.randomUUID();
  const candidates: Array<{ path: string; index?: number }> = [];
  const pushCand = (p?: string, index = 0) => {
    if (!p) return;
    if (/^[a-z]+:\/\//i.test(p)) return;
    if (!candidates.some((c) => c.path.toLowerCase() === p.toLowerCase() && (c.index ?? 0) === index)) {
      candidates.push({ path: p, index });
    }
  };

  if (/^shell:/i.test(entry.target)) {
    pushCand(entry.target, 0);
  } else {
    const isMsi = Boolean(entry.iconSource && /\\Microsoft\\Installer\\/i.test(entry.iconSource));
    if (isMsi && /\.exe$/i.test(entry.target)) {
      pushCand(entry.target, 0);
      pushCand(entry.iconSource, entry.iconIndex ?? 0);
    } else {
      pushCand(entry.iconSource, entry.iconIndex ?? 0);
      pushCand(entry.target, 0);
    }
    pushCand(entry.sourcePath, 0);
  }

  const extracted =
    candidates.length > 0 ? await extractWinIconsBatch([{ id, candidates }]) : {};

  let iconDataUrl = extracted[id];
  if (!iconDataUrl && !/^shell:/i.test(entry.target) && !/^[a-z]+:\/\//i.test(entry.target)) {
    if (fs.existsSync(entry.target)) {
      try {
        const img = await app.getFileIcon(entry.target, { size: "large" });
        if (!img.isEmpty()) iconDataUrl = img.toDataURL();
      } catch {
        // ignore
      }
    }
  }

  return {
    id,
    name: entry.name,
    target: entry.target,
    args: entry.args,
    cwd: entry.cwd,
    kind: entry.kind,
    categoryId: resolvedCategory,
    pinned: false,
    iconDataUrl,
    launchCount: 0,
    createdAt: Date.now(),
  };
}
