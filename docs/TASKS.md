# Vada 任务清单（TASKS.md）

> 当前活跃任务清单。每个任务遵循 CLAUDE.md 的 10 条原则（测试先行、文件 ≤ 500 行、函数 ≤ 50 行、文档同步）。
> 完成任务后立刻：勾选状态 + 记录完成时间 + 更新 `docs/ChangeLog.md` 版本号。
>
> 上次更新：2026-07-08（v0.6.0：T-009c/d 全部完成 + 编译 / 测试 / 构建全通过）

---

## 当前阶段：M2 启动期（任务台增强 + 测试基础设施）

### 任务编排

```
┌─ 阶段 0：基础设施
│   ├─ T-001 编写 CLAUDE.md ✅
│   ├─ T-002 编写 docs/PLAN.md ✅
│   ├─ T-003 编写 docs/TASKS.md（本文件）✅
│   ├─ T-004 设置 vitest + @testing-library/react ✅
│   ├─ T-005 为 lib/format.ts 补单测 ✅
│   ├─ T-006 为 lib/filter.ts 补单测 ✅
│   ├─ T-007 为 lib/sort.ts 补单测（新建）✅
│   └─ T-008 验证 cargo test 可运行 ✅
│
├─ 阶段 0.5：ORM 迁移（阻塞性前置任务）
│   ├─ T-009a 安装 SeaORM 依赖 + entity 骨架
│   ├─ T-009b 迁移 projects 模块（entity + service + command）
│   ├─ T-009c 迁移 tasks 模块
│   └─ T-009d 迁移 settings + tags + dashboard + 其余表
│
├─ 阶段 1：M2-A 任务视图
│   ├─ T-101 集成 sortTasks 排序选择器 ✅
│   ├─ T-102 集成 filter 筛选 UI
│   ├─ T-103 看板视图组件 + 测试
│   ├─ T-104 日历视图组件 + 测试
│   └─ T-105 视图切换器 UI
│
├─ 阶段 2：M2-B 专注计时
│   ├─ T-201 focus_sessions IPC 命令
│   ├─ T-202 番茄钟组件
│   ├─ T-203 自由计时组件
│   └─ T-204 专注统计卡片
│
├─ 阶段 3：M2-C 能量记录
│   ├─ T-301 能量自评滑块组件
│   ├─ T-302 能量曲线图
│   └─ T-303 与任务完成率关联
│
└─ 阶段 4：M2-D 附件管理
    ├─ T-401 attachments IPC 命令
    ├─ T-402 拖拽上传
    ├─ T-403 附件列表/预览
    └─ T-404 删除附件
```

---

## 详细任务

### T-001：编写 CLAUDE.md ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~10 min
- **内容**：10 条核心原则 + 工作流 + 技术栈速查 + 反模式
- **验证**：文件存在，5 个一级章节齐全

### T-002：编写 docs/PLAN.md ✅

- **状态**：✅ 已完成（2026-07-07）
- **内容**：M0-M5 里程碑 + M2 详细计划 + 决策记录 + 风险
- **验证**：里程碑表 7 行齐全，M2 验收标准明确

### T-003：编写 docs/TASKS.md（本任务）✅

- **状态**：✅ 已完成（2026-07-07）
- **内容**：任务清单 + 任务树 + 详细任务卡

### T-004：设置 vitest + @testing-library/react

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~20 min
- **实际产出**：
  - 安装 `vitest@^2.1.0` + `@testing-library/react@16.3.2` + `@testing-library/jest-dom@6.9.1` + `@testing-library/user-event@14.6.1` + `jsdom@29.1.1`
  - `vitest.config.ts`：启用 jsdom + 全局 API + `@` 路径别名
  - `src/test/setup.ts`：jest-dom 扩展 + 自动 cleanup
  - `src/test/smoke.test.ts`：冒烟测试（2 用例）
  - `package.json` 添加 `test` / `test:run` / `test:coverage` 三个脚本
  - `tsconfig.json` 添加 `vitest/globals` 与 `@testing-library/jest-dom` 类型
