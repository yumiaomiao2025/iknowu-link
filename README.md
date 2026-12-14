# Link（iknowu-link）

极简 Windows 快捷方式工作台（Electron + React + TypeScript）。按一下 `Alt + Q`，把软件、游戏、网址和项目文件夹统一收进同一张深色毛玻璃网格。

🔗 **在线交互预览**：[https://iknowu.online/demos/link/index.html](https://iknowu.online/demos/link/index.html)  
📦 **Windows 下载**：前往 [Releases](https://github.com/yumiaomiao2025/iknowu-link/releases/latest) 获取安装版（Setup）或免安装便携版（Portable）

## 演示视频

https://github.com/user-attachments/assets/f49947ea-4d3b-4b52-8ea7-aa9820e74efd

## 核心功能

- **全局快捷键呼出**：默认 `Alt + Q`（可在设置中录键自定义或一键恢复默认），自动居中出现在当前鼠标所在屏幕，常驻系统托盘。
- **统一收纳，一视同仁**：软件（`.exe` / `.lnk`）、Steam 游戏（`.url`）、网址、文件夹、文件平等展示在 5 列 / 6 列网格中，支持原生 Win32 高清图标提取。
- **主分类 + 多归属集合**：支持自定义互斥分类与多归属标签、拖拽排序与拖入归类、`Tab` 切分组、`↑↓←→` 导航、`Enter` 启动、`Esc` 清空/隐藏。
- **便捷导入与外观微调**：一键扫描桌面与公共桌面快捷方式、拖拽文件/文件夹添加、手动添加网址链接、窗口不透明度与列数调节、可选后台轻省内存模式。

## 开发与打包

```bash
pnpm install
pnpm dev            # 本地运行
pnpm typecheck      # TypeScript 类型检查
pnpm build          # 构建主进程与渲染进程
pnpm dist:dir       # 生成免安装目录版（release/win-unpacked）
pnpm dist:win       # 生成 Windows 安装包与便携版（release/）
```
