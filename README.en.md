# Link (iknowu-link)

<p align="left">
  <a href="./README.md">简体中文</a> | <strong>English</strong>
</p>

A minimal Windows hotkey launcher & shortcut deck built with Electron, React, and TypeScript. Press `Alt + Q` to summon your apps, games, URLs, files, and project folders in one clean frosted-dark grid — instant reveal, zero clutter.

🔗 **Interactive Online Demo**: [https://www.iknowu.online/demos/link/](https://www.iknowu.online/demos/link/)  
📦 **Windows Download**: Grab the installer (`Setup`, with in-app auto-update) or `Portable` build from [GitHub Releases](https://github.com/yumiaomiao2025/iknowu-link/releases/latest)

## Demo Video

https://github.com/user-attachments/assets/f49947ea-4d3b-4b52-8ea7-aa9820e74efd

## Key Features

- **Instant Global Summon**: Defaults to `Alt + Q` (fully customizable in Settings). Hot-hidden surface keeps re-opening instantaneous with zero flicker, and automatically cold-sleeps when idle to free VRAM.
- **Multi-Monitor Control**: Choose to follow the active mouse display, always appear on the primary monitor, or pin to any specific connected display (with automatic fallback if unplugged).
- **One Deck for Everything**: Apps (`.exe` / `.lnk`), Steam games (`.url`), web URLs, folders, and files live side by side in a 5- or 6-column grid with native Win32 HD icon extraction.
- **Exclusive Categories & Multi-Belong Tags**: Organize with custom categories and tags, drag & drop to reorder or assign, `Tab` to switch groups, arrow keys for snappy linear navigation, `Enter` to launch, `Esc` to clear or hide.
- **Bilingual UI (English & 简体中文)**: Automatically follows your OS language, with instant live switching (`System / 简体中文 / English`) across the UI, system tray, and native dialogs.
- **In-App Auto-Update**: NSIS installer builds support background differential updates via `electron-updater` with one-click silent install & relaunch while preserving all user data; Portable builds check for updates and link directly to the latest release.
- **Effortless Import & Customization**: One-click scan of User & Public Desktop shortcuts, drag-and-drop files/folders, quick URL entry, adjustable opacity and columns, plus optional low-memory mode.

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
