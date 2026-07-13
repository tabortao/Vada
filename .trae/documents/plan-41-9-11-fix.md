# 计划：41-9 收件箱附件上传 + 41-11 提醒完成/显示修复

## 概述

修复 2 个 bug：
- **41-9**：收件箱任务编辑时无法上传附件；详情面板附件展示缺少 `readonly`
- **41-11**：提醒弹窗"完成"按钮不生效；子任务提醒不显示父任务信息；窗口高度/按钮尺寸问题

---

## 当前状态分析

### 41-9 问题定位

| 文件 | 行号 | 问题 |
|------|------|------|
| [TaskFormDialog.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx) | 196-217 | 编辑模式下仅当 `hasProject` 时显示 `AttachmentPanel`，收件箱任务显示"需先关联项目" |
| [TaskDetailPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx) | 279-284 | 收件箱附件的 `AttachmentPanel` 缺少 `readonly` prop，导致显示上传区域 |

**根因**：41-9 之前只实现了收件箱任务详情面板查看附件，但编辑对话框的附件上传逻辑仍要求 `hasProject`。

### 41-11 问题定位

| 文件 | 行号 | 问题 |
|------|------|------|
| [App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx) | 43-47 | `reminder:due` 监听器仅传 `taskId`/`taskTitle`，丢弃了 `sub_task_id`/`sub_task_title` |
| [reminder.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/reminder.rs) | 57-107 | `reminder_show` 命令参数不含 `sub_task_id`/`sub_task_title`，创建 `DueReminder` 时硬编码 `None` |
| [ReminderPopup.tsx](file:///d:/Code/Rust/Vada/src/routes/ReminderPopup.tsx) | 70-86 | `handleComplete` 只调用 `task_complete`，子任务提醒时需调用 `sub_task_toggle_complete` |
| [ReminderPopup.tsx](file:///d:/Code/Rust/Vada/src/routes/ReminderPopup.tsx) | 158-162 | 仅显示 `data.task_title`，子任务提醒时需显示父任务 + 子任务 |
| [reminder.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/reminder.rs) | 16-17 | 窗口固定 380×220，不可调整大小 |
| [ReminderPopup.tsx](file:///d:/Code/Rust/Vada/src/routes/ReminderPopup.tsx) | 170-171 | "完成"按钮使用 `flex-1` 导致过宽 |

---

## 详细变更计划

### 步骤 1：41-9 — TaskFormDialog 支持收件箱附件上传

**文件**：[TaskFormDialog.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx)

**修改**：行 196-217，将附件区域的条件从 `hasProject` 改为始终显示 `AttachmentPanel`，收件箱任务使用 `projectId="_inbox_"`。

```tsx
// 修改前（行 197-217）
{isEditing && task && (
  <div className="space-y-1.5">
    <p className="...">任务附件</p>
    {hasProject ? (
      <AttachmentPanel projectId={projectId} taskId={task.id} title={`任务附件：${task.title}`} />
    ) : (
      <Empty icon={...} title="需先关联项目" desc="将任务关联到项目后，可上传和管理附件" />
    )}
  </div>
)}

// 修改后
{isEditing && task && (
  <div className="space-y-1.5">
    <p className="...">任务附件</p>
    <AttachmentPanel
      projectId={hasProject ? projectId : "_inbox_"}
      taskId={task.id}
      title={`任务附件：${task.title}`}
    />
  </div>
)}
```

### 步骤 2：41-9 — TaskDetailPanel 收件箱附件加 readonly

**文件**：[TaskDetailPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx)

**修改**：行 279-284，给收件箱的 `AttachmentPanel` 添加 `readonly` prop。

```tsx
// 修改前
<AttachmentPanel projectId="_inbox_" taskId={task.id} title="收件箱附件" />

// 修改后
<AttachmentPanel projectId="_inbox_" taskId={task.id} title="收件箱附件" readonly />
```

### 步骤 3：41-11 — reminder_show 命令支持子任务参数

**文件**：[reminder.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/reminder.rs)

**修改**：`reminder_show` 函数签名增加 `sub_task_id` 和 `sub_task_title` 可选参数，创建 `DueReminder` 时传入。

```rust
// 修改前
pub async fn reminder_show(
    app: AppHandle,
    task_id: String,
    task_title: String,
) -> Result<(), String> {
    // ...
    DueReminder {
        task_id,
        task_title,
        remind_at: now,
        sub_task_id: None,
        sub_task_title: None,
    },
}

// 修改后
pub async fn reminder_show(
    app: AppHandle,
    task_id: String,
    task_title: String,
    sub_task_id: Option<String>,
    sub_task_title: Option<String>,
) -> Result<(), String> {
    // ...
    DueReminder {
        task_id,
        task_title,
        remind_at: now,
        sub_task_id,
        sub_task_title,
    },
}
```

### 步骤 4：41-11 — App.tsx 传递子任务信息

**文件**：[App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx)

**修改**：行 43-47，`reminder:due` 监听器传递 `subTaskId` 和 `subTaskTitle`。

```tsx
// 修改前
void call("reminder_show", {
  taskId: e.payload.task_id,
  taskTitle: e.payload.task_title,
});

// 修改后
void call("reminder_show", {
  taskId: e.payload.task_id,
  taskTitle: e.payload.task_title,
  subTaskId: e.payload.sub_task_id ?? null,
  subTaskTitle: e.payload.sub_task_title ?? null,
});
```

### 步骤 5：41-11 — ReminderPopup 支持子任务完成 + 显示父任务

**文件**：[ReminderPopup.tsx](file:///d:/Code/Rust/Vada/src/routes/ReminderPopup.tsx)

**修改 1**：`handleComplete` — 子任务提醒时调用 `sub_task_toggle_complete` 而非 `task_complete`。

```tsx
// 修改前
const handleComplete = async () => {
  if (!data || completing) return;
  setCompleting(true);
  try {
    await call("task_complete", { id: data.task_id });
  } catch (e) { ... }
  // ...
};

// 修改后
const handleComplete = async () => {
  if (!data || completing) return;
  setCompleting(true);
  try {
    if (data.sub_task_id) {
      await call("sub_task_toggle_complete", { id: data.sub_task_id });
    } else {
      await call("task_complete", { id: data.task_id });
    }
  } catch (e) { ... }
  // ...
};
```

**修改 2**：任务内容显示 — 子任务提醒时显示父任务标题 + 子任务标题。

```tsx
// 修改前
<p className="line-clamp-2 text-sm text-muted-foreground">
  {data.task_title}
</p>

// 修改后
<p className="line-clamp-2 text-sm text-muted-foreground">
  {data.sub_task_id ? (
    <>
      <span className="text-muted-foreground/60">{data.task_title}</span>
      <span className="mx-1 text-muted-foreground/40">›</span>
      <span className="font-medium text-foreground">{data.sub_task_title}</span>
    </>
  ) : (
    data.task_title
  )}
</p>
```

### 步骤 6：41-11 — 窗口高度自适应 + 按钮尺寸固定

**文件**：[reminder.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/reminder.rs)

**修改**：移除固定高度，改为 `min_height`。

```rust
// 修改前
const POPUP_HEIGHT: f64 = 220.0;
// ...
.inner_size(POPUP_WIDTH, POPUP_HEIGHT)
.resizable(false)

// 修改后
const POPUP_MIN_HEIGHT: f64 = 180.0;
// ...
.min_inner_size(POPUP_WIDTH, POPUP_MIN_HEIGHT)
.resizable(true)
```

**文件**：[ReminderPopup.tsx](file:///d:/Code/Rust/Vada/src/routes/ReminderPopup.tsx)

**修改**：将 `h-screen w-screen` 改为 `min-h-screen w-screen`，底部按钮区分主次。

```tsx
// 修改前
<div className="flex h-screen w-screen items-end justify-end bg-transparent">

// 修改后
<div className="flex min-h-screen w-screen items-end justify-end bg-transparent">
```

**修改**：按钮样式 — "完成"不 flex-1，"稍后提醒"固定宽度。

```tsx
// 修改前
<Button size="sm" className="flex-1 bg-primary hover:bg-primary/90" ...>

// 修改后
<Button size="sm" className="bg-primary hover:bg-primary/90" ...>
```

---

## 验证步骤

1. `cargo check` → 零错误
2. `cargo test` → 全部通过
3. `pnpm tsc -b` → 零错误
4. `pnpm build` → 成功
5. `pnpm test:run` → 全部通过
6. `pnpm tauri build` → 成功生成 .exe