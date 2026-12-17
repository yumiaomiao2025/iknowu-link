import { Menu, Tray, nativeImage } from "electron";
import { t } from "../shared/i18n";
import type { Locale } from "../shared/types";

export type AppTray = Tray & {
  updateTrayMenu: (hotkey: string, locale: Locale) => void;
};

interface TrayCallbacks {
  onToggle: () => void;
  onImportDesktop: () => void;
  onOpenSettings: () => void;
  onQuit: () => void;
}

// Build a crisp 32x32 dark-glass deck tray icon programmatically (no external asset dependency)
function buildTrayIcon() {
  const size = 32;
  const buf = Buffer.alloc(size * size * 4);

  const setPixel = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    buf[idx] = b; // BGRA on Windows nativeImage.createFromBitmap
    buf[idx + 1] = g;
    buf[idx + 2] = r;
    buf[idx + 3] = a;
  };

  for (let y = 2; y < size - 2; y++) {
    for (let x = 2; x < size - 2; x++) {
      // Rounded square mask
      const dx = Math.max(0, 7 - x, x - (size - 8));
      const dy = Math.max(0, 7 - y, y - (size - 8));
      if (dx * dx + dy * dy <= 25) {
        const isBorder = x === 2 || x === size - 3 || y === 2 || y === size - 3;
        if (isBorder) {
          setPixel(x, y, 77, 163, 255, 220);
        } else {
          setPixel(x, y, 22, 30, 38, 255);
        }
      }
    }
  }

  // Draw 2x2 minimalist grid dots inside
  const tiles = [
    [8, 8, 77, 163, 255],
    [18, 8, 232, 238, 244],
    [8, 18, 232, 238, 244],
    [18, 18, 232, 238, 244],
  ];
  for (const [tx, ty, r, g, b] of tiles) {
    for (let y = ty; y < ty + 6; y++) {
      for (let x = tx; x < tx + 6; x++) {
        setPixel(x, y, r, g, b, 255);
      }
    }
  }

  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

export function createAppTray(
  hotkey: string,
  locale: Locale,
  callbacks: TrayCallbacks
): AppTray {
  const tray = new Tray(buildTrayIcon()) as AppTray;

  const updateMenu = (currentHotkey: string, currentLocale: Locale) => {
    tray.setToolTip(`Link (${currentHotkey})`);
    const menu = Menu.buildFromTemplate([
      { label: t(currentLocale, "tray.show", { hotkey: currentHotkey }), click: callbacks.onToggle },
      { label: t(currentLocale, "tray.importDesktop"), click: callbacks.onImportDesktop },
      { label: t(currentLocale, "tray.settings"), click: callbacks.onOpenSettings },
      { type: "separator" },
      { label: t(currentLocale, "tray.quit"), click: callbacks.onQuit },
    ]);
    tray.setContextMenu(menu);
  };

  updateMenu(hotkey, locale);
  tray.on("click", callbacks.onToggle);

  tray.updateTrayMenu = updateMenu;
  return tray;
}
