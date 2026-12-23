import { app, shell } from "electron";
import updaterPkg from "electron-updater";
import type { UpdateInfo } from "electron-updater";
import { t } from "../shared/i18n";
import type { Locale, UpdateState } from "../shared/types";

const { autoUpdater } = updaterPkg;

const GITHUB_OWNER = "yumiaomiao2025";
const GITHUB_REPO = "iknowu-link";
const RELEASES_PAGE_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
const isDev = !app.isPackaged;
const canAutoUpdate = app.isPackaged && !isPortable;

let updateState: UpdateState = {
  phase: "idle",
  currentVersion: app.getVersion(),
  isPortable,
  isDev,
};

let onStateChange: ((next: UpdateState) => void) | null = null;
let onBeforeQuitForInstall: (() => void) | null = null;
let getLocaleFn: () => Locale = () => "zh-CN";
let silentCheckInProgress = false;
let lastSilentCheckErrored = false;
let initialized = false;

function setUpdateState(patch: Partial<UpdateState>): UpdateState {
  updateState = { ...updateState, ...patch };
  onStateChange?.(updateState);
  return updateState;
}

function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, "");
}

function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a).split("-")[0].split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split("-")[0].split(".").map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}

function formatReleaseNotes(notes: UpdateInfo["releaseNotes"]): string | undefined {
  if (!notes) return undefined;
  if (typeof notes === "string") {
    return notes.replace(/<[^>]+>/g, "").trim() || undefined;
  }
  if (Array.isArray(notes)) {
    const joined = notes
      .map((entry) => (typeof entry === "string" ? entry : entry.note ?? ""))
      .join("\n")
      .replace(/<[^>]+>/g, "")
      .trim();
    return joined || undefined;
  }
  return undefined;
}

function isNoPublishedReleaseError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /404|No published versions|Cannot find latest\.yml/i.test(msg);
}

function friendlyErrorMessage(err: unknown): string {
  const locale = getLocaleFn();
  const msg = err instanceof Error ? err.message : String(err);
  if (/ERR_INTERNET_DISCONNECTED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNREFUSED|fetch failed|timeout/i.test(msg)) {
    return t(locale, "error.updateNetwork");
  }
  return msg.length > 120 ? `${msg.slice(0, 120)}...` : msg;
}

export function initUpdater(callbacks: {
  onStateChanged: (next: UpdateState) => void;
  onBeforeQuitInstall: () => void;
  getLocale: () => Locale;
}): void {
  onStateChange = callbacks.onStateChanged;
  onBeforeQuitForInstall = callbacks.onBeforeQuitInstall;
  getLocaleFn = callbacks.getLocale;

  if (initialized) return;
  initialized = true;

  if (!canAutoUpdate) return;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("checking-for-update", () => {
    setUpdateState({ phase: "checking", error: undefined });
  });

  autoUpdater.on("update-available", (info: UpdateInfo) => {
    silentCheckInProgress = false;
    setUpdateState({
      phase: "available",
      latestVersion: info.version,
      releaseNotes: formatReleaseNotes(info.releaseNotes),
      releaseUrl: `${RELEASES_PAGE_URL}/tag/v${normalizeVersion(info.version)}`,
      progress: undefined,
      error: undefined,
    });
  });

  autoUpdater.on("update-not-available", (info: UpdateInfo) => {
    const wasSilent = silentCheckInProgress;
    silentCheckInProgress = false;
    setUpdateState({
      phase: wasSilent ? "idle" : "not-available",
      latestVersion: info.version,
      progress: undefined,
      error: undefined,
    });
  });

  autoUpdater.on("download-progress", (progressObj) => {
    setUpdateState({
      phase: "downloading",
      progress: Math.max(0, Math.min(100, Math.round(progressObj.percent))),
      error: undefined,
    });
  });

  autoUpdater.on("update-downloaded", (info: UpdateInfo) => {
    setUpdateState({
      phase: "downloaded",
      latestVersion: info.version,
      progress: 100,
      error: undefined,
    });
  });

  autoUpdater.on("error", (err) => {
    const wasSilent = silentCheckInProgress;
    silentCheckInProgress = false;
    if (wasSilent) {
      lastSilentCheckErrored = !isNoPublishedReleaseError(err);
      setUpdateState({ phase: "idle", error: undefined });
      return;
    }
    if (isNoPublishedReleaseError(err)) {
      setUpdateState({ phase: "not-available", error: undefined });
    } else {
      setUpdateState({ phase: "error", error: friendlyErrorMessage(err), progress: undefined });
    }
  });
}

