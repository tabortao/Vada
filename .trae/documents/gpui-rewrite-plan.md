# Vada GPUI 重写分支计划（feature/gpui）

> 任务：创建 `feature/gpui` 分支，用 GPUI 替代 Tauri+React 重写 UI。
> 策略（用户已确认）：**MVP 先行 + Cargo workspace 化 + 系统集成逐步补齐**。
> 本文为执行蓝本，执行者按阶段顺序推进，不引入计划外改动。

---

## 1. 探索结论（Phase 1 事实）

| 事实 | 数据 |
|---|---|
| 当前分支 | `main` @ `11d46b4`（v2.28.5），工作区干净 |
| React 前端规模 | 306 个 ts/tsx（12+ 路由页面、100+ 业务组件、70 测试）— 本次不动 |
| `services/`（21 文件） | **零 Tauri 依赖**，可整体复用 |
| `db/`（entities 19 + models 18 + migrations） | 零 Tauri 依赖 |
| `backup/`（mod/restore/zipper） | 零 Tauri 依赖 |
| `utils/`（7 文件） | 仅 `paths.rs` 依赖 `AppHandle`（读 settings 判定数据目录） |
| `ai/` | 耦合点：`tools/mod.rs` ToolContext.app（L45）、`tool_runner.rs`（L160/L495）、`tools/{task,project,project_note}.rs` 的 `tauri::Emitter`、`openai_compat.rs` L273 `tauri::async_runtime::spawn` |
| `api/`（19 文件，Axum REST + MCP） | 耦合点：`state.rs` `ApiState.app: AppHandle` + 7 个 routes 文件的 emit |
| `commands/`（27 文件） | 纯 IPC 适配层，保留在 Tauri 壳 |
| `cli/` + `bin/vada.rs` | 零 Tauri 依赖（HTTP 调本地 API），不动 |
| 初始化流程（lib.rs L188-306） | logger → resolve_data_dir → pending restore → init_pool → migrations → init_sea → settings bootstrap → AppState → 后台任务（SOUL/技能/API server/reminder/快捷键） |

**GPUI 生态现状（2026-10 检索）**：
- crates.io 官方 `gpui`（zed-industries）：pre-1.0，README 仅声明 macOS/Linux（发布滞后）
- Zed 仓库 master 的 gpui：已支持 Windows 10+（Zed Windows 版在用）
- **选型：`gpui`（git 依赖 zed-industries/zed）+ `gpui-component`（git 依赖 longbridge/gpui-component，2026-10 活跃，提供 Button/Input/List/Table/Modal 等组件，Win10+ 有官方文档与 `script/install-window.ps1`）**

---

## 2. 目标架构

```
vada/（根 Cargo.toml = workspace，workspace.package.version = "2.28.5"）
├── crates/
│   ├── vada-core/          # 业务核心：services + db + utils + backup + ai
│   │   └── src/            #   零 UI 框架依赖；新增 event_sink.rs、runtime.rs
│   ├── vada-api/           # Axum RESTful + MCP（EventSink 注入，替代 AppHandle）
│   └── vada-gpui/          # 新桌面应用 bin（GPUI UI，MVP 页面）
└── src-tauri/              # Tauri 壳（保留）：commands/plugins/lib.rs/bin，依赖 core+api
```

依赖方向：`vada-gpui → vada-core / vada-api`；`src-tauri → vada-core / vada-api`。
UI 与业务通过**直接函数调用**交互（无 IPC），API/MCP 服务嵌入同一进程的 tokio 运行时。

---

## 3. 实施步骤（按序执行，每阶段末跑验证关卡）

### 阶段 1：创建分支
1. `git checkout -b feature/gpui`（基于 main @ 11d46b4）
2. 之后所有工作均在此分支；**不执行任何 git commit**（用户规则：不自动提交）

### 阶段 2：Tauri 依赖解耦（在 src-tauri 内原地改，结构先不动）

**2.1 新增 `src/utils/event_sink.rs`**（后续随 utils 移入 vada-core）：
```rust
/// UI 事件通知抽象：解耦业务层与具体 UI 框架（Tauri AppHandle / GPUI Entity）。
/// 语义：写操作发生后，由实现方通知 UI 层刷新（Tauri: emit task:updated 等）。
pub trait EventSink: Send + Sync {
    fn emit(&self, event: &str, payload: serde_json::Value);
}
```
- Tauri 实现 `TauriEventSink(AppHandle)` 放 src-tauri（lib.rs 或 commands 层），内部 `app.emit(event, payload)`
- 需测试：mock EventSink 验证调用语义（先写测试再实现，铁律 3）

