# Link（iknowu-link）

极简 Windows 快捷方式工作台（Electron + React + TypeScript）。

## 核心功能

- **全局快捷键呼出**：默认 `Alt + Q`（可在设置中录键自定义或一键恢复默认），自动居中出现在当前鼠标所在屏幕，常驻系统托盘。
- **统一收纳，一视同仁**：软件（`.exe` / `.lnk`）、Steam 游戏（`.url`）、网址、文件夹、文件平等展示在 5 列 / 6 列网格中，支持原生 Win32 64×64 高清图标提取。
- **分流管理与键盘流**：支持自定义分流标签（增删、改名、上下排序）、卡片拖拽排序、`Tab` 切分组、`↑↓←→` 导航、`Enter` 启动、`Esc` 清空/隐藏。
- **便捷导入与外观微调**：一键扫描桌面与公共桌面快捷方式、拖拽文件/文件夹添加、手动添加网址链接、窗口不透明度与列数调节、二次确认清空重置。

## 开发与打包

```bash
pnpm install
pnpm dev        # 本地运行
pnpm typecheck  # TypeScript 类型检查
pnpm build      # 构建主进程与渲染进程
pnpm dist:dir   # 生成免安装目录版（release/win-unpacked）
```