export function getUpdateState(): UpdateState {
  return updateState;
}

async function checkViaGitHubApi(silent: boolean): Promise<UpdateState> {
  setUpdateState({ phase: "checking", error: undefined });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(LATEST_RELEASE_API, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": `Link-Desktop/${app.getVersion()}`,
      },
      signal: controller.signal,
    });

    if (res.status === 404) {
      return setUpdateState({ phase: silent ? "idle" : "not-available", error: undefined });
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      tag_name?: string;
      body?: string;
      html_url?: string;
    };
    const latest = normalizeVersion(data.tag_name ?? "");
    if (!latest || compareSemver(latest, app.getVersion()) <= 0) {
      return setUpdateState({
        phase: silent ? "idle" : "not-available",
        latestVersion: latest || app.getVersion(),
        error: undefined,
      });
    }

    return setUpdateState({
      phase: "available",
      latestVersion: latest,
      releaseNotes: data.body?.trim() || undefined,
      releaseUrl: data.html_url || `${RELEASES_PAGE_URL}/tag/v${latest}`,
      error: undefined,
    });
  } catch (err) {
    if (silent) {
      lastSilentCheckErrored = true;
      return setUpdateState({ phase: "idle", error: undefined });
    }
    return setUpdateState({
      phase: "error",
      error: friendlyErrorMessage(err),
    });
  } finally {
    clearTimeout(timeout);
  }
}

export function didLastSilentCheckFail(): boolean {
  return lastSilentCheckErrored;
}

export async function checkForUpdates(silent = false): Promise<UpdateState> {
  if (updateState.phase === "checking" || updateState.phase === "downloading") {
    return updateState;
  }
  if (silent && (updateState.phase === "available" || updateState.phase === "downloaded")) {
    return updateState;
  }

  if (silent) {
    lastSilentCheckErrored = false;
  }

  if (!canAutoUpdate) {
    return checkViaGitHubApi(silent);
  }

  silentCheckInProgress = silent;
  setUpdateState({ phase: "checking", error: undefined });
  try {
    await autoUpdater.checkForUpdates();
    return updateState;
  } catch (err) {
    silentCheckInProgress = false;
    if (silent) {
      lastSilentCheckErrored = !isNoPublishedReleaseError(err);
      return setUpdateState({ phase: "idle", error: undefined });
    }
    if (isNoPublishedReleaseError(err)) {
      return setUpdateState({ phase: "not-available", error: undefined });
    }
    return setUpdateState({ phase: "error", error: friendlyErrorMessage(err) });
  }
}

export async function downloadUpdate(): Promise<void> {
  if (!canAutoUpdate) {
    await openReleasePage();
    return;
  }
  if (updateState.phase !== "available" && updateState.phase !== "error") return;
  setUpdateState({ phase: "downloading", progress: 0, error: undefined });
  try {
    await autoUpdater.downloadUpdate();
  } catch (err) {
    setUpdateState({
      phase: "error",
      error: friendlyErrorMessage(err),
      progress: undefined,
    });
  }
}

export function installUpdate(): void {
  if (!canAutoUpdate || updateState.phase !== "downloaded") return;
  onBeforeQuitForInstall?.();
  // isSilent = true (no NSIS wizard), isForceRunAfter = true (auto-relaunch new version)
  autoUpdater.quitAndInstall(true, true);
}

export async function openReleasePage(): Promise<void> {
  await shell.openExternal(updateState.releaseUrl || RELEASES_PAGE_URL);
}
