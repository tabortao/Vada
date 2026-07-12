# 计划：验证 41-7/41-9/41-10/42 — 编译修复 + 测试 + 文档更新

## 概述

上一次会话已完成所有代码实现（41-7 复制 Toast、41-9 Inbox 附件、41-10 删除确认、42 子任务功能），但 **`attachment_service.rs` 的 12 个测试用例中 `AttachmentService::new(db)` 缺少 `data_dir` 参数**，导致 Rust 编译失败。此外需完成全量验证和文档更新。

---

## 当前状态分析

### 已实现（代码层面）

| 需求 | 文件 | 状态 |
|------|------|------|
| 41-7 复制 Toast | [TaskItem.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx) | ✅ |
| 41-7/42 描述 inline 编辑 | [TaskDetailPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx) | ✅ |
| 41-9 Inbox 附件 | [attachment_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/attachment_service.rs) + [TaskDetailPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx) | ✅ |
| 41-10 删除确认 | [Tasks.tsx](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx) | ✅ |
| 42 子任务 DB/Entity/DTO | 迁移 0009/0010、entities、models | ✅ |
| 42 子任务 Service | [sub_task_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/sub_task_service.rs) | ✅ |
| 42 子任务 Commands | [sub_task.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/sub_task.rs) | ✅ |
| 42 子任务 前端类型 | [sub_task.ts](file:///d:/Code/Rust/Vada/src/types/sub_task.ts) | ✅ |
| 42 子任务 Hooks | [useSubTasks.ts](file:///d:/Code/Rust/Vada/src/hooks/useSubTasks.ts) | ✅ |
| 42 子任务组件 | [SubTaskList.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/SubTaskList.tsx) | ✅ |
| 42 子任务提醒 | [ReminderDialog.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/ReminderDialog.tsx) + [useReminder.ts](file:///d:/Code/Rust/Vada/src/hooks/useReminder.ts) + [reminder.ts](file:///d:/Code/Rust/Vada/src/types/reminder.ts) | ✅ |
| 42 模块注册 | mod.rs × 4 + lib.rs | ✅ |

### 待修复

| 问题 | 文件 | 行号 |
|------|------|------|
| `AttachmentService::new(db)` 缺 `data_dir` | [attachment_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/attachment_service.rs) | 437, 461, 478, 533, 558, 615, 644, 687, 721, 746, 757, 798 |

### 当前版本

- `tauri.conf.json`: `"version": "2.5.9"`
- `Cargo.toml`: `version = "2.5.9"`
- `docs/ChangeLog.md`: 最新条目 v2.5.9

---

## 详细变更计划

### 步骤 1：修复 `attachment_service.rs` 测试

**文件**：[attachment_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/attachment_service.rs)

**问题**：`AttachmentService::new()` 需要 2 个参数 `(db, data_dir)`，但 12 个测试用例只传了 `db`。

**修复方式**：每个测试用例中 `seed_project` 已返回 `(pid, data_dir)`，将 `data_dir` 传入即可。

具体修改：

| 测试函数 | 行号 | 当前代码 | 修复后 |
|----------|------|----------|--------|
| `upload_copies_file_and_inserts_row` | 437 | `AttachmentService::new(db)` | `AttachmentService::new(db, data_dir.clone())` |
| `upload_rejects_missing_source` | 461 | `AttachmentService::new(db)` | `AttachmentService::new(db, data_dir)` — 需将 `_data_dir` 改为 `data_dir` |
| `list_filters_by_project_and_category` | 478 | `AttachmentService::new(db.clone())` | `AttachmentService::new(db.clone(), data_dir.clone())` |
| `delete_removes_row_and_file` | 533 | `AttachmentService::new(db)` | `AttachmentService::new(db, data_dir.clone())` |
| `open_path_returns_existing_absolute_path` | 558 | `AttachmentService::new(db)` | `AttachmentService::new(db, data_dir.clone())` |
| `upload_uses_original_filename` | 615 | `AttachmentService::new(db)` | `AttachmentService::new(db, data_dir.clone())` |
| `upload_appends_stamp_when_duplicate` | 644 | `AttachmentService::new(db.clone())` | `AttachmentService::new(db.clone(), data_dir.clone())` |
| `rename_updates_filename_and_physical_file` | 687 | `AttachmentService::new(db)` | `AttachmentService::new(db, data_dir.clone())` |
| `rename_rejects_empty_and_path_separator` | 721 | `AttachmentService::new(db)` | `AttachmentService::new(db, data_dir.clone())` |
| `open_path_rejects_missing_id` | 746 | `AttachmentService::new(db)` | `AttachmentService::new(db, data_dir.clone())` |
| `open_path_reports_missing_file` | 757 | `AttachmentService::new(db)` | `AttachmentService::new(db, data_dir.clone())` |
| `upload_contract_attachment_uses_contract_subdir` | 798 | `AttachmentService::new(db)` | `AttachmentService::new(db, data_dir.clone())` |

**注意**：`upload_rejects_missing_source`（行 460）当前解构为 `(pid, _data_dir)`，需改为 `(pid, data_dir)` 才能传入。

---

### 步骤 2：Rust 编译验证

```bash
cd src-tauri
cargo check
```

预期：零错误。若出现其他编译错误（如缺少 use 语句、类型不匹配），逐一修复。

---

### 步骤 3：Rust 测试

```bash
cd src-tauri
cargo test
```

预期：所有测试通过（包括修复后的 12 个 attachment_service 测试 + 已有的 sub_task/reminder 测试）。

---

### 步骤 4：前端编译验证

```bash
pnpm tsc -b
pnpm build
```

预期：零错误。

---

### 步骤 5：前端测试

```bash
pnpm test:run
```

预期：所有测试通过。

---

### 步骤 6：更新版本号

本次新增子任务功能（MINOR 级别变更），版本号从 `v2.5.9` → `v2.6.0`。

**文件**：
- [tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json)：`"version": "2.5.9"` → `"version": "2.6.0"`
- [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)：`version = "2.5.9"` → `version = "2.6.0"`

---

### 步骤 7：更新 `docs/ChangeLog.md`

在 `[Unreleased]` 之前插入 `[2.6.0] - 2026-07-12` 条目，内容包括：

```markdown
## [2.6.0] - 2026-07-12

### 新增（Added）

- **任务描述 inline 编辑（41-7）**：任务详情面板"描述"支持点击直接编辑，失焦自动保存
- **收件箱附件支持（41-9）**：收件箱任务支持添加附件，存储到 `收件箱/任务附件/` 目录
- **删除确认对话框（41-10）**：删除任务前弹出确认框，防止误删
- **子任务功能（42）**：
  - 数据库新增 `sub_tasks` 表（`0009_sub_tasks.sql`），支持任务的多级子任务
  - `task_reminders` 表新增 `sub_task_id` 字段（`0010_reminder_sub_task.sql`），支持子任务提醒
  - 后端：[sub_task_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/sub_task_service.rs) — 子任务 CRUD + 完成状态切换
  - IPC 命令：`sub_task_create/list/update/toggle_complete/delete`
  - 前端：[SubTaskList.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/SubTaskList.tsx) — 子任务列表组件（添加/checkbox/提醒/删除）
  - 子任务提醒复用任务提醒系统，支持独立设置提醒时间

### 修复（Fixed）

- 复制任务操作增加 Toast 成功提示
- `attachment_service.rs` 测试用例补全 `data_dir` 参数
```

---

### 步骤 8：更新 `docs/TASKS.md`

更新 TASKS.md 头部时间戳和任务状态：

- `上次更新：2026-07-12（v2.6.0：任务 41-7/41-9/41-10/42 全部完成）`
- 在 M2 阶段下添加任务 41/42 完成记录

---

### 步骤 9：完整构建

```bash
pnpm tauri build
```

预期：成功生成 NSIS 安装包。

---

## 验证步骤

1. `cargo check` → 零错误
2. `cargo test` → 全部通过
3. `pnpm tsc -b` → 零错误
4. `pnpm build` → 成功
5. `pnpm test:run` → 全部通过
6. `pnpm tauri build` → 成功生成 .exe