**2.2 新增 `src/utils/runtime.rs` → `VadaRuntime`**（封装 `tokio::Runtime`，`Arc` 共享）：
- 提供 `spawn(fut)` / `block_on(fut)` / `handle()`
- 替换方案：业务层所有 `tauri::async_runtime::{spawn,block_on}` → `VadaRuntime` 方法；SeaORM 连接、axum server、后台轮询全部挂载同一 VadaRuntime（避免 sqlx-sqlite 跨 tokio runtime 的已知坑）
- 初始化处（lib.rs setup）：构建全局 VadaRuntime 注入 AppState；Tauri 侧自身 `tauri::async_runtime` 不再承载业务异步

**2.3 解耦 ai 模块**：
- `tools/mod.rs` + `tool_runner.rs`：`ToolContext { app: AppHandle }` → `ToolContext { sink: Arc<dyn EventSink> }`；相应 `new()` 签名同步修改
- `tools/task.rs / project.rs / project_note.rs`：`use tauri::Emitter` + `ctx.app.emit(...)` → `ctx.sink.emit(...)`
- `openai_compat.rs` L273：`tauri::async_runtime::spawn` → 通过 VadaRuntime（把 runtime handle 传参或提为字段）
- 修正受影响的单测（dev-deps 中 `tauri::test::mock_builder` 相关测试改为构造 mock EventSink，Cargo.toml dev-dependencies 里 `tauri test` feature 可移除）

**2.4 解耦 api 模块**：
- `api/state.rs`：`pub app: AppHandle` → `pub sink: Arc<dyn EventSink>`；7 个 routes 的 emit 调用同步替换

**2.5 解耦 `utils/paths.rs`**：
- 抽纯函数 `resolve_data_dir_from(settings) -> Result<PathBuf>`（`dirs::data_dir()` + settings 自定义路径逻辑，v2.11.10 起固定 `%AppData%\Vada\`）
- Tauri 层 wrapper 保留原签名（内部从 state 取 settings 后调纯函数）

**验证关卡 A**：`cargo check`（0 警告）→ `cargo test` 全绿 → `pnpm tsc -b && pnpm build` → `pnpm tauri build` 通过（Tauri 版行为无损）

### 阶段 3：Workspace 化

3.1 新建根 `Cargo.toml`：
```toml
[workspace]
members = ["src-tauri", "crates/vada-core", "crates/vada-api", "crates/vada-gpui"]
resolver = "2"

[workspace.package]
version = "2.28.5"   # 继承当前版本，src-tauri/Cargo.toml 改为 version.workspace = true
```
- 注意：`src-tauri/tauri.conf.json` 的 version 与 ChangeLog 的 2.28.5 保持不动（分支不 release）

3.2 `git mv src-tauri/src/{services,db,utils,backup,ai} crates/vada-core/src/`；`git mv src-tauri/src/api crates/vada-api/src/`
- 各 crate 的 `lib.rs`：`pub mod services; pub mod db; ...`（vada-core）；`pub mod routes; pub mod mcp; ...`（vada-api，依赖 vada-core）

3.3 `src-tauri` 瘦身为壳：保留 `main.rs / lib.rs / commands/ / plugins/ / cli/ / bin/vada.rs`
- 全局 import 替换规则：
  - `crate::services` → `vada_core::services`（db/utils/ai/backup 同理）
  - `crate::api` → `vada_api`
- lib.rs 删除对应 `mod` 声明，改 `use vada_core::...`；AppState 字段类型不变（类型本身来自 vada-core）

3.4 依赖分配：
- `vada-core/Cargo.toml`：sea-orm、rusqlite、r2d2、r2d2_sqlite、reqwest、futures、tokio、tokio-util、serde、uuid、time、chrono、anyhow、thiserror、tracing*、once_cell、dirs、zip、windows（cfg）
- `vada-api/Cargo.toml`：axum、tower、tower-http + vada-core
- `src-tauri/Cargo.toml`：tauri 系 + 插件 + vada-core、vada-api（保持 `default-run = "vada"` 与 bin 定义）

**验证关卡 B**：`cargo check --workspace`（0 警告）→ `cargo test --workspace` → `pnpm tsc -b && pnpm build` → `pnpm tauri build` → CLI 冒烟：`cargo build --bin vada-cli && ./target/debug/vada-cli.exe health`

### 阶段 4：GPUI 骨架（crates/vada-gpui）

4.1 **获取配对 rev**：WebFetch `https://longbridge.github.io/gpui-component/zh-CN/docs/installation`，取当前文档给出的 `gpui`（zed 仓库）与 `gpui-component` 的匹配 rev，写入 `crates/vada-gpui/Cargo.toml`（git + rev 锁定，两者必须配对）。若文档要求 Windows 工具链，先运行其 `install-window.ps1` 说明的依赖核对（用户已有 MSVC 工具链，预期只需新增少许组件）。

