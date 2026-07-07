# 变更日志（ChangeLog）

本项目所有显著变更均记录于此文件。格式遵循 [Keep a Changelog 1.0.0](https://keepachangelog.com/zh-CN/1.0.0/)，
本项目版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

> 每日所有修改合并到一个版本号下；版本号一旦发布便不再修改。

---

## [Unreleased]

### 计划中
- M2-B：focus_sessions IPC + 番茄钟组件
- M2-C：能量记录组件
- M2-D：attachments IPC + 拖拽上传
- M3：合同 / 收款 / 复盘 / 报告
- M4：AI 深度集成 / 自动备份 / 通知与调度
- M5：打包优化 / Bug 修复 / 文档收尾

---

## [0.5.0] - 2026-07-08

### 重大变更（Changed）
- **projects 模块迁移到 SeaORM async API（T-009b）**
  - `services/project_service.rs` 由同步 `rusqlite` 全部重写为 `async fn` + `sea_orm`
  - `commands/project.rs` 8 个命令全部 `async fn`，调用链路：`AppState.sea: Arc<DatabaseConnection>`
  - `AppState` 新增 `sea: Arc<DatabaseConnection>` 字段
  - `db/mod.rs` 新增 `init_sea(path)` 异步函数；`setup` 阶段用 `tauri::async_runtime::block_on` 初始化

### 新增（Added）
- **SeaORM async 集成（T-009b）**：
  - `AppState.sea: Arc<DatabaseConnection>` 字段
  - `db::init_sea(path)` 异步初始化
  - `ProjectService` 全套 async 方法：`list` / `get` / `create` / `update` / `archive` / `delete` / `progress`
  - `project_progress` 用 `ConnectionTrait::query_one` + 自定义 `SUM(CASE WHEN ...)` 聚合 SQL
- **数据库集成测试**（10 个新增用例）：
  - `services/project_service::tests::create_and_get_round_trip`
  - `services/project_service::tests::list_filters_archived`
  - `services/project_service::tests::update_changes_fields`
  - `services/project_service::tests::delete_keeps_folder_by_default`
  - `services/project_service::tests::delete_with_folder_removes_files`
  - `services/project_service::tests::get_missing_returns_not_found`
  - `services/project_service::tests::progress_empty_project_returns_zero`
  - `services/project_service::tests::sanitize_replaces_illegal_chars`
  - `services/project_service::tests::sanitize_trims_whitespace`
  - `services/project_service::tests::sanitize_keeps_chinese`
- **`utils/error.rs`**：新增 `From<sea_orm::DbErr> for AppError` 转换

### 修复（Fixed）
- `commands/project.rs` 旧 `state.db.clone()` 类型不匹配（Arc<DbPool> vs Arc<DatabaseConnection>），已切换为 `state.sea.clone()`
- `services/project_service.rs::delete` 修复 `m.delete()` 后无法访问 `m.folder_path` 的所有权问题（先 `clone()`）

### 测试
- **后端**：`cargo test --lib` → **23 个测试全部通过**（含 7 个 entity 测试 + 13 个 service 测试 + 6 个 ai 测试）
- **前端**：`pnpm test:run` → **92 个测试全部通过**（9 个测试文件）
- **构建**：`pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`

### 技术决策
- D-009（续）：SeaORM 迁移采用渐进式策略，每个 service 独立迁移并自包含测试
  - 已迁移：projects（T-009b）
  - 待迁移：tasks / settings / tags / dashboard（T-009c/d）

---

## [0.4.0] - 2026-07-08

### 重大变更（Changed）
- **ORM 选型变更（决策反转）**：废止 D-001（手写 SQL），启用 D-009（SeaORM）
  - 理由：项目复杂度提升（合同收款 / 复盘 / AI 风扫 涉及多表 JOIN），ORM 收益 > 引入成本
  - 影响：分阶段迁移，本版本仅完成 entity 骨架
- **任务台视图扩展**：M2-A 全部完成（5 / 5）
  - T-101 排序选择器
  - T-102 筛选 UI（4 维度：状态 / 优先级 / 仅逾期 / 仅收藏）
  - T-103 看板视图（4 列：待办 / 进行中 / 已完成 / 已取消）
  - T-104 日历视图（6×7 月历）
  - T-105 视图切换器（列表 / 看板 / 日历）

### 新增（Added）
- **SeaORM 0.4.x 集成骨架（T-009a）**：
  - `Cargo.toml` 添加 `sea-orm = "1.1"` + `async-trait = "0.1"`
  - 新增 `src-tauri/src/db/entities/` 9 个 Entity：project / task / tag / task_tag / settings / payment_node / attachment / focus_session / report / review
  - 每个 entity 含 `#[derive(DeriveEntityModel)]` + `Relation` + `ActiveModelBehavior`
  - 每个 entity 含 `#[cfg(test)]` 表名 / 字段映射测试
- **M2-A 任务台组件**：
  - `src/components/features/tasks/SortSelector.tsx`（排序选择器）
  - `src/components/features/tasks/FilterSelector.tsx`（筛选选择器）
  - `src/components/features/tasks/KanbanView.tsx`（看板视图）
  - `src/components/features/tasks/CalendarView.tsx`（月历视图）
  - `src/components/features/tasks/ViewSwitcher.tsx`（视图切换器）
- **新测试**（35 个新增用例）：
  - `__tests__/SortSelector.test.tsx`（6 用例）
  - `__tests__/FilterSelector.test.tsx`（10 用例）
  - `__tests__/KanbanView.test.tsx`（5 用例）
  - `__tests__/CalendarView.test.tsx`（8 用例）
  - `__tests__/ViewSwitcher.test.tsx`（6 用例）
  - `db/entities/*::tests`（7 个 Rust 测试）

### 决策（Decisions）
- **D-001 废止**：手写 SQL 不再适用
- **D-009**：采用 SeaORM（异步 ORM + 内置迁移 + ActiveModel 模式）

### 验证
- ✅ `pnpm test:run` 9 个测试文件 / **92 个测试** 全部通过
- ✅ `cargo test --lib` 3 个测试模块 / **13 个测试** 全部通过
- ✅ `pnpm exec tsc -b` 0 错误
- ✅ `cargo check` 0 错误

### 已知限制（必须后续会话推进）
- T-009b-d 未完成：services/* 仍用旧 rusqlite API；M2-B / M2-D / M3 阻塞
- 海拔 / 视图切换器持久化未做（仍用 useState，刷新后丢失 viewMode）
- M2-B / M2-C / M2-D / M3 / M4 / M5 全部待启动

---

## [0.3.0] - 2026-07-08

### 新增（Added）
- **M3 / M4 / M5 详细计划**：`docs/PLAN.md` 新增三阶段规划
  - M3（W5-W6）：合同 / 收款 / 复盘 / 报告
  - M4（W7-W8）：AI 深度集成 / 自动备份 / 通知与调度 / 本地模型
  - M5（W9）：打包优化 / Bug 修复 / 文档收尾
  - 每阶段含范围、验收标准、文件结构目标、风险
- **T-101 排序选择器 UI 集成**：
  - 新增 `src/components/features/tasks/SortSelector.tsx` 受控组件
  - 新增 `src/components/features/tasks/__tests__/SortSelector.test.tsx`（6 用例）
  - `src/routes/Tasks.tsx` 引入 SortSelector + 局部 state `sortKey` / `sortOrder`（默认 `due_date` / `asc`）
  - `sortedTasks` 取代 `tasks` 传入 `groupByProject`，保证排序对最终列表生效

### 决策（Decisions）
- **D-006**：M2 拆分为 A / B / C / D 四个并行子阶段（视图 / 专注 / 能量 / 附件），TASKS.md 按 `T-1xx / T-2xx / T-3xx / T-4xx` 编号
- **D-007**：SortSelector 采用受控组件（value + onChange），便于父组件持久化到 URL / store
- **D-008**：T-101 测试策略采用「独立可测子组件 + 集成」模式，避免直接测试整个 Tasks.tsx 带来的 router / TanStack Query mocking 复杂度

### 验证
- ✅ `pnpm test:run` 5 个测试文件 / **63 个测试** 全部通过
- ✅ `cargo test --lib` 1 个测试模块 / **6 个测试** 全部通过
- ✅ `pnpm exec tsc -b` 0 错误

### 已知限制
- T-101 排序选择尚未持久化到 URL（刷新后丢失排序偏好），留 T-102 整合
- 看板 / 日历视图未实现（T-103 / T-104）
- 视图切换器未实现（T-105）

---

## [0.1.0] - 2026-07-07

### 新增（Added）
- **项目脚手架**：基于 Tauri 2.x + React 18 + TypeScript + Vite + Tailwind CSS v3 的桌面应用骨架
- **三栏布局**：参考 OneTask 的「窄导航 + 二级面板 + 主内容 + AI 侧栏」布局
  - `AppShell` / `PrimaryNav`（60px）/ `SecondaryPanel`（240px）/ `AIAssistantPanel`（320px，可折叠）/ `TopBar`
- **主题系统**：
  - 深色 / 浅色 / 跟随系统三种模式（Zustand 持久化）
  - 蓝紫 `#5B5BD6` 主色 + 4 套预设主色 + 自定义 HEX
  - 完整的 CSS 变量（背景、前景、卡片、主色、点缀、危险、警告、成功等）
- **shadcn 风格基础组件**（基于 Radix UI）：
  - Button / Card / Dialog / Tabs / Progress / Badge / Input / Textarea / Select / Switch
  - Checkbox / Popover / Dropdown / ScrollArea / Separator / Label
- **状态管理**：
  - Zustand `useUIStore`：主题、AI 侧栏、二级面板
  - Zustand `useTasksUIStore` / `useProjectsUIStore` / `useAIStore`
  - TanStack Query 服务端状态：useProjects / useTasks / useTags / useSettings / useDashboard
- **数据库**（Rust + rusqlite + r2d2 连接池）：
  - 9 张核心表 schema + 迁移系统（`0001_init.sql`）
    - projects / tasks / tags / task_tags / payment_nodes / attachments
    - focus_sessions / reports / reviews / settings
  - ISO-8601 时间字符串、UUID v4 ID
- **业务命令（IPC）**：
  - 项目：list / get / create / update / archive / unarchive / delete / progress
  - 任务：list / get / create / update / complete / reopen / delete / move
  - 标签：list / create / delete
  - 设置：get / update / open_data_dir
  - 仪表盘：dashboard_stats
  - AI：ai_chat / ai_test_connection / ai_placeholders_list
- **M1.5 AI 接入骨架**：
  - OpenAI 兼容协议 HTTP 客户端（`reqwest` + `serde_json`）
  - 系统提示词（`prompts.rs`）
  - 报告占位符引擎（`placeholders.rs`，28 个占位符）
  - 模板文件：`weekly.md` / `monthly.md` / `yearly.md`
- **页面**：
  - 工作台：4 数据卡片（进行中项目 / 今日待办 / 逾期任务 / 本周周报）+ 项目总览 + 今日待办 + 最近动态
  - 任务台：按项目分组、收件箱、添加任务输入栏、状态筛选、完成任务、移动项目
  - 项目列表：新建 / 编辑 / 归档 / 取消归档 / 删除
  - 项目详情：基本信息 Tab + 任务 Tab（任务可独立完成 / 编辑 / 删除）
  - AI 助理侧栏：消息列表 + 输入栏 + 发送 / 清空 + 加载态
  - 设置页：数据目录 / AI 供应商配置（多供应商 + 测试连接 + 隐私模式）/ 主题 / 主色 / 通知 / 占位符说明
  - 日历 / 资料库 / 复盘：占位页（"即将上线"）
- **配置**：
  - Tauri 配置：`productName=Vada`，`identifier=com.vada.app`，`bundle.targets=["nsis"]`
  - 窗口权限：`minimize / toggle-maximize / is-maximized / close / start-dragging`
  - tauri-plugin-dialog / fs / notification / store / shell 全部接入

### 修复（Fixed）
- 修复 `TasksSecondaryPanel` 缺少数组 props 的 TS 类型问题（改为使用 `useTasksUIStore`）
- 修复 `ProjectDetail.tsx` 任务编辑未走 `useUpdateTask` 的问题（动态 import 改为 hook 调用）
- 修复 `commands/project.rs` 缺少 `use std::sync::Arc` 导入
- 修复 `commands/ai.rs` 未使用的 `Serialize` 导入警告
- 修复 `db/migrations.rs` 借用检查冲突（`stmt` 提前 drop）
- 修复 `db/models/settings.rs` 模板路径深度（3 层而非 2 层）
- 修复 `ai/openai_compat.rs` `provider` 字段为私有导致外部无法访问
- 补充 `utils/mod.rs` 模块声明文件
- 修复 `TopBar` subtitle 类型（`string` → `ReactNode` 以支持 JSX 节点）
- 修复 `TaskFormDialog` 重复的 `useUpdateTask` 调用（统一走 hook）

### 技术决策
- **ORM**：手写 SQL + rusqlite（避免 Drizzle 与 Rust 端重复定义）
- **状态**：Tauri Command（invoke），不引入 Event 总线
- **样式**：Tailwind v3 + shadcn 风格组件（贴合 OneTask 视觉）
- **AI 客户端**：reqwest + serde_json（兼容任意 OpenAI 协议）
- **首版 AI**：非流式响应，简化首版

### 验证
- ✅ `pnpm exec tsc -b` TypeScript 类型检查通过
- ✅ `pnpm build` Vite 生产构建通过
- ✅ `cargo check` Rust 类型检查通过（仅警告，零错误）
- ✅ `pnpm tauri build` 完整 Release 构建成功
- ✅ NSIS 安装包生成：`target/release/bundle/nsis/Vada_0.1.0_x64-setup.exe`
- ✅ 数据库迁移系统运行成功
- ✅ 三栏布局所有 9 个路由可访问

### 已知限制（待后续 M2-M4）
- 不实现附件复制、专注计时、能量记录、合同收款
- 任务台仅列表视图（看板 / 日历 / 表格留 M2）
- 项目合同 / 复盘 / 备注 Tab 留 M3
- AI 仅做对话 + 占位符引擎（风险扫描 / 周报生成留 M4）
- 不做自动备份与桌面通知（M4）

---

## [0.2.0] - 2026-07-07

### 新增（Added）
- **CLAUDE.md**：10 条核心开发原则（文件驱动 / 单任务聚焦 / 测试先行 / 功能解耦 / 逐步验证 / 注释完善 / 文档同步 / 最小改动 / 类型安全 / 版本号）
- **docs/PLAN.md**：总体项目计划（M0-M5 里程碑 + M2 详细计划 + 决策记录 + 风险）
- **docs/TASKS.md**：任务清单（T-001 至 T-101+，含完成度统计）
- **测试基础设施**：
  - 前端 vitest 2.1.0 + @testing-library/react 16.3.2 + jest-dom 6.9.1 + user-event 14.6.1 + jsdom 29.1.1
  - `vitest.config.ts`（jsdom + 全局 API + `@` 别名）
  - `src/test/setup.ts`（jest-dom + 自动 cleanup）
  - `pnpm test` / `test:run` / `test:coverage` 三个脚本
- **新测试**（57 个用例）：
  - `src/lib/__tests__/format.test.ts`（24 用例）：覆盖 formatDate / formatDateTime / formatRelativeTime / formatCurrency / isOverdue / isToday / todayLocalDate / label 映射
  - `src/lib/__tests__/filter.test.ts`（18 用例）：覆盖 isThisWeek / isOverdueOpen / filterByView / filterByExtra / searchTasks
  - `src/lib/__tests__/sort.test.ts`（13 用例）：覆盖 sortByDueDate / sortByPriority / sortByCreatedAt / sortTasks
  - `src/test/smoke.test.ts`（2 用例）：测试基础设施冒烟
- **新模块**：
  - `src/lib/sort.ts`：任务排序函数（纯函数，稳定排序，null 截止日期排到末尾）
  - `src/lib/filter.ts`：任务筛选函数（按 view / 状态 / 优先级 / 逾期 / 收藏 / 搜索）
- **后端测试**：在 `src-tauri/src/ai/placeholders.rs` 的 `#[cfg(test)]` 模块添加 6 个单元测试，覆盖 available_placeholders / Placeholder::from / render 各种边界

### 修复（Fixed）
- vitest 4.x 与 Vite 5.4 存在 `module-runner` 导出路径不兼容（`ERR_PACKAGE_PATH_NOT_EXPORTED`），降到 2.1.x 解决

### 验证
- ✅ `pnpm test:run` 4 个测试文件 / 57 个测试全部通过
- ✅ `cargo test --lib` 1 个测试模块 / 6 个测试全部通过
- ✅ `pnpm exec tsc --noEmit` 0 错误
- ⚠️ M2-A/B/C/D 业务功能尚未启动（仅基础设施到位）

### 已知限制
- 后端 11 个 `dead_code` 警告（M1 阶段为后续阶段预留的 enum 与方法，M2-B/M3 将使用）
- vitest 覆盖率报告未跑（`pnpm test:coverage` 需要先 `pnpm add -D @vitest/coverage-v8`）

---

[Unreleased]: #计划中
[0.4.0]: #040---2026-07-08
[0.3.0]: #030---2026-07-08
[0.1.0]: #010---2026-07-07
[0.2.0]: #020---2026-07-07
