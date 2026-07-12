# T41 任务提醒功能 — 实施计划

## 摘要

开发任务提醒功能：任务台每个任务右侧增加闹钟图标，点击可设置提醒时间；到达提醒时间时桌面右下角弹出自定义提醒面板（含"完成"/"稍后提醒"按钮）；提醒时播放音效。

## 当前状态分析

### 已完成（上一轮会话）

| 模块 | 文件 | 状态 |
|------|------|------|
| 数据库迁移 | `src-tauri/migrations/0008_task_reminders.sql` | 已创建，已注册到 `migrations.rs` |
| SeaORM Entity | `src-tauri/src/db/entities/task_reminder.rs` | 已创建，已注册到 `entities/mod.rs` |
| DTO 模型 | `src-tauri/src/db/models/reminder.rs` | 已创建 |
| 业务服务 | `src-tauri/src/services/reminder_service.rs` | 已创建（set/get/remove/check_due/snooze） |
| IPC 命令 | `src-tauri/src/commands/reminder.rs` | 已创建，已注册到 `lib.rs` |
| 后台轮询 | `src-tauri/src/lib.rs` L71-L87 | 30 秒间隔检查到期提醒 |
| 前端类型 | `src/types/reminder.ts` | 已创建 |
| React Hooks | `src/hooks/useReminder.ts` | 已创建 |
| 提醒对话框 | `src/components/features/tasks/ReminderDialog.tsx` | 已创建 |
| 提醒弹窗 | `src/routes/ReminderPopup.tsx` | 已创建，路由已注册到 `App.tsx` |
| 任务项闹钟图标 | `src/components/features/tasks/TaskItem.tsx` | 已添加 Bell/BellRing 图标 |
| 全局事件监听 | `src/App.tsx` L41-L52 | 已监听 `reminder:due` 并调用 `reminder_show` |
| CSS 透明背景 | `src/styles/globals.css` L164-L169 | 已添加 `.reminder-popup-window` 样式 |
| 依赖 | `src-tauri/Cargo.toml` | `chrono` 已添加 |

### 待完成（本次计划）

1. **音效文件放置**：`docs/Reference/音效/Task-Reminder.mp3` 需复制到 `public/Task-Reminder.mp3`（`ReminderPopup.tsx` 中通过 `/Task-Reminder.mp3` 引用，需要 `public/` 目录）
2. **前端测试修复**：`CompletedTaskSection.test.tsx` 中 9 个测试用例因 `TaskItem` 组件新增 `useReminder` hook 缺少 `QueryClient` 而失败
3. **编译与测试验证**：`cargo check` + `cargo test` + `pnpm tsc -b` + `pnpm build` + `pnpm test:run`

## 实施步骤

### 步骤 1：复制音效文件到 public 目录

**文件**：创建 `public/Task-Reminder.mp3`

**操作**：
- 创建 `public/` 目录（如不存在）
- 将 `docs/Reference/音效/Task-Reminder.mp3` 复制到 `public/Task-Reminder.mp3`
- `ReminderPopup.tsx` L53 中 `new Audio("/Task-Reminder.mp3")` 在 Vite 构建时从 `public/` 目录提供静态文件

### 步骤 2：修复前端测试 — CompletedTaskSection.test.tsx

**问题**：`CompletedTaskSection` 渲染 `TaskItem`，`TaskItem` 内部调用 `useReminder(task.id)`（依赖 `useQuery`），测试环境缺少 `QueryClientProvider`。

**文件**：`src/components/features/tasks/__tests__/CompletedTaskSection.test.tsx`

**方案**：
- 引入 `QueryClient` 和 `QueryClientProvider` from `@tanstack/react-query`
- 创建 `createWrapper()` 辅助函数，返回 `QueryClientProvider` 包裹的组件
- 在所有 `render()` 调用外包裹 `QueryClientProvider`，或使用 `wrapper` 选项

**具体改动**：

```tsx
// 在文件顶部添加导入
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// 添加辅助函数
function createWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}
```

然后修改所有 `render()` 调用，添加 `{ wrapper: createWrapper() }` 选项。

**影响范围**：约 9 个测试用例，每个 `render()` 调用需添加 `wrapper` 选项。

### 步骤 3：编译与测试验证

运行以下命令确认所有改动通过：

```bash
# 后端
cd src-tauri && cargo check && cargo test

# 前端
pnpm tsc -b && pnpm build && pnpm test:run
```

### 步骤 4：更新文档

- `docs/ChangeLog.md`：记录 v2.5.9 版本变更（任务提醒功能完成）
- 同步更新 `src-tauri/tauri.conf.json` 的 `version` 和 `src-tauri/Cargo.toml` 的 `package.version`

## 假设与决策

- **音效文件路径**：Vite 项目通过 `public/` 目录提供静态资源，`/Task-Reminder.mp3` 在构建后自动映射到 `public/Task-Reminder.mp3`
- **测试修复策略**：使用 `wrapper` 选项而非在每个测试中手动包裹 `QueryClientProvider`，保持测试代码简洁
- **不新增测试**：本次仅修复已有测试，不新增提醒功能相关测试（作为后续任务）

## 验证步骤

1. `cargo check` — Rust 编译通过
2. `cargo test` — 155 个 Rust 测试通过
3. `pnpm tsc -b` — TypeScript 类型检查通过
4. `pnpm build` — Vite 构建通过
5. `pnpm test:run` — 541 个前端测试通过（含修复后的 9 个）
6. 手动验证（可选）：`pnpm tauri dev` 启动后设置任务提醒，验证到期弹窗