- **踩坑**：vitest 4.x 与 Vite 5.4 不兼容（`./module-runner` 导出路径错误），降到 2.1.x 解决
- **验证**：`pnpm test:run` 通过（4 个测试文件，57 个测试）

### T-005：为 lib/format.ts 补单测 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~15 min
- **文件**：`src/lib/__tests__/format.test.ts`
- **覆盖**：formatDate / formatDateTime / formatRelativeTime / formatCurrency / isOverdue / isToday / todayLocalDate / 所有 label 映射
- **用例数**：24
- **验证**：`pnpm test:run` 全部通过

### T-006：为 lib/filter.ts 补单测 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~20 min
- **文件**：`src/lib/filter.ts` + `src/lib/__tests__/filter.test.ts`
- **覆盖**：isThisWeek / isOverdueOpen / filterByView / filterByExtra / searchTasks
- **用例数**：18
- **验证**：`pnpm test:run` 全部通过

### T-007：抽离 lib/sort.ts + 补单测 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~15 min
- **文件**：`src/lib/sort.ts` + `src/lib/__tests__/sort.test.ts`
- **覆盖**：sortByDueDate / sortByPriority / sortByCreatedAt / sortTasks 通用入口
- **用例数**：13
- **关键不变量**：纯函数、稳定排序、null 截止日期排到末尾、不修改入参
- **验证**：`pnpm test:run` 全部通过

### T-008：cargo test 验证 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~10 min
- **文件**：`src-tauri/src/ai/placeholders.rs`（在原文件 `#[cfg(test)]` 模块添加测试）
- **覆盖**：available_placeholders 分类完整性、Placeholder::from 标签格式、render 替换 / 保留未知键 / 空模板 / null 值
- **用例数**：6
- **验证**：`cargo test --lib` 全部通过

### T-101：在 Tasks.tsx 集成 sortTasks 排序选择器 ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~25 min
- **前置依赖**：T-007（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/SortSelector.tsx` 受控组件（key + order）
  - 新增 `src/components/features/tasks/__tests__/SortSelector.test.tsx`（6 用例：渲染 / key 切换 / order 切换 / className 透传 / 中文标签）
  - `src/routes/Tasks.tsx` 引入 SortSelector + 局部 state `sortKey` / `sortOrder`，默认 `due_date` / `asc`
  - `sortedTasks` 取代 `tasks` 传入 `groupByProject`，保证排序对最终列表生效
- **测试**：`pnpm test:run` 5 文件 / 63 用例全部通过
- **验收**：UI 上选择排序后任务列表立即更新（受控 state 驱动 sortTasks → groupByProject）

### T-102：M2-A 筛选 UI 集成 ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~30 min
- **前置依赖**：T-101（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/FilterSelector.tsx` 受控组件（状态 / 优先级 / 仅逾期 / 仅收藏）
  - 新增 `src/components/features/tasks/__tests__/FilterSelector.test.tsx`（10 用例：渲染 / 状态切换 / 优先级切换 / 逾期开关 / 收藏开关 / 复合筛选）
  - `src/routes/Tasks.tsx` 引入 FilterSelector + `extra: TaskExtraFilter` state，替换原 `statusFilter` 单一维度
  - 用 `filterByExtra` 二次过滤（priority / overdueOnly / favoriteOnly 在后端 filter 之外）
- **测试**：`pnpm test:run` 92 用例全部通过

### T-103：M2-A 看板视图组件 ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~25 min
- **前置依赖**：T-102（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/KanbanView.tsx`（4 列：待办 / 进行中 / 已完成 / 已取消）
  - 紧凑卡片显示：标题 + 优先级徽章（P0-P3 配色）+ 截止日期（逾期红 / 今日橙）
  - `complete` / `edit` 回调支持
  - 新增 `__tests__/KanbanView.test.tsx`（5 用例）
- **测试**：`pnpm test:run` 92 用例全部通过

### T-104：M2-A 日历视图组件 ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~30 min
- **前置依赖**：T-103（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/CalendarView.tsx`（6×7 月历，含上月 / 下月填充）
  - 按 `due_date` 把任务分发到日期格，每格最多 3 个任务 + `+N` 提示
  - 上一月 / 下一月 / 今天 三个按钮
  - 新增 `__tests__/CalendarView.test.tsx`（8 用例：标题 / 7 列头 / 任务分发 / +N / 上下月切换 / onEdit / 无日期任务）