4.2 空窗口跑通：
```toml
# crates/vada-gpui/Cargo.toml 核心
[dependencies]
gpui = { git = "https://github.com/zed-industries/zed", rev = "<文档配对 rev>" }
gpui-component = { git = "https://github.com/longbridge/gpui-component", rev = "<配对 rev>" }
vada-core = { path = "../vada-core" }
vada-api  = { path = "../vada-api" }
```
- `main.rs`（≤150 行）：tracing 初始化 → VadaRuntime 构建 → 数据目录/DB/迁移/SeaORM/settings bootstrap（复刻 lib.rs setup 顺序，全部走 VadaRuntime）→ 构建 GPUI `AppContext`（含 service 集合 + `GpuiEventSink`，初期实现为 tracing 记录的 no-op）→ `gpui::Application::new().run(...)`
- 窗口 1200x800，系统默认标题栏（MVP 不做自定义标题栏），Root 组件用 gpui-component 的 `Root` 包裹
- 验证点：**中文字体渲染 + 中文输入（IME）**——放一个 `TextInput`，手动输入中文确认候选框/提交正常。**IME 不可用即在此停下升级风险**（见 §6 风险 1），不继续铺页面

4.3 AppShell 布局（GPUI 版，新建文件全部中文注释、单文件 ≤500 行）：
- `shell/shell.rs`：整体布局（左侧 200px 导航 + 主区域）
- `shell/nav.rs`：导航项（项目 / 任务 / 日历 / 报告 / AI 助理 / 复盘 / 设置），点击切换 `ActivePage` 状态
- `pages/placeholder.rs`：未实现页统一占位「GPUI 版开发中」
- 首验证：窗口渲染布局、导航可切换、日历/报告/AI/复盘/设置显示占位

**验证关卡 C**：`cargo run -p vada-gpui` 手动验证：窗口、中文显示/输入、导航切换；`cargo check --workspace` 0 警告

### 阶段 5：MVP 页面（读写真实 vada.db）

5.1 `pages/projects.rs`（项目列表）：
- 读：`project_service` 列表方法（执行时读 `services/project_service.rs` 公开签名直接调用）
- 写：新建（名称 + 简介表单，gpui-component Modal）、编辑、删除（确认弹窗）
- 渲染：列表/卡片显示名称、阶段、进度、截止日期（对照 React 版 Projects.tsx 的核心列）

5.2 `pages/tasks.rs`（任务台）：
- 任务列表（标题/状态/优先级/截止）、按 5 标准状态筛选、新建、勾选完成、删除
- 复杂的组件（子任务、番茄钟、看板视图）不进 MVP

5.3 数据刷新机制：
- 模式（已定）：页面 Entity `cx.spawn` 内 `VadaRuntime.block_on(service_call)` → `ctx.notify()`；写操作完成后刷新列表
- `GpuiEventSink` 升级：写操作后触发对应页面 Entity 刷新（简单全局通知即可，MVP 不做精细订阅）

5.4 MVP 功能完整性检查：对照 React 版钩子 `useProjects` / `useTasks` 的 CRUD 覆盖项逐一核对无缺漏。

**验证关卡 D**：`cargo run -p vada-gpui` 手动验证项目/任务 CRUD 全链路（真实 DB）；重启应用数据持久；`pnpm tauri build` 仍通过（main 线无损）；`cargo test --workspace` 全绿

### 阶段 6：文档同步（铁律 1/7）
- `docs/PLAN.md` §七：新增决策记录（编号 = 现有最大 D-0xx 顺延，执行时 grep 确认）：**采用 GPUI 替代 Tauri（分支策略 / rev 锁定 / EventSink 解耦 / VadaRuntime 决策 / MVP 范围）**；§二 增补 GPUI 分支里程碑
- `docs/TASKS.md`：新增任务卡（T-编号顺延），勾选完成项 + 时间
- `docs/ChangeLog.md`：在 `[Unreleased]` 段记录本次改动（分支不 release，**不 bump 版本号**；未来 GPUI 版可日用时再按 SemVer 发 3.0.0-alpha.1，MAJOR = UI 架构变更）
- README 不改（分支未合入主线，main 门面保持 Tauri 描述真实）

