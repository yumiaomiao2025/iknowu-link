# Link（iknowu-link）

<p align="left">
  <strong>简体中文</strong> | <a href="./README.en.md">English</a>
</p>

极简 Windows 快捷键呼出式工作台（Electron + React + TypeScript）。按一下 `Alt + Q`，把软件、游戏、网址、文件与项目文件夹统一收进同一张深色毛玻璃网格，零延迟秒出、用完即隐。

🔗 **在线交互预览**：[https://www.iknowu.online/demos/link/](https://www.iknowu.online/demos/link/)  
📦 **Windows 下载**：前往 [Releases](https://github.com/yumiaomiao2025/iknowu-link/releases/latest) 获取安装版（Setup，支持应用内自更新）或免安装便携版（Portable）

## 演示视频

https://github.com/user-attachments/assets/f49947ea-4d3b-4b52-8ea7-aa9820e74efd

## 核心特性

- **极速全局呼出**：默认 `Alt + Q`（设置中可录键自定义或一键恢复默认），热态驻留秒开、空闲自动冷休眠释放显存，常驻系统托盘。
- **多显示器支持**：支持设置「跟随鼠标所在屏幕」「始终在主屏幕」或固定在任意指定显示器，拔掉外接屏自动回退主屏。
- **统一收纳，一视同仁**：软件（`.exe` / `.lnk`）、Steam 游戏（`.url`）、网址、文件夹、文件平等展示在 5 列 / 6 列网格中，原生提取 Win32 高清图标。
- **主分类 + 多归属标签**：支持自定义互斥分类与多归属标签、拖拽排序与拖入归类、`Tab` 切分组、`↑↓←→` 恒速快速导航、`Enter` 启动、`Esc` 清空或隐藏。
- **中英文双语界面**：默认跟随系统语言，支持在设置中一键热切换「跟随系统 / 简体中文 / English」（含系统托盘与原生弹窗）。
- **应用内自动更新**：NSIS 安装版内置 `electron-updater` 差分增量更新，一键下载并静默覆盖升级；便携版自动检测新版并引导下载，升级无损保留全部个人数据。
- **便捷导入与外观微调**：一键扫描桌面与公共桌面快捷方式、拖拽文件/文件夹添加、手动添加网址链接、窗口不透明度与列数调节、可选低内存模式。

## 开发与打包

```bash
pnpm install
pnpm dev            # 本地开发运行
pnpm typecheck      # TypeScript 类型检查
pnpm build          # 构建主进程与渲染进程
pnpm start          # 预览本地生产构建
pnpm dist:dir       # 生成免安装目录版（release/win-unpacked）
pnpm dist           # 生成 Windows 安装包（NSIS）与便携版（Portable）
```

## 开源协议

[MIT](./LICENSE)