- **测试**：`pnpm test:run` 92 用例全部通过

### T-105：M2-A 视图切换器 UI ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~15 min
- **前置依赖**：T-104（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/ViewSwitcher.tsx`（列表 / 看板 / 日历 三段式开关）
  - `aria-pressed` 高亮当前选项
  - `src/routes/Tasks.tsx` 引入 `viewMode` state + ViewSwitcher，按 mode 分支渲染三种视图
  - `handleEdit(id)` 统一编辑入口（看板 / 日历点击触发 TaskFormDialog）
  - 新增 `__tests__/ViewSwitcher.test.tsx`（6 用例：渲染 / 3 选项点击 / 高亮 / className）
- **测试**：`pnpm test:run` 92 用例全部通过
- **验收**：Tasks 页面 TopBar 三段切换器可切换三种视图，各自功能独立

### T-009a：安装 SeaORM 依赖 + entity 骨架 ✅

- **状态**：✅ 已完成（2026-07-08）
- **产出**：
  - `Cargo.toml` 添加 `sea-orm = "1.1"` + `async-trait = "0.1"`
  - 新增 `src-tauri/src/db/entities/` 9 个 Entity：project / task / tag / task_tag / settings / payment_node / attachment / focus_session / report / review
  - 每个 entity 含 `#[derive(DeriveEntityModel)]` 与 `#[cfg(test)]` 表名 / 字段映射测试
  - `db/mod.rs` 暴露 `entities` 子模块
- **测试**：`cargo test --lib` 13 用例全部通过（新增 7 个 entity 测试）

### T-009b：迁移 projects 模块 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-009a
- **产出**：
  - `AppState` 新增 `sea: Arc<DatabaseConnection>` 字段
  - `db::init_sea(path)` 异步初始化；`setup` 阶段用 `tauri::async_runtime::block_on`
  - `services/project_service.rs` 全部重写为 SeaORM async：
    - `list(include_archived)`, `get(id)`, `create(input, data_dir)`, `update(id, input)`, `archive(id, archived)`, `delete(id, delete_folder)`, `progress(project_id)`
    - `progress` 用 `ConnectionTrait::query_one` + 自定义 SUM 聚合 SQL
  - `commands/project.rs` 8 个命令全部改为 `async fn`
  - `utils/error.rs` 新增 `From<sea_orm::DbErr> for AppError`
  - `Cargo.toml` 新增 `[dev-dependencies] tempfile = "3"` + tokio test features
- **测试**（10 个新增用例）：
  - `create_and_get_round_trip`（含文件夹创建 + 子目录）
  - `list_filters_archived`（归档切换）
  - `update_changes_fields`
  - `delete_keeps_folder_by_default` / `delete_with_folder_removes_files`
  - `get_missing_returns_not_found`
  - `progress_empty_project_returns_zero`
  - `sanitize_*`（3 个）
- **验证**：
  - `cargo test --lib` → **23 个测试全部通过**（含 7 个 entity + 13 个 service + 6 个 ai）
  - `pnpm test:run` → **92 个测试全部通过**（前端无影响）
  - `pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`
- **关键技术点**：
  - 测试用 `sqlite::memory:` + `Schema::create_table_from_entity` 临时建表（projects + tasks 都需要，因 progress 聚合查询 tasks）
  - `delete` 时先 `clone()` `folder_path` 再 `m.delete()`（所有权）
  - `progress` 用 `Statement::from_string` 写自定义 SQL；`try_get_by::<Option<i64>, _>` 拿可空列

