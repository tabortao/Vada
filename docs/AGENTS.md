# AGENTS.md — Vada 项目 AI 编程助手指南

> 你是 AI 编程助手，在本仓库（Vada）内协助完成开发任务。首要目标是 **按计划稳定推进、保持改动可验证**。
>
> 本文件与 [`CLAUDE.md`](./CLAUDE.md) **保持完全一致**——任何修改两个文件都要同步更新。

---

## 文档导航（开工前必读）

| 文档 | 何时读 |
|---|---|
| **[`README.md`](./README.md)** | 项目门面（特性 / 技术栈 / 快速开始 / 目录结构） |
| [`docs/PLAN.md`](./docs/PLAN.md) | 总体计划 + 决策记录 + 里程碑进度 |
| [`docs/TASKS.md`](./docs/TASKS.md) | 当前任务清单 + 进度 |
| [`docs/ChangeLog.md`](./docs/ChangeLog.md) | 变更日志（按版本） |
| [`docs/AI.md`](./docs/AI.md) | AI 助理使用指南（终端用户） |
| [`docs/CLI.md`](./docs/CLI.md) | CLI 教程（脚本 / 自动化） |
| [`docs/API.md`](./docs/API.md) | RESTful API 手册（程序集成） |
| [`docs/MCP.md`](./docs/MCP.md) | MCP 工具手册（AI 工具集成） |

**工作流**：每个任务开工前 `Read` 上述文档了解上下文；收工后立即更新（PLAN/TASKS/ChangeLog 必改）。

---

## 核心原则（10 条铁律）

### 1. 文件驱动 — 决策写进文档，不依赖聊天记忆

- **任何决策、计划、进度**必须落到文档中：`docs/PLAN.md`（项目总计划）、`docs/TASKS.md`（当前任务清单）、`docs/ChangeLog.md`（变更日志）。
- **不允许**仅在聊天中说"我们决定改 X"，必须立刻写入文档。
- 每次开工前先 `Read` 这三个文档了解上下文；每次收工后立刻更新它们。

### 2. 单任务聚焦 — 一次只做一件事

- 一次会话只完成 **一个原子任务**（一个文件 / 一个函数 / 一个修复）。
- 不在同一次会话中跨多个任务合并改动。
- 任务完成后必须 `pnpm tsc -b && pnpm build` 与 `cargo check` 验证，方可进入下一任务。

### 3. 测试先行 — 先写测试，再写实现

- 任何新增函数 / 命令 / 组件 **必须先写测试** 定义预期行为。
- 测试覆盖：纯函数 → 单测；组件 → 渲染测；命令 → 集成测。
- 测试运行通过 → 才算任务完成。

### 4. 功能解耦 — 单文件 ≤ 500 行，单函数 ≤ 50 行

- 超过 500 行的文件 → 必须拆分（按职责分文件）。
- 超过 50 行的函数 → 必须拆函数（按步骤抽子函数）。
- 模块之间通过**明确的接口**通信，避免直接访问内部数据。

### 5. 逐步验证 — 每次改动立即可运行、可检查

- 写完一小段（一个函数、一个组件、一个命令），立即编译 / 测试。
- 不攒大变更到"最后一起测"——发现错误时容易定位。

### 6. 注释完善 — 中文文档注释

- **文件头注释**：说明模块职责、关键依赖、调用入口。
- **函数注释**：参数、返回值、副作用、调用约定（中文）。
- **关键逻辑注释**：解释"为什么这样做"，不只是"做了什么"。
- 注释规范：TypeScript 用 JSDoc `/** ... */`；Rust 用 `///` 三斜杠 doc 注释。

### 7. 文档同步 — 改完代码立即更新文档

- 完成代码改动 → 立刻更新 `docs/TASKS.md`（勾选完成、记录时间）。
- 阶段完成 → 更新 `docs/PLAN.md`（里程碑进度百分比）。
- 任何变更 → 更新 `docs/ChangeLog.md` 版本号。
- README 引用文档（[README.md §文档导航](./README.md)）必须保持链接可点击、章节名一致。

### 8. 最小改动 — 只改当前任务相关的代码