---

## 4. 关键技术决策（预备写入 PLAN.md）

| # | 决策 | 理由 |
|---|---|---|
| D-A | 用 `gpui`(zed git rev) + `gpui-component`，不用 crates.io 滞后版 | crates.io 官方版不支持 Windows；longbridge 生态 Win10+ 有文档、组件齐、活跃（2026-10） |
| D-B | 先解耦后移动：EventSink/VadaRuntime 在 src-tauri 内落地并全绿后再 workspace 化 | 每步可验证、可回退，避免"移动+改逻辑"二合一的大爆炸改动 |
| D-C | 业务异步统一挂载 VadaRuntime（自有 tokio Runtime），不再用 tauri::async_runtime | 让 GPUI 版与 Tauri 版共用同一运行时抽象；规避 sqlx-sqlite 跨 runtime 的坑 |
| D-E | IPC 层（commands）在 GPUI 版自然消失，UI 直调 services | 架构简化（无序列化开销）；services 已零 UI 依赖，成本为零 |
| D-F | 版本策略：分支不 release，workspace.package.version=2.28.5 继承 | 保证 tauri.conf.json ↔ Cargo.toml ↔ ChangeLog 三处一致（铁律 10）；GPUI 可日用时发 3.0.0-alpha.1 |

---

## 5. 风险与应对

| 风险 | 等级 | 应对 |
|---|---|---|
| Windows 中文 IME 缺陷（GPUI 独立应用） | 高 | 阶段 4.2 第一验证点；不可用 → 记录到 PLAN.md，尝试 `open-gpui`（Windows 后端 fork）或提上游 issue；双轨策略止损（main 的 Tauri 版不受任何影响） |
| gpui pre-1.0 破坏性变更 | 中 | rev 锁定；升级作为独立任务，不与功能开发混做 |
| zed git 依赖树大，首次编译 5-15 分钟；可能与 crates.io 依赖产生双版本 | 中 | 预期管理；双版本通常可共存，若编译冲突用 `cargo update -p` 精确对齐 |
| workspace 化 import 替换量大（crate:: → vada_core::） | 低 | 分批移动 + 每批 `cargo check`；git mv 保历史 |
| sqlx 跨 runtime 行为 | 中 | D-C：所有 DB/axum/后台任务统一挂 VadaRuntime |
| MVP 后功能缺口（日历/报告/AI/悬浮球/系统集成） | 低 | 双轨并行：分支开发期间用户继续用 main 版（v2.28.5+），无功能损失 |

---

## 6. 每阶段验证清单（关卡不通过不进下一阶段）

```powershell
# Rust（关卡 A/B/C/D 通用）
cargo check --workspace          # 必须 0 警告（#problems_and_diagnostics 教训）
cargo test --workspace           # 全绿
# 前端（React 版不动，阶段 2/3 需确认无损）
pnpm tsc -b && pnpm build
# Tauri 版无损（阶段 2/3/5 末尾）
pnpm tauri build
# GPUI（阶段 4/5）
cargo run -p vada-gpui           # 手动：窗口/中文 IME/导航/项目/任务 CRUD
```

---

## 7. 明确不做（防止 scope creep）

- 不动 React 前端（`src/`）任何文件、不删前端测试
- 不做 GPUI 版的：日历、报告、复盘、AI 助理页、设置页、系统集成（托盘/全局快捷键/通知/自启动/单实例/悬浮球/快捷录入/剪贴板）——均列为后续批次（用户已确认"逐步补齐"）
- 不做自定义标题栏、不做主题系统（先用 gpui-component 默认）
- 不自动 git commit、不 push、不动 main 分支
- 不引入 HTML/webview 混合方案

## 8. MVP 完成标准（Definition of Done）

1. `feature/gpui` 分支上 workspace 三 crate（core/api/gpui）编译 0 警告、测试全绿
2. `cargo run -p vada-gpui`：主窗口 + 导航 + 项目列表 CRUD + 任务台 CRUD，读写真实 `%AppData%\Vada\vada.db`
3. 中文字体渲染与 IME 输入正常
4. main 发版线无损：`pnpm tauri build` 通过，版本号三处一致（2.28.5）
5. PLAN.md / TASKS.md / ChangeLog.md 已同步更新
