# 计划：41-7/41-9/41-10/42 — 任务描述编辑、Inbox附件、删除确认、子任务

## 概述

实现 4 个关联需求：
- **41-7（续）**：右键菜单复制后 Toast 提示 + 任务详情面板描述改为 inline 编辑
- **41-9**：收件箱（inbox）任务支持添加附件
- **41-10**：删除任务前弹出确认对话框
- **42**：子任务功能（含 checkbox 完成、提醒、删除）

---

## 当前状态分析

### 已完成（来自上次会话）

| 需求 | 文件 | 状态 |
|------|------|------|
| 41-7 复制 Toast | [TaskItem.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx) | ✅ `handleCopy` 已加 `toast.success("已复制到剪贴板")` |
| 41-7/42 描述 inline 编辑 | [TaskDetailPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx#L229-L265) | ✅ 标签改为"描述"，Textarea + onBlur 自动保存 |
| 41-9 Inbox 附件 | [attachment_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/attachment_service.rs#L44-L47) | ✅ `project_id == "_inbox_"` 时用 `data_dir/收件箱/任务附件/` |
| 41-9 Inbox 附件 | [TaskDetailPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx#L268-L281) | ✅ inbox 任务渲染 `AttachmentPanel projectId="_inbox_"` |
| 41-10 删除确认 | [Tasks.tsx](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx#L66-L77) | ✅ `useConfirm()` + `handleDelete` |
| 42 DB 迁移 | [0009_sub_tasks.sql](file:///d:/Code/Rust/Vada/src-tauri/migrations/0009_sub_tasks.sql) | ✅ 子任务表已创建 |
| 42 DB 迁移 | [0010_reminder_sub_task.sql](file:///d:/Code/Rust/Vada/src-tauri/migrations/0010_reminder_sub_task.sql) | ✅ `task_reminders` 加 `sub_task_id` 列 |
| 42 SeaORM Entity | [sub_task.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/sub_task.rs) | ✅ Entity 已定义 |
| 42 DTO 模型 | [sub_task.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/sub_task.rs) | ✅ `SubTask`/`SubTaskInput`/`SubTaskUpdate` 已定义 |
| 42 迁移注册 | [migrations.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/migrations.rs#L36-L37) | ✅ 0009/0010 已注册 |

### 待完成（本次会话）

| 需求 | 内容 | 优先级 |
|------|------|--------|
| 42a | 注册 `sub_task` entity/model 到 `mod.rs` | 高 |
| 42b | 更新 `task_reminder` entity 添加 `sub_task_id` 字段 | 高 |
| 42c | 更新 `reminder` 模型（`ReminderInput`/`DueReminder` 加 `sub_task_id`） | 高 |
| 42d | 更新 `reminder_service.rs` 支持 `sub_task_id` | 高 |
| 42e | 创建 `sub_task_service.rs`（CRUD + toggle） | 高 |
| 42f | 创建 `commands/sub_task.rs`（IPC 命令） | 高 |
| 42g | 更新 `lib.rs` 注册命令 + 注册 `services`/`commands`/`entities` 模块 | 高 |
| 42h | 创建 `src/types/sub_task.ts`（前端类型） | 高 |
| 42i | 创建 `src/hooks/useSubTasks.ts`（React Query hooks） | 高 |
| 42j | 创建 `SubTaskList.tsx`（子任务列表组件） | 高 |
| 42k | 更新 `TaskDetailPanel.tsx` 集成 `SubTaskList` | 高 |
| 42l | 更新 `ReminderDialog.tsx` 支持子任务提醒 | 高 |
| 42m | 更新 `useReminder.ts` 支持子任务提醒 | 高 |

---

## 详细变更计划

### 步骤 1：注册 entity & model 模块

**文件**：[entities/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/mod.rs)

改动：添加 `pub mod sub_task;`

**文件**：[models/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/mod.rs)

改动：添加 `pub mod sub_task;`

---

### 步骤 2：更新 task_reminder entity 添加 sub_task_id

**文件**：[task_reminder.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/task_reminder.rs)

改动：在 `Model` struct 中添加 `pub sub_task_id: Option<String>` 字段。

---

### 步骤 3：更新 reminder DTO 模型

**文件**：[reminder.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/reminder.rs)

改动：
1. `TaskReminder` 添加 `pub sub_task_id: Option<String>`
2. `ReminderInput` 添加 `pub sub_task_id: Option<String>`
3. `DueReminder` 添加 `pub sub_task_id: Option<String>` 和 `pub sub_task_title: Option<String>`

---

### 步骤 4：更新 reminder_service.rs

**文件**：[reminder_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/reminder_service.rs)

改动：
1. `set` 方法：upsert 时同时写入 `sub_task_id`
2. `get` 方法：按 `task_id` 查询时，增加 `sub_task_id` 过滤（子任务提醒需同时匹配 `task_id` + `sub_task_id`）
3. `remove` 方法：支持按 `task_id` + `sub_task_id` 删除
4. `check_due` 方法：到期提醒结果中填充 `sub_task_id` / `sub_task_title`（从 `sub_tasks` 表 JOIN 查询）
5. `snooze` 方法：更新时保留 `sub_task_id`
6. `model_to_dto` 转换增加 `sub_task_id` 字段

**注意**：`get` 和 `remove` 的语义需要调整——子任务提醒的查询需同时匹配 `task_id` + `sub_task_id`，避免与任务提醒混淆。方案：`get` 增加 `sub_task_id: Option<String>` 参数；`remove` 同理。

---

### 步骤 5：创建 sub_task_service.rs

**文件**：`src-tauri/src/services/sub_task_service.rs`（新建）

```rust
//! 子任务服务（SeaORM 异步）

use std::sync::Arc;
use sea_orm::{ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set};
use crate::db::entities::sub_task::{ActiveModel, Column, Entity, Model};
use crate::db::models::sub_task::{SubTask, SubTaskInput, SubTaskUpdate};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

pub struct SubTaskService {
    db: Arc<DatabaseConnection>,
}

impl SubTaskService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self { Self { db } }

    /// 创建子任务
    pub async fn create(&self, input: SubTaskInput) -> CmdResult<SubTask> { ... }
    /// 列出任务的所有子任务（按 sort_order 排序）
    pub async fn list(&self, task_id: &str) -> CmdResult<Vec<SubTask>> { ... }
    /// 更新子任务（标题）
    pub async fn update(&self, id: &str, input: SubTaskUpdate) -> CmdResult<SubTask> { ... }
    /// 切换完成状态
    pub async fn toggle_complete(&self, id: &str) -> CmdResult<SubTask> { ... }
    /// 删除子任务
    pub async fn delete(&self, id: &str) -> CmdResult<()> { ... }
}
```

---

### 步骤 6：创建 commands/sub_task.rs

**文件**：`src-tauri/src/commands/sub_task.rs`（新建）

IPC 命令：
- `sub_task_create(input: SubTaskInput) -> SubTask`
- `sub_task_list(task_id: String) -> Vec<SubTask>`
- `sub_task_update(id: String, input: SubTaskUpdate) -> SubTask`
- `sub_task_toggle_complete(id: String) -> SubTask`
- `sub_task_delete(id: String) -> ()`

---

### 步骤 7：注册模块和命令

**文件**：[services/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/mod.rs)

改动：添加 `pub mod sub_task_service;`

**文件**：[commands/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/mod.rs)

改动：添加 `pub mod sub_task;`

**文件**：[lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)

改动：在 `invoke_handler` 中注册 5 个新命令（约第 191 行，`reminder_dismiss` 之后）：
```rust
commands::sub_task::sub_task_create,
commands::sub_task::sub_task_list,
commands::sub_task::sub_task_update,
commands::sub_task::sub_task_toggle_complete,
commands::sub_task::sub_task_delete,
```

---

### 步骤 8：创建前端类型

**文件**：`src/types/sub_task.ts`（新建）

```ts
export interface SubTask {
  id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface SubTaskInput {
  task_id: string;
  title: string;
}

export interface SubTaskUpdate {
  title?: string;
  is_completed?: boolean;
  sort_order?: number;
}
```

---

### 步骤 9：创建前端 hooks

**文件**：`src/hooks/useSubTasks.ts`（新建）

```ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { SubTask, SubTaskInput, SubTaskUpdate } from "@/types/sub_task";

export function useSubTasks(taskId: string | undefined) {
  return useQuery({
    queryKey: ["sub_tasks", taskId],
    queryFn: () => call<SubTask[]>("sub_task_list", { taskId: taskId! }),
    enabled: !!taskId,
  });
}

export function useCreateSubTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SubTaskInput) => call<SubTask>("sub_task_create", { input }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["sub_tasks", data.task_id] });
    },
  });
}

export function useDeleteSubTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("sub_task_delete", { id }),
    // 需要 task_id 来 invalidate，但 delete 命令只返回 ()，所以通过 onMutate 或 context 传递
  });
}

export function useToggleSubTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<SubTask>("sub_task_toggle_complete", { id }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["sub_tasks", data.task_id] });
    },
  });
}
```

---

### 步骤 10：创建 SubTaskList 组件

**文件**：`src/components/features/tasks/SubTaskList.tsx`（新建）

功能：
- 顶部输入框 + 回车/添加按钮创建子任务
- 每个子任务行：checkbox（点击切换完成状态）+ 标题文本 + 闹钟图标（Bell 按钮）+ 删除图标（Trash2 按钮）
- 闹钟图标点击：弹出 `ReminderDialog`（复用，传入 `subTaskId` prop）
- 删除图标点击：`toast.success("子任务已删除")` + 调用 `deleteSubTask`
- 已完成子任务：删除线 + 降低透明度
- 空状态：显示"暂无子任务，输入标题后按回车添加"

---

### 步骤 11：集成到 TaskDetailPanel

**文件**：[TaskDetailPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx)

改动：
1. 导入 `SubTaskList`
2. 在工作区 Tab 中，描述区域下方、附件区域上方插入 `<SubTaskList taskId={task.id} />`
3. 具体插入位置：`data-testid="workspace-description"` 的 `</div>` 之后、附件区域之前

---

### 步骤 12：更新 ReminderDialog 支持子任务

**文件**：[ReminderDialog.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/ReminderDialog.tsx)

改动：
1. Props 增加 `subTaskId?: string` 和 `subTaskTitle?: string`
2. 当 `subTaskId` 存在时：
   - 显示子任务标题而非任务标题
   - 调用 `reminder_set` 时传入 `sub_task_id: subTaskId`
   - 查询提醒时使用 `useReminder(task.id, subTaskId)`（见下方 hooks 改动）

**文件**：[useReminder.ts](file:///d:/Code/Rust/Vada/src/hooks/useReminder.ts)

改动：
1. `useReminder(taskId, subTaskId?)` — 增加可选 `subTaskId` 参数，传给后端 `reminder_get`
2. `useSetReminder` — 不变（`ReminderInput` 已含 `sub_task_id`）
3. `useRemoveReminder(taskId, subTaskId?)` — 增加可选 `subTaskId` 参数
4. 前端 `ReminderInput` 类型同步更新

**文件**：[reminder.ts](file:///d:/Code/Rust/Vada/src/types/reminder.ts)

改动：
1. `ReminderInput` 添加 `sub_task_id?: string`
2. `TaskReminder` 添加 `sub_task_id?: string | null`
3. `DueReminder` 添加 `sub_task_id?: string | null` 和 `sub_task_title?: string | null`

---

## 假设与决策

1. **子任务排序**：新建子任务 `sort_order` 使用当前最大 `sort_order + 1`，简单递增
2. **子任务提醒**：复用 `task_reminders` 表，`sub_task_id` 非空时表示子任务提醒；查询时需同时匹配 `task_id` + `sub_task_id`
3. **子任务删除**：硬删除（不软删除），提醒记录由轮询发现孤儿记录后自行跳过（不级联删除提醒）
4. **描述自动保存**：已实现，使用 `onBlur` 触发
5. **SubTaskList 组件位置**：描述下方、附件上方

---

## 验证步骤

1. **编译检查**：
   ```bash
   cargo check          # Rust 编译检查
   pnpm tsc -b          # TypeScript 检查
   ```

2. **测试**：
   ```bash
   cargo test           # Rust 测试（含新增 sub_task 测试）
   pnpm test:run        # 前端测试
   ```

3. **功能验证**：
   - 打开任务详情 → 工作区 Tab → 描述下方显示子任务输入框
   - 输入子任务标题 → 回车 → 子任务出现
   - 勾选 checkbox → 子任务显示删除线
   - 点击闹钟 → 设置提醒 → 到期弹窗正常
   - 点击删除 → Toast 提示"子任务已删除"
   - 关闭面板 → 重新打开 → 子任务数据持久化

4. **构建**：
   ```bash
   pnpm build           # 前端构建
   pnpm tauri build     # 完整打包
   ```