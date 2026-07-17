# CLAUDE.md — Vada 项目 AI 编程助手指南

> 你是 AI 编程助手，在本仓库（Vada）内协助完成开发任务。首要目标是 **按计划稳定推进、保持改动可验证**。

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

## 工作流（每个任务的标准流程）

```
1. 读 docs/TASKS.md → 了解当前任务
2. 拆分子任务 → 写在 docs/TASKS.md 内
3. 写测试 → 定义预期行为（RED）
4. 写实现 → 让测试通过（GREEN）
5. 重构 → 改善代码结构（保持测试通过）
6. 验证 → tsc + build + test (所有修改完成后再统一测试)
7. 更新文档 → TASKS.md 勾选
8. pnpm tauri build (自动构建)
```

---

## Vada 项目技术栈速查

- **前端**：React 18 + TypeScript + Vite + Tailwind v3 + shadcn 风格组件
- **后端**：Rust + Tauri 2.x + rusqlite + r2d2 + reqwest
- **状态**：Zustand（UI 状态）+ TanStack Query（服务端状态）
- **数据库**：SQLite（`D:\VadaData\vada.db`），ID 用 UUID v4，时间用 ISO-8601
- **AI**：OpenAI 兼容协议（reqwest + serde_json）
- **包管理**：pnpm（前端）、cargo（后端）
- **构建**：`pnpm tauri build`（Release NSIS）、`pnpm tauri dev`（开发）
- **测试**：`pnpm test`（vitest，front）、`cargo test`（Rust）

---

## 关键文件结构

```
vada/
├── docs/                        # 项目文档
│   ├── 需求文档.md              # 原始需求
│   ├── PLAN.md                  # 总体计划（本文件同级）
│   ├── TASKS.md                 # 当前任务清单
│   ├── ChangeLog.md             # 变更日志
│   └── Reference/               # UI 参考图
├── src/                         # React 前端
│   ├── routes/                  # 路由页面（每个 ≤ 300 行）
│   ├── components/
│   │   ├── ui/                  # shadcn 基础组件
│   │   ├── layout/              # AppShell, TopBar, etc.
│   │   └── features/            # 业务组件
│   ├── hooks/                   # TanStack Query hooks
│   ├── stores/                  # Zustand 状态
│   ├── lib/                     # 工具函数（纯函数，便于测试）
│   └── types/                   # TypeScript 类型定义
├── src-tauri/                   # Rust 后端
│   └── src/
│       ├── commands/            # Tauri IPC 命令（每个文件 ≤ 200 行）
│       ├── services/            # 业务逻辑层
│       ├── db/                  # 数据库
│       ├── ai/                  # AI 模块
│       └── utils/               # 工具（id, error, paths）
└── CLAUDE.md                    # 本文件
```

---

## 约束（Hard Constraints）

- **不引入新的重型依赖**（如 Redux、MobX、Drizzle），需要时先在 `docs/PLAN.md` 记录理由。
- **不写 `any`**：边界处用 `unknown` + 守卫。
- **不破坏现有功能**：每次改动都要保持 `pnpm tauri build` 通过。
- **不删除测试**：重构后测试仍要通过。

---

## 反模式（绝对禁止）

- ❌ 在聊天里说"以后再写文档"
- ❌ 一次提交 10 个文件的"大爆炸"改动
- ❌ `// TODO: 稍后实现`（应当写测试 + 简单实现）
- ❌ `as any` 类型断言
- ❌ 超过 100 行的函数（拆！）
- ❌ 复制粘贴相同代码块（抽函数 / 抽组件）
- ❌ 在生产代码中 `console.log` / `dbg!`（用 `tracing` / `tracing-subscriber`）

---

## 快速命令

```bash
# 前端
pnpm install                    # 安装依赖
pnpm tsc -b                     # TypeScript 检查
pnpm build                      # Vite 生产构建
pnpm test                       # 跑 vitest
pnpm test --coverage            # 覆盖率

# 后端
cd src-tauri
cargo check                     # 快速检查
cargo test                      # 跑测试
cargo clippy                    # lint

# 完整应用
pnpm tauri dev                  # 开发模式
pnpm tauri build                # 生产打包（生成 NSIS）
```

---

**最后提醒**：你是助手，不是决策者。遇到模糊需求时，**先问用户**，再动键盘。

> 本文件遵循 KISS / YAGNI 原则：如非必要，勿增文档；如非必要，勿增依赖。