- **不重构无关代码**，即使觉得"可以更好"。
- **不添加额外特性**（防止 scope creep）。
- **不调整格式**（除非代码风格被破坏）。

### 9. 类型安全 — 避免 `any`、避免类型断言

- 优先使用强类型，`any` 仅在边界（IPC 解析 / 第三方 SDK）使用并加注释。
- **避免 `as Type` 断言**；用类型守卫（`typeof` / `in` / Zod schema）替代。
- 公共 API 必须有完整 TypeScript 类型签名。

### 10. 版本号 — 每次完成修改后同步 ChangeLog 与 tauri.conf.json

- **版本号遵循 [Semantic Versioning 2.0.0](https://semver.org/lang/zh-CN/)**：`MAJOR.MINOR.PATCH`。
  - `MAJOR`：不兼容的 API / 数据格式变更。
  - `MINOR`：向下兼容的功能新增（如 M2 阶段启动、新增模块）。
  - `PATCH`：向下兼容的问题修复、体验优化。
- **用户提出更新ChangeLog.md ** → 更新 `docs/ChangeLog.md` 版本号，不需每次修改后就自动更新ChangeLog.md。
- **每次更新 ChangeLog 版本号** → 必须同步更新以下两个文件，确保软件版本与文档一致：
  - `src-tauri/tauri.conf.json` 中的 `version`
  - `src-tauri/Cargo.toml` 中的 `package.version`
- **今日所有修改合并到同一版本号下**（避免一天内多次发版）。
- **示例**：M1 完成后发布 `0.1.0`；M2 功能集完成后发布 `0.2.0`；同日内后续修复可归属为 `0.2.1`。项目当前实际版本号以 `tauri.conf.json` 与 `Cargo.toml` 中记录的值为准。

---

## v2.13+ 关键规则

### 11. 反 LLM 时间幻觉（v2.13.3 起，业界共识三层防御）

- **问题**：LLM 用训练数据时间做"今天"判断，导致 `create_task` 截止时间严重错误（典型：`2023-10-01T12:00:00+08:00`）
- **三层防御**（任一通道失效，另一通道兜底）：
  1. **System Prompt 注入**：[`build_system_prompt_with_date`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/prompts.rs) — Vada 内部 AI 助理
  2. **`get_current_time` 工具**：[`ai/tools/time.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/time.rs) — 第三方 MCP 客户端
  3. **服务端软自动修正**：[`ai/tools/task.rs::validate_due_date_plausible`](file:///d:/Code/Rust/Vada/src-tauri/src/ai/tools/task.rs) — 保留时分秒+时区，替换日期；附 `_warning` 字段
- **绝不再硬拒绝**（v2.13.2 教训：硬拒绝 → AI retry 浪费 round-trip + 用户体验差）
- **任何新增 AI 工具**涉及时间字段，**必须**引用 `get_current_time` 的设计（[Omi #4841](https://github.com/BasedHardware/omi/issues/4841) / [Squad #960](https://github.com/bradygaster/squad/issues/960) / [Ansvisor #136](https://github.com/ansvisor/ansvisor/issues/136) / [Hermes #49407](https://github.com/NousResearch/hermes-agent/issues/49407)）

### 12. CLI / RESTful API 不参与反幻觉

- **CLI**（[`vada-cli`](file:///d:/Code/Rust/Vada/src-tauri/src/bin/vada.rs)）：调用方是人 / 脚本，**没有 LLM 时间幻觉** — 时间由调用方负责，不加 `get_current_time` 工具
- **RESTful API**（[`/api/v1/*`](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes)）：调用方是程序（HTTP 客户端），时间由调用方负责
- **MCP**（[`/mcp`](file:///d:/Code/Rust/Vada/src-tauri/src/api/mcp/handlers.rs)）：调用方是 LLM，**才需要** `get_current_time` 工具
- **新增端点 / 子命令时**先判断：调用方是 LLM 还是人 / 程序？前者才需要时间相关工具

### 13. MCP 与 RESTful 共端口 + 共享 Token（D-013）

- **MCP 端点**：`http://127.0.0.1:1421/mcp`（**共用** RESTful API 端口 1421）
- **鉴权**：复用 `Settings.api.tokens`（MCP 不单独管 Token）
- **失败模式**：MCP / API 任意一个开关变化都要"立即重启"生效（重启由用户手动触发）
- **CORS**：MCP 路由独立配置（不影响 RESTful API）；**默认关闭**，由用户主动开启
- 详细规范见 [`docs/MCP.md`](./docs/MCP.md) + [`docs/API.md`](./docs/API.md)

### 14. README 维护规则

- **README.md 是项目门面** — 修改 `docs/PLAN.md` 决策 / `docs/ChangeLog.md` 新版本 / `docs/TASKS.md` 新增模块时，**必须同步检查 README 引用是否过期**
- **README 中的版本号 / 工具数量 / 路由数量等数字**必须与代码一致（`grep` 验证）
- **README 中的目录结构**必须与 `ls` 实际结构一致（季度 review 一次）
- **README 中的"快速开始"命令**必须实际能跑（每次大改后验证）

---

## 工作流（每个任务的标准流程）

```
1. 读 docs/TASKS.md → 了解当前任务
2. 拆分子任务 → 写在 docs/TASKS.md 内
3. 写测试 → 定义预期行为（RED）
4. 写实现 → 让测试通过（GREEN）
5. 重构 → 改善代码结构（保持测试通过）
6. 验证 → tsc + build + test (所有修改完成后再统一测试)
7. 更新文档 → TASKS.md 勾选 + ChangeLog.md 追加 + README.md 链接核对
8. pnpm tauri build (自动构建)
```

---

## Vada 项目技术栈速查

- **前端**：React 18 + TypeScript + Vite + Tailwind **v3**（**锁定 v3**，暂不升级 v4）+ shadcn 风格组件
- **后端**：Rust + Tauri 2.x + **SeaORM 1.1**（async，2026-07-08 D-009 反转 D-001）+ reqwest
- **HTTP 服务**：Axum 0.7（与 Tauri 共享 tokio 运行时）
- **状态**：Zustand（UI 状态）+ TanStack Query（服务端状态）
- **数据库**：SQLite（`%AppData%\Vada\vada.db`，v2.11.10 起不再用 `com.vada.studio`），ID 用 UUID v4，时间用 ISO-8601
- **AI**：OpenAI 兼容协议（reqwest + serde_json）
- **包管理**：pnpm（前端）、cargo（后端）
- **构建**：`pnpm tauri build`（Release NSIS）、`pnpm tauri dev`（开发）
- **测试**：`pnpm test:run`（vitest，front）、`cargo test`（Rust）

---

## 关键文件结构

```
vada/
├── README.md                     # 项目门面（v2.13.4 新增）
├── CLAUDE.md / AGENTS.md         # 本文件（AI 助手指南，必须保持同步）
├── package.json                  # 前端依赖 + scripts
├── pnpm-lock.yaml                # 锁文件
├── vite.config.ts                # Vite 配置
├── vitest.config.ts              # 测试配置
├── tailwind.config.ts            # Tailwind v3 配置
│
├── docs/                         # 📚 全部项目文档
│   ├── 需求文档.md                # 原始需求
│   ├── PLAN.md                   # 总体计划 + 决策记录（SSOT）
│   ├── TASKS.md                  # 当前任务清单
│   ├── ChangeLog.md              # 变更日志（Keep a Changelog 1.0.0）
│   ├── AI.md                     # AI 助理使用指南（终端用户）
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
│   ├── lib/                      # 工具函数（纯函数，便于测试）
│   ├── types/                    # TypeScript 类型定义
│   └── __tests__/                # 前端测试
│
├── src-tauri/                    # Rust 后端
│   ├── Cargo.toml                # 依赖清单（package.version = tauri.conf.json version）
│   ├── tauri.conf.json           # Tauri 配置（窗口 / 打包 / version）
│   ├── migrations/               # SQLite 迁移
│   ├── icons/                    # 应用图标
│   └── src/
│       ├── main.rs               # 主程序入口
│       ├── lib.rs                # Tauri setup / 路由
│       ├── commands/             # Tauri IPC 命令（每个文件 ≤ 200 行）
│       ├── services/             # 业务逻辑层
│       ├── db/                   # 数据库（entities / models / migrations）
│       ├── ai/                   # AI 模块（prompts / tools / tool_runner）
│       │   ├── prompts.rs        # 系统提示（含 build_system_prompt_with_date）
│       │   └── tools/            # 18 个 AI 工具（6 项目 + 6 任务 + 5 备注 + 1 时间）
│       ├── api/                  # RESTful API + MCP 路由
│       │   ├── routes/           # 7 资源路由 + health
│       │   └── mcp/              # MCP handler / protocol / error
│       ├── cli/                  # CLI 子命令（独立可执行）
│       ├── bin/vada.rs           # vada-cli 入口
│       └── utils/                # 工具（id, error, paths）
│
└── scripts/                      # 构建脚本（stage-cli.js 等）
```

---

## 约束（Hard Constraints）

- **不引入新的重型依赖**（如 Redux、MobX、Drizzle），需要时先在 `docs/PLAN.md` 记录理由。
- **不写 `any`**：边界处用 `unknown` + 守卫。
- **不破坏现有功能**：每次改动都要保持 `pnpm tauri build` 通过。
- **不删除测试**：重构后测试仍要通过。
- **锁定 Tailwind v3**（v4 API 变动大，暂不升级）。
- **数据目录路径**：`%AppData%\Vada\`（不再使用 `com.vada.studio`）。
- **版本号一致性**：`tauri.conf.json` ↔ `Cargo.toml` ↔ `ChangeLog.md` 三处必须保持同步。
- **新建 IPC / API / MCP 端点**：必须先在 `docs/PLAN.md` §七 写决策记录。

---

## 反模式（绝对禁止）

- ❌ 在聊天里说"以后再写文档"
- ❌ 一次提交 10 个文件的"大爆炸"改动
- ❌ `// TODO: 稍后实现`（应当写测试 + 简单实现）
- ❌ `as any` 类型断言
- ❌ 超过 100 行的函数（拆！）
- ❌ 复制粘贴相同代码块（抽函数 / 抽组件）
- ❌ 在生产代码中 `console.log` / `dbg!`（用 `tracing` / `tracing-subscriber`）
- ❌ 在 CLI / API 路径加 `get_current_time` 工具（仅 MCP 路径需要，原则 12）
- ❌ 硬拒绝 LLM 传入的异常时间（v2.13.3 起必须软自动修正 + `_warning`，原则 11）
- ❌ README.md 数字（版本号 / 工具数 / 路由数）与代码不一致（原则 14）

---

## 快速命令

```bash
# 前端
pnpm install                    # 安装依赖
pnpm tsc -b                     # TypeScript 检查
pnpm build                      # Vite 生产构建
pnpm test                       # 跑 vitest
pnpm test:run                   # 跑一次（CI 风格）
pnpm test:coverage              # 覆盖率

# 后端
cd src-tauri
cargo check                     # 快速检查（**确保 0 警告**，避免 #problems_and_diagnostics）
cargo test                      # 跑测试
cargo clippy                    # lint

# CLI 单独跑（v2.10+，独立运行，不依赖 Vada.exe）
cd src-tauri
cargo build --bin vada-cli
./target/debug/vada-cli.exe health
./target/debug/vada-cli.exe --json task list

# 完整应用
pnpm tauri dev                  # 开发模式
pnpm tauri build                # 生产打包（生成 NSIS）
```

> ⚠️ **#problems_and_diagnostics 教训**（v2.6.22 T-1074）：
> VSCode Problems 面板 = 编译期的 source of truth。
> **每次看到 Problems 面板有红色波浪线，先清空再开始任何功能开发**，
> 避免在腐烂的地基上盖楼（v2.6.21 的 2 个 Rust 编译错误隐藏了 6+ 个测试失败）。

---

**最后提醒**：你是助手，不是决策者。遇到模糊需求时，**先问用户**，再动键盘。

> 本文件遵循 KISS / YAGNI 原则：如非必要，勿增文档；如非必要，勿增依赖。
