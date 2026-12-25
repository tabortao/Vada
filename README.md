<div align="center">

<img src="src-tauri/icons/icon.png" width="112" alt="Vada" />

# Vada · 瓦达

**本地优先的 AI 增强项目管理工具**

项目 · 任务 · 复盘 · 报告 · 收款 · 附件 · AI 助理，一站式装进一个桌面应用。

[🏠 主页](https://tabortao.github.io/vada/) · [📖 文档](#-文档) · [📝 更新日志](docs/ChangeLog.md) · [⬇️ Releases](https://github.com/tabortao/Vada/releases)

[![version](https://img.shields.io/badge/version-2.42.1-blue)](docs/ChangeLog.md)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Tauri](https://img.shields.io/badge/Tauri-2.x-FFC131)](https://tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-1.77%2B-DEA584)](https://www.rust-lang.org)
[![React](https://img.shields.io/badge/React-18-61DAFB)](https://react.dev)
[![stars](https://img.shields.io/github/stars/tabortao/Vada)](https://github.com/tabortao/Vada/stargazers)

</div>

![Vada 工作台](docs/images/工作台.png)

## ✨ 为什么是 Vada

- 🔒 **本地优先** — 数据存在你的电脑上（`%AppData%\Vada\vada.db` 一个 SQLite 文件），Vada 自身不上传任何数据；AI 可接任意 OpenAI 兼容服务
- 🧩 **一个应用顶一组工具** — 项目档案 + 任务台 + 复盘 + 报告 + 收款 + 附件 + AI 助理
- 🤖 **AI 真能干活** — 22 个工具调用（项目 7 · 任务 9 · 备注 5 · 时间 1），不是只会聊天
- 🔌 **对外开放** — CLI + RESTful API + MCP，脚本和 AI 客户端都能直接接

## 🚀 核心特性

- **🗂 项目管理** — 项目阶段（接洽 / 进行 / 收尾 / 归档）、层级 Markdown 项目文档（自动保存 + 版本记录）、备注、附件、复盘、收款节点
- **✅ 任务管理** — 5 种标准状态 + 自定义，优先级 P0–P3、标签、截止时间、子任务、评论、进度条、番茄钟
- **🗓 多视图** — 列表 / 时间轴（甘特）/ 看板 / 日历（年 · 月 · 周 · 日程）/ 项目视图，支持拖拽排序与分组
- **🤖 AI 助理** — 灵魂（SOUL）+ 长期记忆 + 技能系统 + 多对话；支持 DeepSeek / 通义千问 / Ollama / OpenAI 等 OpenAI 兼容服务
- **🧠 反时间幻觉** — System Prompt 注入日期 + `get_current_time` 工具 + 服务端软修正三层防御，AI 不会把「明天」排到三年前
- **🖥 CLI 命令行** — 独立二进制直连 SQLite（不依赖主程序），8 个子命令，表格 / JSON 双输出
- **🌐 RESTful API** — Axum 0.7 + Bearer Token 鉴权，7 个资源路由，与桌面端共用同一 service 层
- **🔌 MCP 服务** — JSON-RPC 2.0 over Streamable HTTP，供 Claude / Cursor / Cherry Studio 等 AI 工具直接调用
- **📱 本机 Web 端** — `127.0.0.1:1422` 移动优先页面，可安装为 PWA，支持局域网访问
- **📊 报告与复盘** — 周 / 月 / 年 / 临时报告，AI 真生成（总结 + 洞察 + 可执行建议）
- **💾 备份** — 一键 ZIP 打包数据库与项目文件，随时恢复
- **🎨 还有** — 多变主题、快捷录入（全局热键 + AI 解析）、作息搭子、云朵猫补水站

## 📸 界面预览

| 任务台 | 项目管理 |
| :---: | :---: |
| ![任务台](docs/images/任务台.png) | ![项目管理](docs/images/项目管理.png) |
| **日历等多种视图** | **复盘中心** |
| ![日历](docs/images/日历等多种视图.png) | ![复盘中心](docs/images/复盘中心.png) |
| **报告中心** | **AI 助理** |
| ![报告中心](docs/images/报告中心.png) | ![AI 助理](docs/images/AI助理.png) |
| **MCP 服务** | **快捷记录** |
| ![MCP 服务](docs/images/MCP服务.png) | ![快捷记录](docs/images/快捷记录.png) |
| **多变主题** | **通知** |
| ![多变主题](docs/images/多变主题.png) | ![通知](docs/images/通知.png) |

## ⚡ 快速开始

### 环境要求

- **Rust** ≥ 1.77 — [rustup.rs](https://rustup.rs)
- **Node.js** ≥ 20 + **pnpm** ≥ 9
- **Windows 10** 需安装 WebView2 Runtime（Windows 11 自带）
- macOS：Xcode Command Line Tools；Linux：`webkit2gtk-4.1` 等（见 [Tauri 文档](https://tauri.app/start/prerequisites/)）

### 源码运行

```bash
git clone https://github.com/tabortao/Vada.git
cd Vada
pnpm install
pnpm tauri dev      # 开发模式（热重载）
pnpm tauri build    # 打包 NSIS 安装器 → src-tauri/target/release/bundle/nsis/
```

也可以直接到 [Releases](https://github.com/tabortao/Vada/releases) 下载 Windows 安装包。

### CLI

```bash
cd src-tauri && cargo build --bin vada-cli
./target/debug/vada-cli.exe health
./target/debug/vada-cli.exe project list
./target/debug/vada-cli.exe task list --status doing --json
```

完整用法见 [docs/CLI.md](docs/CLI.md)。

### 启用 API / MCP

1. 启动 Vada → 「设置」→「API 接入」
2. 打开总开关，生成一个 Token
3. （可选）打开「MCP 工具」与 CORS
4. 点「立即重启」

- RESTful API：`http://127.0.0.1:1421/api/v1/...`，见 [docs/API.md](docs/API.md)
- MCP：`http://127.0.0.1:1421/mcp`，见 [docs/MCP.md](docs/MCP.md)
- 本机 Web 端：`http://127.0.0.1:1422`（启动即开，首次进入设置管理口令，可添加到主屏幕）

## 🛠 技术栈

**前端** React 18 · TypeScript · Vite · Tailwind CSS v3 · Radix UI · Zustand · TanStack Query
**后端** Rust · Tauri 2 · SeaORM 1.1 · SQLite · Axum 0.7
**接口** RESTful API · MCP (JSON-RPC 2.0) · CLI（Sidecar 独立二进制）
**打包** pnpm + cargo · NSIS（Windows）

## 📚 文档

| 文档 | 说明 |
| --- | --- |
| [docs/AI.md](docs/AI.md) | AI 助理使用指南 |
| [docs/CLI.md](docs/CLI.md) | CLI 命令手册 |
| [docs/API.md](docs/API.md) | RESTful API 手册 |
| [docs/MCP.md](docs/MCP.md) | MCP 服务手册 |
| [docs/ChangeLog.md](docs/ChangeLog.md) | 版本变更日志 |
| [docs/PLAN.md](docs/PLAN.md) | 开发计划与决策记录 |
| [docs/TASKS.md](docs/TASKS.md) | 任务清单 |
| [CLAUDE.md](CLAUDE.md) | 开发约定（AI 协作指南） |

## 🤝 贡献

Vada 是个人项目，欢迎 Issue 与 PR。提交前请先读 [CLAUDE.md](CLAUDE.md)，一次 PR 只做一件事，并附上测试。

```bash
pnpm tsc -b && pnpm test:run
cd src-tauri && cargo test
```

## 📄 许可证

[MIT](LICENSE) © 2026 T先生
