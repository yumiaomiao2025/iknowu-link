# Link (iknowu-link)

<p align="left">
  <a href="./README.md">简体中文</a> | <strong>English</strong>
</p>

A minimal Windows hotkey launcher & shortcut deck built with Electron, React, and TypeScript. Press `Alt + Q` to summon your desktop apps, Store/system apps, games, web links, files, and project folders in one clean frosted-glass grid — instant reveal, zero clutter.

🔗 **Interactive Online Demo**: [https://www.iknowu.online/demos/link/](https://www.iknowu.online/demos/link/)  
📦 **Windows Download**: Grab the installer (`Setup`, with in-app auto-update) or `Portable` build from [GitHub Releases](https://github.com/yumiaomiao2025/iknowu-link/releases/latest)

## Demo Video

https://github.com/user-attachments/assets/f49947ea-4d3b-4b52-8ea7-aa9820e74efd

## Design Philosophy

- **Invisible Until Needed, Instant When Summoned**: Hot-hidden surface reveals with zero flicker and automatically cold-sleeps when idle to free VRAM. Auto-start stays silent in the system tray without popping up on login.
- **One Deck for Everything**: Desktop apps, Steam games, Microsoft Store / UWP apps, web bookmarks, files, and project folders live side by side with crisp native icons in one unified grid.
- **Frictionless Capture**: Scan installed apps, import your desktop in one click, pin the window to drag & drop, or press `Ctrl + V` to paste files, paths, and URLs straight into your deck.
- **Built for Keyboard & Mouse Alike**: Full keyboard flow (search, group switching, crisp linear arrow navigation, instant launch) alongside intuitive drag-to-reorder and drag-to-categorize.

## Key Features

### 1. Instant Summon & Window Control
- **Global Hotkey**: Defaults to `Alt + Q` with interactive key-recording, conflict feedback, and one-click reset in Settings.
- **Snappy Performance & Resource Balance**: Hot-hide keeps re-opening instantaneous, while a 3-minute idle timeout cold-sleeps the window to release VRAM. GPU acceleration is on by default, with an optional Low Memory Mode.
- **Multi-Monitor Targeting**: Appear on the active cursor display, always on the primary display, or pinned to any specific connected monitor (with automatic fallback if unplugged).
- **Silent Auto-Start & Pin Mode**: Launches silently to the system tray at Windows startup (`--hidden`), supports auto-hide on launch or blur, and includes a footer **Pin** toggle to keep the window open while dragging items in.
- **Clean Customization**: Supports **System / Dark / Light** themes, 6 minimalist built-in gradient presets (Solid, Aurora, Mist, Sunset, Forest, Lavender), and custom local wallpapers (full-bleed edge-to-edge display, auto-downscaled & managed locally, borderless frosted-glass tiles, adjustable overlay & blur), alongside 5/6-column density and 78%–100% opacity controls.

### 2. Smart Search (English, Pinyin & Relevance Ranking)
- **Pinyin & Abbreviation Matching**: Supports full Chinese Pinyin and initials (e.g., `wyy` / `wangyi`), English word/camelCase initials (e.g., `vsc`, `cv`), and multi-token queries.
- **Relevance-Ranked Results**: Ranks exact matches > name prefix > word boundary > Pinyin/initials > substring > domain/filename, ignoring noisy local parent paths and preserving IME composition states.
- **Seamless Installed-App Fallback**: When a query has no match in your deck, jump directly to the Installed Apps picker pre-filled with your query.

### 3. Effortless Multi-Way Capture
- **Installed Windows App Picker**: Aggregates Start Menu shortcuts, Microsoft Store / UWP / system / PWA apps (`shell:AppsFolder`), and Desktop shortcuts with source filters, Pinyin search, and native HD icon extraction (including 32-bit ARGB UWP icons).
- **One-Click Desktop Import**: Scans both User and Public Desktop shortcuts (apps, Steam `.url` games, folders) with deduplication and smart initial categorization.
- **Global `Ctrl + V` Paste-to-Add**: Copy files/folders in Explorer, copy file paths (`Ctrl + Shift + C`), or copy web URLs, then press `Ctrl + V` in Link to add them instantly—without interfering with normal search text pasting.
- **Drag & Drop + URL Entry**: Pin the window and drop files, folders, or browser URLs directly onto Link, or add custom web bookmarks in Settings.

### 4. Smart "Pinned / Frequent" & Dual Organization
- **Three Modes for the "Pinned" Tab** (configurable in Settings):
  - **Manual**: Shows only items you manually star, pin, or drag into Pinned.
  - **Auto**: Automatically surfaces your most frequently launched items (top 15) based on persisted launch counts.
  - **Manual + Auto**: Keeps manually pinned items on top and automatically fills frequent apps below (up to 10).
  - Hovering any launched tile displays its cumulative launch count in the tooltip.
- **Exclusive Categories & Multi-Belong Tags**:
  - **Categories** (e.g., Dev, Tools, Games): Each item belongs to one primary category.
  - **Tags**: Multi-belong collections so one item can appear across multiple workflows or projects.
- **Visual Organization**: Drag tiles to reorder or drop them onto top tabs to categorize, manage everything via right-click menu (launch, pin, edit, reveal in Explorer, remove), and toggle visibility of any tab.

### 5. Bilingual UI & Non-Intrusive Auto-Update
- **Full Bilingual Support**: Follows your OS language automatically with instant live switching (`System / 简体中文 / English`) across the UI, default categories, system tray, and native dialogs.
- **Quiet Background Checks**: Silently checks for updates after launch (with offline retry and periodic checks), surfacing a subtle status dot on the Settings icon and a dismissible update pill in the footer.
- **One-Click In-App Updates**: NSIS installer builds support differential updates via `electron-updater` with silent install & relaunch while preserving all user data; Portable builds notify you and link straight to the latest GitHub Release.

## Keyboard & Interaction Cheat Sheet

| Action | Shortcut / Gesture | Description |
| --- | --- | --- |
| Summon / Hide Link | `Alt + Q` (customizable) | Toggle the launcher from anywhere |
| Switch Group / Tag | `Tab` / `Shift + Tab` | Cycle through top categories and tags |
| Grid Navigation | `↑` `↓` `←` `→` | Crisp linear movement across both full and filtered search views |
| Launch Selected | `Enter` / Click | Launch app, open folder, or open URL |
| Clear or Hide | `Esc` | Clears active search first, hides the window on second press |
| Paste to Add | `Ctrl + V` | Add copied Explorer files, local paths, or `http(s)` URLs |
| Drag to Add / Organize | Drop onto window or tab | Drop external files/URLs to add; drag tiles to reorder or categorize |
| Tile Actions | Right-click tile | Launch, pin/unpin, edit name & groups, reveal location, or remove |

## Development & Packaging

```bash
pnpm install
pnpm dev            # Start local dev server
pnpm typecheck      # Run TypeScript type checking
pnpm build          # Build main, preload, and renderer bundles
pnpm start          # Preview production build locally
pnpm dist:dir       # Build unpacked directory (release/win-unpacked)
pnpm dist           # Build Windows NSIS installer and Portable exe
```

## License

[MIT](./LICENSE)