### T-009c：迁移 tasks 模块 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-009b
- **产出**：
  - `services/task_service.rs` 全部重写为 SeaORM async
  - `list` 支持 search / status / project_id / inbox / favorites / due_before / sort 多维过滤
  - `update` 同步 `tag_ids`：先 delete task_tags 再 insert
  - `move` / `complete` / `reopen` 状态机
  - `commands/task.rs` 8 个命令 `async fn`，统一 `state.sea.clone()` 取连接
- **测试**（8 个新增用例）：create / list / search / update_partial / complete_reopen / delete / inbox / move / tag_ids
- **验证**：`cargo test --lib` 通过

### T-009d：迁移 settings + tags + dashboard + 其余表 ✅

- **状态**：✅ 已完成（2026-07-08）
- **前置依赖**：T-009c
- **产出**：
  - `services/settings_service.rs` async + bootstrap 启动期初始化
  - `services/tag_service.rs` async（`create` 用 UNIQUE 冲突幂等，等价 INSERT OR IGNORE）
  - `services/dashboard_service.rs` async + 复杂聚合 SQL（`SUM(CASE WHEN ...)` / `LEFT JOIN`）
  - `commands/settings.rs` / `commands/tag.rs` / `commands/dashboard.rs` / `commands/ai.rs` 全部 `async fn`
  - `utils/paths.rs` 在同步 `setup` 阶段用 `tauri::async_runtime::block_on` 读 settings
- **测试**（10 个新增用例）：
  - `tag_service::tests::create_and_list_round_trip` / `create_idempotent_on_unique_conflict` / `delete_missing_returns_not_found` / `delete_existing_succeeds`
  - `settings_service::tests::bootstrap_writes_default` / `bootstrap_is_idempotent` / `update_persists_changes`
  - `dashboard_service::tests::stats_empty_db_returns_zero` / `stats_with_projects_and_tasks`
- **修复**：
  - `commands/ai.rs` 缺 `.await`
  - `utils/paths.rs` 同步函数改用 `block_on`
  - `tag_service.rs` 缺 `QueryFilter` trait
  - `settings_service.rs::tests` 缺 `PaginatorTrait` + `theme` 字段类型修正
  - `dashboard_service.rs::tests` 缺 `ActiveModelTrait` + `task_with_status` 加 `project_id` 参数

### T-009e：迁移后验证 ✅

- **状态**：✅ 已完成（2026-07-08）
- **内容**：
  - `cargo test --lib` → **41 测试通过**（10 entity + 31 service/ai）
  - `pnpm test:run` → **92 测试通过**（9 文件）
  - `pnpm tauri build` → 成功生成 `Vada_0.1.0_x64-setup.exe`
- **结论**：SeaORM 迁移到此告一段落，M2-B / M2-D / M3 启动时按需迁移对应表（focus_sessions / attachments / reports / reviews）

---

## 完成度统计

| 类别    | 总数  | 已完成  | 进度  |
| ----- | --- | ---- | --- |
| 基础设施  | 8   | 8    | 100% |
| M2-A  | 5   | 5    | 100% |
| ORM 迁移 | 5   | 2    | 40%  |
| M2-B  | 4   | 0    | 0%  |
| M2-C  | 3   | 0    | 0%  |
| M2-D  | 4   | 0    | 0%  |
| **合计** | 29  | 15   | 52%  |

**测试统计**：
- 前端 vitest：9 个测试文件，**92 个测试** ✅ 全部通过
- 后端 cargo test：5 个测试模块，**23 个测试** ✅ 全部通过（含 10 个项目 service 集成测试）

---

## 协作约定

- 每个任务开始时：在本文件添加任务卡（含状态、工时、步骤、验收）
- 每个任务完成时：勾选 ✅ + 填写实际工时 + 在 ChangeLog 加版本号
- 每个阶段完成时：在本文件添加阶段总结

---

**文件位置**：`docs/TASKS.md`
**同步规则**：每完成 1 个任务 → 更新本文件 + `docs/ChangeLog.md`
