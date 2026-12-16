# Vada（瓦达）

> **本地优先的 AI 增强项目全生命周期管理工具** — 面向所有独立工程师与知识工作者（咨询师、律师、自由职业者、个人开发者、独立设计师、独立顾问、学者等），一站式管理项目、任务、复盘、报告、收款、附件与 AI 助理。

[![version](https://img.shields.io/badge/version-2.39.0-blue)](https://github.com/Tsycur/Vada)
[![tauri](https://img.shields.io/badge/Tauri-2.x-FFC131)](https://tauri.app/)
[![rust](https://img.shields.io/badge/rust-1.77%2B-DEA584)](https://www.rust-lang.org)
[![react](https://img.shields.io/badge/React-18-61DAFB)](https://react.dev)
[![license](https://img.shields.io/badge/license-MIT-green)](#许可证)

***

## 目录

1. [项目定位](#项目定位)
2. [核心特性](#核心特性)
3. [技术栈](#技术栈)
4. [快速开始](#快速开始)
5. [目录结构](#目录结构)
6. [文档导航](#文档导航)
7. [开发约定](#开发约定)
8. [AI 助理与反幻觉](#ai-助理与反幻觉)
9. [架构决策（链接 PLAN.md）](#架构决策链接-planmd)
10. [路线图](#路线图)
11. [贡献指南](#贡献指南)
12. [许可证](#许可证)

***

## 项目定位

- **名称**：Vada（瓦达），北欧/斯拉夫语"了解"
- **形态**：Tauri 2.x 桌面应用，Windows 优先（macOS / Linux 兼容）
- **用户**：独立工程师，尤其是绿色建筑 / 海绵城市领域
- **护城河**：项目档案 + 任务 + AI 助理三位一体，**完全本地优先**
- **详细需求**：[`docs/需求文档.md`](docs/需求文档.md)
- **UI 参考图**：[`docs/Reference/`](docs/Reference/)

> 💡 **本地优先** = 数据在你的电脑上（`%AppData%\Vada\vada.db`），AI 调用可走任意 OpenAI 兼容服务，**Vada 自身不上传任何数据**。

***

## 核心特性

### 🗂️ 项目管理

- 项目 CRUD + 阶段管理（接洽 / 进行 / 收尾 / 归档）
- 项目内任务、备注、附件、复盘、收款节点
- 项目文档：层级 Markdown 页面（标题 / 列表 / 图片 / 表格）+ 自动保存 + 版本记录，可与任务双向关联（v2.29+）
- 多视图：列表 / 时间轴（甘特）/ 看板 / 项目 / 日历（年 / 月 / 周 / 日程），默认视图可在「设置 → 通用」指定；列表 / 看板 / 时间轴均支持拖拽排序，时间轴还支持按项目 / 优先级 / 状态 / 标签分组（默认不分组）（v2.30.7）
- 标签体系（一级 + 二级 + emoji + 颜色）

### ✅ 任务管理

- 5 标准状态字典（`short_term` / `doing` / `long_term` / `done` / `cancelled`）+ 自定义
- 优先级（P0 紧急 → P3 低）、标签、截止时间、子任务
- 任务进展：工作区进度条（0–100）+「记录一天进展」，保存后进入活动时间线，悬浮可编辑 / 删除（v2.30.7）
- 任务评论：每个任务多条评论，工作区专注下方按时间线展示，支持删除与超过 3 条折叠（v2.30+）
- 番茄钟 + 自由专注 + 能量自评
- 快捷录入（全局热键 + 独立子窗口 + AI 解析）
- AI 智能解析：自动判断任务所属项目（如「上下横朗」→「P2303上下横朗」）并识别时间，默认提前 10 分钟提醒；任务台输入栏支持点击 AI 图标或 `Ctrl+Enter` 直接解析；手动创建任务默认截止当天 18:00（v2.33.0）
- 作息搭子：工作日按作息时间（上班 / 午休 / 下午上班 / 下班）自动弹出 350×180 卡通卡片，结合今日任务统计给文案（默认 5 秒自动关闭，可设置）（v2.31.0 / v2.32.2）
- 云朵猫补水站：按自定义作息（默认 09:00–18:00）定时提醒喝水并跳过午休，间隔默认 30 分钟、单次 250ml；饮水后 20 分钟提醒站立活动；右下角 350×180 卡片（与作息搭子同尺寸、底部紧邻任务栏）自动关闭（默认 10 秒，可设置），记录今日与最近 7 天饮水历史（v2.32.0 / v2.32.2）
- 日历显示：可在「设置 → 通用」中选择隐藏周六、周日，「日历-月视图」「日历-周视图」仅显示工作日（v2.32.2）

### 🤖 AI 助理（v2.11+）

- 22 个工具调用：项目 7 + 任务 9 + 备注 5 + 时间 1（`get_current_time`，v2.25.0 新增 `reorder_projects`）
- 灵魂（SOUL）+ 长期记忆 + 技能系统 + 多对话
- OpenAI 兼容协议（DeepSeek / 通义千问 / Ollama / OpenAI / ...）
- **反 LLM 时间幻觉三层防御**（v2.13.3，详见 [§AI 助理与反幻觉](#ai-助理与反幻觉)）

### 🖥️ CLI 命令行（v2.10+）

- 独立运行：**不依赖 Vada.exe**，SeaORM 直连 SQLite
- 8 资源子命令 + 表格 / JSON 输出
- WAL 模式与主程序并发，5 秒 busy\_timeout

### 🌐 RESTful API（v2.9+）

- Axum 0.7 + Bearer Token 鉴权
- 7 资源路由 + 统一错误响应
- 与 Tauri IPC 复用 service 层（结果完全一致）
- 端口默认 `1421`，绑定 `127.0.0.1`

### 🔌 MCP 服务（v2.13+）

- JSON-RPC 2.0 over **Streamable HTTP**（规范 `2025-03-26`）
- 路径 `/mcp`，与 RESTful API **共用端口 1421 + 共享 Token**
- 供 Claude Desktop / Cursor / Windsurf / Cherry Studio 等 AI 工具直接调用
- 支持 CORS（用于手机 / 局域网远程连接）

### 📱 本机 Web 端（v2.35.0+）

- 桌面进程内独立端口 `127.0.0.1:1422`，手机 App 形态的移动优先页面，可安装为 PWA（添加到主屏幕）
- 默认仅本机访问；设置 → Web 访问可开启「允许局域网访问」（监听 `0.0.0.0:1422`）并重启服务即时生效，同局域网设备用 `http://<本机IP>:1422` 打开
- 设置页支持一键重置管理口令（重置后所有已登录 Web 设备失效）与访问地址复制
- 底部 4 Tab：**今天 / 任务 / 项目 / 我的**；支持搜索、筛选、排序、分组与任务完整编辑（标题 / 描述 / 项目 / 优先级 / 截止 / 标签 / 状态）
- 软删除进垃圾桶并可撤销 / 恢复；SSE 与桌面实时联动，离线可查看上次同步快照
- 首次进入设置管理口令；登录使用 HttpOnly + SameSite=Lax 会话 Cookie（https 下 `__Host-` + Secure）
- 其余接口（MCP / 设置 / 备份 / AI / 附件 / 报告等）不挂载

### 📊 报告与复盘

- 4 套默认 AI 提示词（周 / 月 / 年 / 临时）
- AI 真生成：总结性 + 洞察性 + 可执行建议
- 数据可视化：项目占比、用时、收款率

### 💾 备份

- 一键备份（ZIP 打包 DB + 项目根目录）
- 从 ZIP 恢复

***

## 技术栈

| 层           | 技术                               | 选型理由                                  |
| ----------- | -------------------------------- | ------------------------------------- |
| **前端**      | React 18 + TypeScript + Vite     | 生态成熟、HMR 飞快、类型安全                      |
| **样式**      | Tailwind CSS v3                  | 工具类，**锁定 v3**（v4 API 变动大，暂不升级）        |
| **组件**      | Radix UI（shadcn 风格）              | 无样式 + 可访问性 + 完全可控                     |
| **UI 状态**   | Zustand                          | 轻量、API 简洁                             |
| **服务端状态**   | TanStack Query v5                | 缓存 / 失效 / 后台刷新 / Window focus refetch |
| **后端**      | Rust + Tauri 2.x                 | 性能 + 体积 + 系统级集成                       |
| **数据库**     | SQLite（`%AppData%\Vada\vada.db`） | 单文件、零运维、与 Tauri 完美配合                  |
| **ORM**     | SeaORM 1.1（异步）                   | ActiveModel 模式、async 友好               |
| **HTTP 服务** | Axum 0.7                         | 与 Tauri 共享 tokio 运行时                  |
| **AI 接入**   | reqwest + serde\_json            | 协议简单，引入 SDK 反而重                       |
| **MCP**     | 手写 axum + JSON-RPC 2.0           | 与 RESTful 共端口 + 共享 Token              |
| **构建**      | pnpm（前端） + cargo（后端）             | 锁文件稳定、disk 友好                         |
| **打包**      | NSIS（Windows）                    | 安装器体积小、支持 perMachine                  |

> 详细技术决策见 [`docs/PLAN.md §七 决策记录`](docs/PLAN.md)。

***

## 快速开始

### 前置条件

- **Rust** ≥ 1.77（[rustup.rs](https://rustup.rs)）
- **Node.js** ≥ 20 + **pnpm** ≥ 9
- **Windows**：WebView2 Runtime（Win11 自带；Win10 需手动装）
- **macOS**：Xcode Command Line Tools
- **Linux**：`webkit2gtk-4.1` + `libssl-dev` 等（详见 [Tauri 官方文档](https://tauri.app/start/prerequisites/)）

### 5 分钟跑起来

```bash
# 1. 克隆
git clone <repo-url> vada
cd vada

# 2. 安装依赖
pnpm install

# 3. 开发模式（热重载）
pnpm tauri dev
# 第一次跑会下载并编译大量依赖，预计 5-10 分钟

# 4. 生产打包（NSIS 安装器）
pnpm tauri build
# 产物在 src-tauri/target/release/bundle/nsis/
```

### 单独跑 CLI

CLI 是 Tauri Sidecar 二进制，可以独立于 Vada.exe 运行：

```bash
# 编译
cd src-tauri
cargo build --bin vada-cli

# 运行（需先建库：跑过一次 pnpm tauri dev 或 pnpm tauri build）
./target/debug/vada-cli.exe health
./target/debug/vada-cli.exe project list
./target/debug/vada-cli.exe task list --status doing

# 自定义数据库路径
./target/debug/vada-cli.exe --db-path D:/custom/vada.db task list

# JSON 输出
./target/debug/vada-cli.exe --json task list
```

完整 CLI 文档：[`docs/CLI.md`](docs/CLI.md)

### 启用 API / MCP

1. 启动 Vada
2. 打开「设置」→ **API 接入**
3. 打开总开关，生成至少一个 Token
4. （可选）切到「MCP 工具」打开 MCP 端点
5. （可选）打开 CORS 用于远程连接
6. 点击「立即重启」

详细 API 文档：[`docs/API.md`](docs/API.md)
详细 MCP 文档：[`docs/MCP.md`](docs/MCP.md)

### 启用本机 Web 端（手机访问）

Vada 启动后会自动在 `127.0.0.1:1422` 启动本机 Web 端，**无需在设置中开启**，也不占用 RESTful API 的 `1421` 端口。

1. 启动 Vada
2. 浏览器打开 `http://127.0.0.1:1422`
3. 首次进入设置管理口令（至少 8 位）
4. 登录后可浏览「今天 / 任务 / 项目 / 我的」四个 Tab，并在浏览器菜单中选择「添加到主屏幕 / 安装应用」以获得 App 体验

**能力范围（v2.35.0）**：

- ✅ 今天（逾期 / 今天 / 进行中）、全部 / 收件箱 / 本周 / 进行中 / 已完成视图，时间桶分组与数量徽章
- ✅ 任务新增与完整编辑（标题 / 描述 / 项目 / 优先级 / 截止时间 / 标签 / 状态）、完成 / 重开
- ✅ 软删除进垃圾桶 + 撤销 / 恢复；搜索、筛选（状态 / 优先级 / 标签 / 项目 / 仅逾期）、排序、分组
- ✅ PWA：manifest + Service Worker 应用壳缓存，可离线打开；业务数据使用本地快照，**不做离线写队列**
- ❌ MCP、设置、备份、AI、附件、导入导出、报告、评论、进度、专注、喝水等未挂载；未命中的 `/api/*` 返回 404
- 登录会话保存在内存，**应用重启后需重新登录**；退出登录立即失效并清空本地快照
- 端口 `1422` 被占用时会在日志中明确报错，**不会静默换端口**
- 原有 Bearer Token 仍只用于 CLI / 脚本（1421），浏览器不使用 Token

**内网穿透注意事项**：

- 暴露 **1422**，不要暴露 1421（1421 是 Bearer Token API / MCP）
- 保留原始 `Host` 或设置 `X-Forwarded-Host`，否则写请求的 Origin 校验会返回 400
- 转发 `X-Forwarded-Proto: https`，Web 端才会使用 `__Host-` + Secure Cookie
- SSE 端点 `/api/v1/events` 需关闭代理缓冲；若 SSE 不可用，页面会自动降级为 15 秒轮询

***

## 目录结构

```
vada/
├── README.md                     # 本文件（项目门面）
├── CLAUDE.md / AGENTS.md         # AI 编程助手指南（10 条铁律）
├── package.json                  # 前端依赖 + scripts
├── pnpm-lock.yaml                # 锁文件
├── vite.config.ts                # Vite 配置
├── vitest.config.ts              # 测试配置
├── tailwind.config.ts            # Tailwind v3 配置
│
├── docs/                         # 📚 全部项目文档
│   ├── 需求文档.md                # 原始需求
│   ├── PLAN.md                   # 总体计划 + 决策记录
│   ├── TASKS.md                  # 当前任务清单
│   ├── ChangeLog.md              # 变更日志（Keep a Changelog 1.0.0）
│   ├── AI.md                     # AI 助理使用指南
│   ├── CLI.md                    # CLI 教程
│   ├── API.md                    # RESTful API 手册
│   ├── MCP.md                    # MCP 工具手册
│   └── Reference/                # UI 参考图
│
├── src/                          # React 前端
│   ├── routes/                   # 路由页面（每个 ≤ 300 行）
│   ├── components/
│   │   ├── ui/                   # shadcn 基础组件
│   │   ├── layout/               # AppShell, TopBar, PrimaryNav
│   │   └── features/             # 业务组件
│   ├── hooks/                    # TanStack Query hooks
│   ├── stores/                   # Zustand 状态
│   ├── lib/                      # 纯函数工具（重点可测）
│   ├── types/                    # TypeScript 类型定义
│   └── __tests__/                # 前端测试
│
├── src-tauri/                    # Rust 后端
│   ├── Cargo.toml                # 依赖清单
│   ├── tauri.conf.json           # Tauri 配置（窗口 / 打包）
│   ├── migrations/               # SQLite 迁移
│   ├── icons/                    # 应用图标
│   └── src/
│       ├── main.rs               # 主程序入口
│       ├── lib.rs                # Tauri setup / 路由
│       ├── commands/             # Tauri IPC 命令（每个文件 ≤ 200 行）
│       ├── services/             # 业务逻辑层
│       ├── db/                   # 数据库（entities / models / migrations）
│       ├── ai/                   # AI 模块（prompts / tools / tool_runner）
│       ├── api/                  # RESTful API + MCP + Web 端路由
│       │   ├── routes/           # 7 资源路由 + health
│       │   └── mcp/              # MCP handler / protocol / error
│       ├── cli/                  # CLI 子命令（独立可执行）
│       ├── bin/vada.rs           # vada-cli 入口
│       └── utils/                # 工具（id, error, paths）
│
└── scripts/                      # 构建脚本（stage-cli.js 等）
```

***

## 文档导航

| 文档                                                          | 用途               | 受众         |
| ----------------------------------------------------------- | ---------------- | ---------- |
| **[`README.md`](README.md)**                                | 项目门面（你正在看）       | 所有人        |
| [`docs/需求文档.md`](docs/需求文档.md)                              | 原始需求、用户场景        | 产品 / 开发    |
| [`docs/PLAN.md`](docs/PLAN.md)                              | 总计划 + 决策记录 + 里程碑 | 开发 / AI 助手 |
| [`docs/TASKS.md`](docs/TASKS.md)                            | 当前任务清单 + 进度      | 开发 / AI 助手 |
| [`docs/ChangeLog.md`](docs/ChangeLog.md)                    | 变更日志（按版本）        | 用户 / 开发    |
| [`docs/AI.md`](docs/AI.md)                                  | AI 助理使用指南        | 终端用户       |
| [`docs/CLI.md`](docs/CLI.md)                                | CLI 教程           | 脚本 / 自动化   |
| [`docs/API.md`](docs/API.md)                                | RESTful API 手册   | 程序 / 集成    |
| [`docs/MCP.md`](docs/MCP.md)                                | MCP 工具手册         | AI 工具开发者   |
| **[`CLAUDE.md`](CLAUDE.md)** / **[`AGENTS.md`](AGENTS.md)** | AI 编程助手工作指南      | AI 助手      |

> **AI 助手必读**：[`CLAUDE.md`](CLAUDE.md) — 含 10 条铁律 + 工作流 + 硬约束。
> 任何对项目结构、约定、决策的疑问，先查 PLAN.md；具体任务进度查 TASKS.md；版本变更查 ChangeLog.md。

***

## 开发约定

> 完整 10 条铁律见 [`CLAUDE.md`](CLAUDE.md)。这里只列最关键的 5 条：

1. **文件驱动** — 所有决策、计划、进度必须落到文档（`PLAN.md` / `TASKS.md` / `ChangeLog.md`），不依赖聊天记忆
2. **单任务聚焦** — 一次会话只完成一个原子任务
3. **测试先行** — 任何新增函数 / 命令 / 组件必须先写测试
4. **功能解耦** — 单文件 ≤ 500 行，单函数 ≤ 50 行
5. **类型安全** — 避免 `any`、避免 `as Type` 断言；边界用 `unknown` + 守卫

### 硬约束（不可违反）

- 不引入新的重型依赖（Redux / Drizzle / ...）需要时先在 PLAN.md 记录理由
- 不破坏现有功能 — 每次改动都要保持 `pnpm tauri build` 通过
- 不删除测试 — 重构后测试仍要通过
- 锁定 **Tailwind v3**（暂不升级 v4）
- 数据库文件位置：`%AppData%\Vada\vada.db`（不再使用 `com.vada.studio`）

### 反模式（绝对禁止）

- 在聊天里说"以后再写文档"
- 一次提交 10 个文件的"大爆炸"改动
- `// TODO: 稍后实现`
- `as any` 类型断言
- 超过 100 行的函数（必须拆）
- 复制粘贴相同代码块（必须抽函数 / 抽组件）
- 生产代码中 `console.log` / `dbg!`（用 `tracing` / `tracing-subscriber`）

### 快速命令

```bash
# 前端
pnpm install                    # 安装依赖
pnpm tsc -b                     # TypeScript 检查
pnpm build                      # Vite 生产构建
pnpm test:run                   # 跑 vitest
pnpm test:coverage              # 覆盖率

# 后端
cd src-tauri
cargo check                     # 快速检查
cargo test                      # 跑测试
cargo clippy                    # lint

# 完整应用
pnpm tauri dev                  # 开发模式
pnpm tauri build                # 生产打包（生成 NSIS）
```

***

## AI 助理与反幻觉

> v2.13.3 起，Vada 实现了业界共识的**反 LLM 时间幻觉三层防御**。
> 详细设计见 [`docs/ChangeLog.md [2.13.3]`](docs/ChangeLog.md) 和 [`docs/MCP.md §4.2`](docs/MCP.md)。

**问题**：LLM 经常用训练数据时间做"今天"判断，导致用户说"中午12点吃肯德基"时被错误解析为 `2023-10-01T12:00:00+08:00`（3 年前）。

**三层防御**：

| 层                               | 机制                                                      | 适用            |
| ------------------------------- | ------------------------------------------------------- | ------------- |
| ① **System Prompt 注入**          | Vada 内部 `build_system_prompt_with_date` 每次请求拼当前日期       | Vada 自带 AI 助理 |
| ② **`get_current_time`** **工具** | 时间作为工具暴露在 `tools/list`，LLM 主动调                          | 第三方 MCP 客户端   |
| ③ **服务端软自动修正**                  | `create_task` / `update_task` 收到异常时间自动修正（保留时分秒+时区，替换日期） | 所有场景          |

> **CLI / RESTful API 不参与反幻觉**——它们的调用方是人/程序（非 LLM），时间由调用方负责。
> 仅在 LLM 路径（MCP / Vada 内部 AI）才需要 `get_current_time`。

***

## 架构决策（链接 PLAN.md）

完整决策记录见 [`docs/PLAN.md §七`](docs/PLAN.md)。这里列最关键的 3 个：

### D-009：采用 SeaORM 替换手写 SQL（2026-07-08）

项目复杂度提升后手写 SQL 维护成本激增，ORM 收益 > 引入成本。

### D-013：API 与 MCP 共端口 + 共享 Token（2026-07-24）

MCP 不占用额外端口，鉴权与 RESTful API 完全共享，避免用户管理两套凭证。

### D-012：v2.13.3 软自动修正替代硬拒绝（2026-07-24）

硬拒绝 → AI retry 浪费 round-trip + 用户体验差。软修正 + `_warning` 字段告知 AI 修正发生 → AI 下次主动调 `get_current_time` 避免出错。

***

## 路线图

| 里程碑              | 周期      | 主题                          | 状态                  |
| ---------------- | ------- | --------------------------- | ------------------- |
| M0               | W0      | 需求 / 计划 / 文档                | ✅ 100%              |
| M1               | W1      | 基础设施 + 项目管理                 | ✅ 100%              |
| M1.5             | W2      | AI 接入骨架                     | ✅ 100%              |
| M2               | W3-W4   | 任务台增强                       | ✅ 100%              |
| M3               | W5-W6   | 合同 / 收款 / 复盘 / 报告           | ✅ 100%              |
| M4               | W7-W8   | AI 深度集成 / 备份 / 通知           | 🟡 部分（备份 ✅，其余待启动）   |
| M5               | W9      | 打包优化 / Bug 修复 / 文档收尾        | 📅 待启动              |
| **M6**           | **W10** | **RESTful API（Axum 0.7）**   | **✅ 100%（v2.9.0）**  |
| **M-AI-Enhance** | **W11** | **AI 助理增强（工具调用 + 灵魂 + 记忆）** | **✅ 100%（v2.11.0）** |
| **M-MCP**        | **W12** | **MCP 服务 + 反幻觉三层防御**        | **✅ 100%（v2.13.3）** |

详细进度见 [`docs/PLAN.md §二`](docs/PLAN.md)。

***

## 贡献指南

> Vada 是个人项目，**主要维护者：T先生**。
> 欢迎提交 Issue / PR，但请遵守以下原则：

1. **先看** **[`CLAUDE.md`](CLAUDE.md)**：10 条铁律、文件 ≤ 500 行、函数 ≤ 50 行
2. **先建任务卡**：在 [`docs/TASKS.md`](docs/TASKS.md) 起草任务，按"T-编号 + 简短描述"格式
3. **测试先行**：先写测试 → 写实现 → 重构
4. **一次 PR 一个原子任务**：避免"大爆炸"合并
5. **更新文档**：完成代码后同步 `ChangeLog.md` + `TASKS.md` + `CLAUDE.md`（如涉及规则变更）
6. **中文注释 / 中文文档 / 中文 commit**：保持项目一致性
7. **不引入新重型依赖**：先在 `PLAN.md §七` 写决策记录

提交前自检：

```bash
pnpm tsc -b && pnpm build && pnpm test:run
cd src-tauri && cargo test && cargo clippy
```

***

## 许可证

本项目采用 **MIT 许可证** — 详见 [`LICENSE`](LICENSE)（如未提供请提交 PR 追加）。

***

**项目维护人**：T先生
**最后更新**：2026-12-16（v2.39.0）
**AI 助手约定**：见 [`CLAUDE.md`](CLAUDE.md) / [`AGENTS.md`](AGENTS.md)
