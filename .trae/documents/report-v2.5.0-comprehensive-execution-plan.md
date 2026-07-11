# 报告模块 v2.5.0 综合实施计划 — T-1028 修复 + T-1029 前端 UI 全面重构

> 计划日期：2026-07-11
> 目标版本：v2.5.0（数据格式不兼容 → MAJOR.MINOR bump）
> 任务来源：用户 /plan 综合需求（项目范围选择 / UI 重构 / 模板管理 / 双栏布局 / 文件存储 / 实时编辑 / 版本历史 / Sonner toast）
> 前置：v2.4.0 报告模块 T-1027 全部完成（14 个 IPC + 模板编辑 + AI 一键生成）
> 范围：**一次会话完成** T-1028 后端修复 + T-1029 前端全面重构
> 替代旧计划：[report-module-v2.5.0-t1028-t1029-plan.md](file:///d:/Code/Rust/Vada/.trae/documents/report-module-v2.5.0-t1028-t1029-plan.md) 和 [report-module-v2.5.0-full-execution-plan.md](file:///d:/Code/Rust/Vada/.trae/documents/report-module-v2.5.0-full-execution-plan.md)

---

## 一、Summary

按 v2.5.0 计划分 **3 个阶段** 实施，每阶段独立可验证：

**阶段 A — T-1028 后端修复（让代码编译通过）**（3 步，~10 min）
- A.1 修复 [lib.rs:17-23](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L17-L23)：`AppState` 新增 `data_dir: PathBuf` + setup 阶段注入
- A.2 修复 [lib.rs:44](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L44)：`db::migrations::run(&pool, &data_dir)` 补第二参
- A.3 修复 [commands/report.rs:19,25,35,46,52,61,69,78,96](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs#L19)：9 处 `ReportService::new(state.sea.clone())` 改为 `ReportService::new(state.sea.clone(), state.data_dir.clone())`

**阶段 B — 后端补 4 个新 IPC**（2 步，~15 min）
- B.1 [commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) 末尾追加 4 个新 IPC：`report_get_content` / `report_update_content` / `report_versions_list` / `report_restore_version`
- B.2 [lib.rs:130-139](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L130-L139) `invoke_handler!` 注册 4 个新命令
- **验证**：`cargo test --lib` ≥144 通过（140 + 12 新增 + 0 编译错误）

**阶段 C — T-1029 前端全面重构**（12 步，~3 h）
- C.1 安装 sonner：`pnpm add sonner`
- C.2 [App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx) 挂 `<Toaster richColors position="top-right" />`
- C.3 [types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts)：移除 `content_md`，新增 `file_size` / `title` / `updated_at` / `ReportContent` / `ReportVersion` / `ProjectScope`
- C.4 [hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts)：新增 4 个 hook（`useReportContent` / `useUpdateReportContent` / `useReportVersions` / `useRestoreReportVersion`）
- C.5 [lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts)：导出 `defaultTemplates: Record<ReportType, string>`（从 Reports.tsx 抽离）
- C.6 新增 [ProjectScopePicker.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ProjectScopePicker.tsx) — 顶部项目范围选择器
- C.7 新增 [ReportHistoryPanel.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportHistoryPanel.tsx) — 左栏历史报告列表 + 搜索 + 过滤
- C.8 新增 [ReportViewer.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportViewer.tsx) — 右栏查看/编辑/自动保存
- C.9 新增 [ReportVersionHistory.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportVersionHistory.tsx) — 版本历史 Dialog
- C.10 新增 [TemplateManagerTab.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\TemplateManagerTab.tsx) — 模板管理独立 Tab
- C.11 重写 [routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — 双栏布局 + 项目范围 + 模板 Tab
- C.12 降级 [ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) 为「新建报告向导」

**阶段 D — 文档与版本号**（1 步，~5 min）
- D.1 [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) v2.5.0 段
- D.2 [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) T-1028 + T-1029 任务卡
- D.3 [tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) version 同步 2.5.0

---

## 二、Current State Analysis

### 后端已完成（v2.5.0 / T-1028 主体已写完）

| 文件 | 状态 | 行数 |
|------|------|------|
| [migrations/0007_drop_report_content_md_and_versions.sql](file:///d:/Code/Rust/Vada/src-tauri/migrations/0007_drop_report_content_md_and_versions.sql) | ✅ 已建 | 60 |
| [db/migrations.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/migrations.rs) | ✅ 自定义钩子 + 12 个测试 | 250 |
| [db/entities/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/report.rs) | ✅ 新字段（无 content_md） | 56 |
| [db/entities/report_version.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/report_version.rs) | ✅ 已建 | 41 |
| [db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs) | ✅ 含 ReportContent/ReportVersion | 329 |
| [services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) | ✅ 重构 + 12 个新方法 | 1837 |

### 后端阻塞 bug（3 处，阶段 A 修复）

| # | 位置 | 问题 | 修复 |
|---|------|------|------|
| 1 | [lib.rs:17-23](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L17-L23) `AppState` | 无 `data_dir` 字段 | 加 `pub data_dir: PathBuf` + 导入 `PathBuf` |
| 2 | [lib.rs:44](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L44) | `db::migrations::run(&pool)` 缺第二参 | 改为 `db::migrations::run(&pool, &data_dir)` |
| 3 | [commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) | 9 处 `ReportService::new(state.sea.clone())` | 全部补 `state.data_dir.clone()` 第二参 |

### 前端现状（v2.4.0 旧形态，阶段 C 全面重写）

| 文件 | 现状 | v2.5.0 需改造 |
|------|------|---------------|
| [types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) | 含 `content_md: Option<string>`（已删） | 移除 + 新增 `ReportContent` / `ReportVersion` / `ProjectScope` |
| [hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) | 11 个 hook，缺 content/versions | 新增 4 个 |
| [App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx) | 仅 `<ConfirmHost />` | 加 `<Toaster richColors position="top-right" />` |
| [routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) | 4 档 Tab + 编辑器 + 简单历史列表 | 整体重写：双栏 + 项目范围 + 搜索/过滤 + 模板 Tab |
| [ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) | 读 `existing?.content_md`（已删） | 降级为「新建向导」；查看/编辑搬到 ReportViewer |
| [ReportList.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportList.tsx) | 用 `confirm()` 删 | 改 `useConfirm()` + Sonner toast |
| `package.json` | 无 sonner | `pnpm add sonner` |
| 缺失 | 无自动保存 / 无版本历史 UI | 新增 `ReportViewer` + `ReportVersionHistory` |

### 测试现状
- 后端 132 个测试通过（v2.4.0 = `cargo test` 全部 PASS）
- 报告 service 含 12 个单测（v2.4.0 含 aggregate 8 个 + CRUD 4 个）
- 本次目标：+12 个新测试 = 144 通过

### 关键约束
- T-1028 完成后，前端 UI 仍能读 `content_md`（虽然 DB 不再有此字段，DTO 中也移除）；**等 T-1029 完成后**前端切到 `report_get_content` 读文件
- 最低要求：T-1028 不破坏 `pnpm tauri build`（tsc + cargo + tauri 都通过）
- 过渡期：`ReportPreview` 组件用 `content ?? ""` 已能容忍 content_md 缺失

---

## 三、Proposed Changes（按依赖顺序，~18 步）

### 阶段 A：T-1028 后端编译修复

#### Step A.1：修改 [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) — AppState.data_dir

**改动**（3 处）：

```rust
// 1) lib.rs:3 附近 — 加 import
use std::path::PathBuf;

// 2) lib.rs:17-23 — AppState 加字段
pub struct AppState {
    pub db: Arc<DbPool>,
    pub sea: Arc<DatabaseConnection>,
    pub settings: Arc<SettingsService>,
    pub data_dir: PathBuf,  // ← 新增
}

// 3) lib.rs:44 — migrations::run 补参
db::migrations::run(&pool, &data_dir).expect("数据库迁移失败");

// 4) lib.rs:57-61 — app.manage 补字段
app.manage(AppState {
    db: pool.clone(),
    sea: Arc::new(sea),
    settings: settings_service,
    data_dir: data_dir.clone(),  // ← 新增
});
```

**验证**：`cargo check` 错误数应从 9 减到 8（剩 commands/report.rs 的 9 处 ReportService::new 编译错）

#### Step A.2：修改 [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) — 全部 ReportService::new 加 data_dir

**改动**：9 处 `ReportService::new(state.sea.clone())` → `ReportService::new(state.sea.clone(), state.data_dir.clone())`

| 行 | 命令 |
|---|------|
| 19 | `report_create` |
| 25 | `report_get` |
| 35 | `report_list` |
| 46 | `report_update` |
| 52 | `report_delete` |
| 61 | `report_render` |
| 70 | `report_mark_polished` |
| 78 | `report_stats` |
| 96 | `report_aggregate` |

**实现方式**：用 `replace_all` 工具一次性替换
- `old_string`: `ReportService::new(state.sea.clone())`
- `new_string`: `ReportService::new(state.sea.clone(), state.data_dir.clone())`
- `replace_all`: true

**验证**：`cargo check` → 0 错误

#### Step A.3：cargo test 验证后端编译

```bash
cd src-tauri
cargo check                    # 0 错误
cargo test --lib               # 144 通过（132 + 12 新增）
cargo clippy --lib             # 0 警告
```

---

### 阶段 B：补 4 个新 IPC

#### Step B.1：修改 [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) — 末尾追加 4 个 IPC

**改动**（在 `report_aggregate` 函数后追加）：

```rust
/// 读报告内容（从 .md 文件）
#[tauri::command]
pub async fn report_get_content(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<crate::db::models::report::ReportContent> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
        .get_content(&id).await
}

/// 更新报告内容（写 .md 文件 + 留版本快照）
#[tauri::command]
pub async fn report_update_content(
    state: State<'_, AppState>,
    id: String,
    content_md: String,
) -> CmdResult<Report> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
        .update_content(&id, &content_md).await
}

/// 列出版本历史（DESC）
#[tauri::command]
pub async fn report_versions_list(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<Vec<crate::db::models::report::ReportVersion>> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
        .list_versions(&id).await
}

/// 恢复指定版本
#[tauri::command]
pub async fn report_restore_version(
    state: State<'_, AppState>,
    id: String,
    version_id: String,
) -> CmdResult<Report> {
    ReportService::new(state.sea.clone(), state.data_dir.clone())
        .restore_version(&id, &version_id).await
}
```

#### Step B.2：修改 [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) — 注册 4 个新 IPC

**改动**：在 [lib.rs:130-139](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L130-L139) report IPC 段末尾追加：

```rust
commands::report::report_create,
commands::report::report_get,
commands::report::report_list,
commands::report::report_update,
commands::report::report_delete,
commands::report::report_render,
commands::report::report_mark_polished,
commands::report::report_stats,
commands::report::report_placeholders_list,
commands::report::report_aggregate,
commands::report::report_get_content,           // ← 新增
commands::report::report_update_content,        // ← 新增
commands::report::report_versions_list,         // ← 新增
commands::report::report_restore_version,       // ← 新增
```

**验证**：`cargo test --lib` 通过（端到端 IPC 链路通了）

---

### 阶段 C：T-1029 前端全面重构

#### Step C.1：安装 sonner

```bash
cd d:\Code\Rust\Vada
pnpm add sonner
```

#### Step C.2：修改 [src/App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx) — 挂 `<Toaster />`

**改动**（在 ConfirmHost 旁加 Toaster）：

```tsx
import { Toaster } from "sonner";
// ...
return (
  <>
    <Routes>...</Routes>
    <ConfirmHost />
    <Toaster richColors position="top-right" />  // ← 新增
  </>
);
```

#### Step C.3：修改 [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) — 适配新 DTO

**改动**：
1. `Report` 接口：移除 `content_md`，新增 `file_size` / `title` / `updated_at`；`file_path` 改 `string`（去 ?）
2. 新增 `ReportContent` / `ReportVersion` / `ProjectScope` 接口

```typescript
export interface Report {
  id: string;
  project_id?: string | null;
  report_type: ReportType | string;
  period_start: string;
  period_end: string;
  file_path: string;  // v2.5.0 必填
  file_size?: number | null;
  title?: string | null;
  ai_polished: number;
  generated_at: string;
  updated_at?: string | null;
  status?: ReportStatus | string | null;
}

export interface ReportContent {
  report_id: string;
  content_md: string;
  file_size: number;
}

export interface ReportVersion {
  id: string;
  report_id: string;
  content_md: string;
  reason: "initial" | "edit" | "ai_polish" | "restore";
  created_at: string;
  created_by?: "user" | "ai" | "system" | null;
}

export type ProjectScope =
  | { kind: "all" }
  | { kind: "project"; project_id: string };
```

**同时清理**：`ReportInput` / `ReportUpdateInput` 也对应调整（移除 content_md 字段或保留为可选 legacy 字段）。

#### Step C.4：修改 [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) — 新增 4 个 hook

**改动**（在文件末尾追加）：

```typescript
import type { ReportContent, ReportVersion } from "@/types/report";

/** 读报告 .md 内容 */
export function useReportContent(id: string | undefined) {
  return useQuery({
    queryKey: ["reports", "content", id],
    queryFn: () => call<ReportContent>("report_get_content", { id: id! }),
    enabled: !!id,
    staleTime: 1000 * 30,
  });
}

/** 自动保存（写 .md + 留版本快照） */
export function useUpdateReportContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, content_md }: { id: string; content_md: string }) =>
      call<Report>("report_update_content", { id, content_md }),
    onSuccess: (r) => {
      qc.setQueryData(["reports", "get", r.id], r);
      qc.invalidateQueries({ queryKey: ["reports", "content", r.id] });
      qc.invalidateQueries({ queryKey: ["reports", "list"] });
    },
  });
}

/** 版本历史 */
export function useReportVersions(id: string | undefined) {
  return useQuery({
    queryKey: ["reports", "versions", id],
    queryFn: () => call<ReportVersion[]>("report_versions_list", { id: id! }),
    enabled: !!id,
  });
}

/** 恢复版本 */
export function useRestoreReportVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, version_id }: { id: string; version_id: string }) =>
      call<Report>("report_restore_version", { id, version_id }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["reports", "content", r.id] });
      qc.invalidateQueries({ queryKey: ["reports", "versions", r.id] });
      qc.setQueryData(["reports", "get", r.id], r);
    },
  });
}
```

#### Step C.5：修改 [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) — 导出 defaultTemplates

**改动**（在文件末尾追加）：

```typescript
import type { ReportType } from "@/types/report";

/** 4 套默认模板（v2.5.0：从 Reports.tsx 抽离） */
export const defaultTemplates: Record<ReportType, string> = {
  weekly: `# 周报（{{报告周期}}）

## 本周完成
{{本周完成任务}}

## 进行中
{{进行中任务}}

## 下周计划
{{下周计划任务}}

## 数据汇总
- 任务完成率：{{任务完成率}}
- 专注时长：{{专注总时长}} 分钟
- 能量均值：{{能量均值}}
`,
  monthly: `# 月报（{{报告周期}}）

## 本月完成
{{本月完成任务}}

## 项目状态
{{项目阶段}}

## 收款情况
- 合同金额：{{合同金额}}
- 已收款：{{已收金额}}
- 待收款：{{待收款}}
`,
  yearly: `# 年报（{{报告周期}}）

## 年度项目
{{年度项目列表}}

## 年度数据
- 总任务：{{总任务}}
- 完成率：{{任务完成率}}
`,
  adhoc: `# 报告（{{报告周期}}）

## 内容
{{自定义内容}}
`,
};
```

**配套**：[routes/Reports.tsx:189-289](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx#L189-L289) `defaultTemplateFor` 函数**删除**，改用 `defaultTemplates[reportType]`。

#### Step C.6：新增 [src/components/features/reports/ProjectScopePicker.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ProjectScopePicker.tsx)

**职责**：顶部 Select 切换「全部项目 / 具体项目」

**API**：
```typescript
interface ProjectScopePickerProps {
  value: ProjectScope;
  onChange: (v: ProjectScope) => void;
}
```

**实现要点**：
- 用 `useProjectList()` 拉项目
- Select 默认「全部项目」
- 选具体项目 → `<SelectItem value={p.id}>` 一行一项
- `data-testid="project-scope-picker"`

**测试**（3 个）：
- 渲染「全部项目」/ 项目列表
- onChange({ kind: "all" })
- onChange({ kind: "project", project_id: "p1" })

#### Step C.7：新增 [src/components/features/reports/ReportHistoryPanel.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportHistoryPanel.tsx)

**职责**：双栏布局的左栏 — 历史报告列表 + 搜索 + 过滤

**API**：
```typescript
interface ReportHistoryPanelProps {
  scope: ProjectScope;
  onSelect: (r: Report) => void;
  selectedId?: string;
}
```

**实现要点**：
- 顶部搜索框（按 title / project_name 模糊匹配）
- 类型 Select（全部 / 周报 / 月报 / 年报 / 临时）
- 状态 Select（全部 / 草稿 / 已定稿 / 归档）
- 列表项：标题 + 周期 + 项目名（关联项目时）+ 状态 Badge + 更新时间
- 空数据 → `<Empty />` 组件
- 选中态高亮（边框 primary）
- `data-testid="report-history-panel"`

**测试**（5 个）：
- 渲染搜索框 + 列表
- 搜索过滤 title
- 类型/状态过滤
- 点击 → onSelect(r)
- 空数据 → Empty

#### Step C.8：新增 [src/components/features/reports/ReportViewer.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportViewer.tsx)

**职责**：双栏布局的右栏 — 报告查看/编辑/版本历史

**API**：
```typescript
interface ReportViewerProps {
  report: Report;
  onDeleted?: () => void;
}
```

**实现要点**：
- 用 `useReportContent(report.id)` 拉 markdown
- 顶部工具栏：状态徽章 + 周期 + 项目 + 4 个按钮（[预览] [编辑] [历史] [复制内容]）
- **默认 Markdown 预览**（与 ReportPreview.tsx 复用）
- 切到「编辑」→ Textarea + 2s 防抖自动保存（`useUpdateReportContent`）
- 「历史」→ 弹 Dialog 显示 `ReportVersionHistory`（Step C.9）
- 「复制内容」→ `navigator.clipboard.writeText(content)` + toast
- `data-testid="report-viewer"`

**测试**（6 个）：
- 默认显示预览
- 切到编辑 → Textarea 出现
- 编辑 2s 后调 useUpdateReportContent
- 切回预览 → 显示最新内容
- 点「历史」→ 弹 Dialog
- 点「复制」→ 调 clipboard

#### Step C.9：新增 [src/components/features/reports/ReportVersionHistory.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportVersionHistory.tsx)

**职责**：Dialog 内显示版本历史 + 恢复

**API**：
```typescript
interface ReportVersionHistoryProps {
  reportId: string;
  onClose: () => void;
}
```

**实现要点**：
- 用 `useReportVersions(reportId)` 拉列表
- 列表项：时间（相对 + 绝对） + reason Badge + 内容预览（前 200 字）
- 每行「恢复此版本」按钮 → 调 `useRestoreReportVersion` + toast
- Dialog 标题：版本历史（N 条）
- `data-testid="report-version-history"`

**测试**（3 个）：
- 列出版本 DESC
- 点「恢复」→ 调 mutation
- 恢复后 toast 成功

#### Step C.10：新增 [src/components/features/reports/TemplateManagerTab.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\TemplateManagerTab.tsx)

**职责**：「模板管理」独立 Tab（与「生成报告」平级）

**API**：
```typescript
// 无 props（自管理状态）
```

**实现要点**：
- 4 个模板（weekly / monthly / yearly / adhoc）用 Tabs 切换
- 每个模板：Textarea（等宽字体）+ 字符计数 + 「保存」+ 「恢复默认」按钮
- 模板存 `localStorage["vada-report-templates"]`（KISS：暂不入 DB）
- 顶部说明文字「模板保存到本地浏览器，仅本机可见」
- `data-testid="template-manager"`

**测试**（4 个）：
- 4 个模板 Tab 切换
- 编辑模板 → 字符计数更新
- 点「恢复默认」→ 内容回到 `defaultTemplates`
- localStorage 持久化

#### Step C.11：重写 [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — 双栏布局

**新结构**：
```
TopBar (title="报告中心" + 统计徽章)
├── Tabs: ["生成报告" / "模板管理"]
│
├── TabsContent "生成报告":
│   ├── 顶部工具栏:
│   │   ├── <ProjectScopePicker />         ← 全部项目 / 具体项目
│   │   ├── <PeriodRangePicker />          ← 现有 v2.4.0 组件
│   │   ├── <AutoGenerateButton />         ← 现有 v2.4.0 组件
│   │   └── 当前 scope 显示
│   │
│   ├── 双栏布局 (grid-cols-1 lg:grid-cols-[1fr_2fr]):
│   │   ├── 左: <ReportHistoryPanel />     ← 新 Step C.7
│   │   └── 右: 选中报告时 <ReportViewer />|未选中时 <NewReportWizard />
│
└── TabsContent "模板管理":
    └── <TemplateManagerTab />             ← 新 Step C.10
```

**关键状态**：
- `scope: ProjectScope`（默认 `{ kind: "all" }`）
- `selectedReportId: string | null`
- `activeTab: "generate" | "templates"`（默认 generate）

**改动要点**：
- 移除 4 档 Tab（weekly / monthly / yearly / adhoc）— 改为 PeriodRangePicker 内层切换类型
- 移除 `defaultTemplateFor`（移到 lib/report.ts 的 `defaultTemplates` 导出）
- 移除原 `previewReport` 状态（ReportViewer 自带）
- 移除「+ 新建」按钮文案

**测试更新**（在 src/routes/__tests__/Reports.test.tsx 中调整）：
- 移除 4 档 Tab 切换测试
- 新增 ProjectScopePicker 渲染测试
- 新增双栏布局测试（ReportHistoryPanel + ReportViewer 同时存在）

#### Step C.12：降级 [src/components/features/reports/ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) → 「新建报告向导」

**保留**：占位符面板 + 模板 Textarea + 实时预览 + 「AI 润色」+ 「保存」

**移除**：
- 读 `existing?.content_md`（字段已删）→ 仅作「新建」用，defaultTemplate 从 localStorage 读
- AI 润色时调 `report_update`（status 改用）— 改为调 `report_render`（已支持覆盖）

**API 调整**：
```typescript
interface ReportEditorProps {
  reportType: ReportType;
  periodStart: string;
  periodEnd: string;
  placeholders: Placeholder[];
  defaultTemplate: string;
  values: Record<string, string | number | boolean | null>;
  projectId?: string | null;
  title?: string;
  onSaved?: (r: Report) => void;
}
```

**测试**（保留 + 调整 1）：
- 删除「calls render on save click」（已迁到 ReportViewer）
- 调整 defaultTemplate 从 props 注入（不再读 existing.content_md）

---

### 阶段 D：文档与版本号

#### Step D.1：更新 [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)

**新增 v2.5.0 段**（中文 Keep a Changelog 风格）：

```markdown
## [2.5.0] - 2026-07-11

### ⚠️ BREAKING CHANGES
- 报告内容从 SQLite `content_md` 列迁出到磁盘 .md 文件
- DB `reports` 表移除 `content_md` 列，新增 `file_size` / `title` / `updated_at`
- 新增 `report_versions` 表（版本历史）
- 升级前：老数据自动迁移到 `${data_dir}/reports/legacy/${id}.md`

### Added
- 报告查看器：默认 Markdown 预览，编辑模式 2s 防抖自动保存
- 版本历史：每次编辑/AI 润色/恢复自动留快照，支持查看与恢复
- 项目范围选择：报告可按「全部项目 / 具体项目」过滤
- 模板管理独立 Tab：4 套模板可视化编辑，存 localStorage
- Sonner toast 全局通知

### Changed
- 报告页面双栏布局：左历史列表（搜索+过滤），右查看器/编辑器
- 报告列表从「4 档 Tab」改为「项目范围 + 时间范围」组合

### Fixed
- N/A
```

#### Step D.2：更新 [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) — T-1028 + T-1029 任务卡

**新增 2 个任务卡**（沿用 v2.4.0 任务卡风格）：
- T-1028 卡片（后端文件 IO + 版本历史）
- T-1029 卡片（前端 UI 重构 + Sonner）

#### Step D.3：同步版本号

- [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `"version": "2.5.0"`
- [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) `version = "2.5.0"`

---

## 四、文件清单（~17 个改动）

### 后端（3 个文件，阶段 A + B）
1. ✏️ [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) — AppState.data_dir + migrations::run 补参 + 4 个新 IPC 注册
2. ✏️ [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) — 9 处构造补参 + 4 个新 IPC 函数

### 前端（12 个文件，阶段 C）
3. ✏️ [package.json](file:///d:/Code/Rust/Vada/package.json) — 加 `sonner` 依赖
4. ✏️ [src/App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx) — 挂 `<Toaster />`
5. ✏️ [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) — 调整 + 新增
6. ✏️ [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) — 新增 4 个 hook
7. ➕ [src/components/features/reports/ProjectScopePicker.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ProjectScopePicker.tsx)
8. ➕ [src/components/features/reports/ReportHistoryPanel.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportHistoryPanel.tsx)
9. ➕ [src/components/features/reports/ReportViewer.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportViewer.tsx)
10. ➕ [src/components/features/reports/ReportVersionHistory.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportVersionHistory.tsx)
11. ➕ [src/components/features/reports/TemplateManagerTab.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\TemplateManagerTab.tsx)
12. ✏️ [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — 整体重写
13. ✏️ [src/components/features/reports/ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) — 降级
14. ✏️ [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) — 导出 defaultTemplates

### 文档（3 个，阶段 D）
15. ✏️ [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) — v2.5.0 段
16. ✏️ [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) — T-1028 + T-1029 任务卡
17. ✏️ [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) — version 同步 2.5.0

### 测试文件（5 个新增 + 1 个调整）
- ➕ ProjectScopePicker.test.tsx
- ➕ ReportHistoryPanel.test.tsx
- ➕ ReportViewer.test.tsx
- ➕ ReportVersionHistory.test.tsx
- ➕ TemplateManagerTab.test.tsx
- ✏️ Reports.test.tsx（调整 4 档 Tab 测试 → 双栏 + 范围选择）
- ✏️ ReportEditor.test.tsx（删除 render save click 测试）

---

## 五、Assumptions & Decisions

| ID | 决策 | 理由 |
|----|------|------|
| **D-201** | 模板存 `localStorage`（不入 DB） | KISS：模板是用户偏好，不跨设备共享；settings.report_templates 字段可后续扩展 |
| **D-202** | 自动保存用 2s 防抖 | 用户停顿 2s 触发写盘；debounce 用 useEffect + setTimeout 自实现（5 行） |
| **D-203** | ProjectScope 限定「全部项目 / 具体项目」二选一 | 收件箱视为 `project_id = null`（与"全部"合并） |
| **D-204** | ReportViewer 默认预览模式 | 用户点击"编辑"按钮才进入编辑（与「查看」语义分离） |
| **D-205** | Sonner 配置 `richColors` + `position="top-right"` | 与现有应用 UI 一致 |
| **D-206** | 不实现版本上限 20 条裁剪 | 留 v2.6 配套；当前版本快照只增不裁，DB 体积风险可控 |
| **D-207** | 不做版本预览 diff | 简单展示内容前 200 字 + 「恢复」按钮；diff UI 复杂度高，留 v2.6 |
| **D-208** | 报告搜索仅按 `title` 模糊匹配 | 简单实现；项目名匹配通过 join（前端 filter） |
| **D-209** | ReportEditor 降级而非删除 | ReportEditor 仍是「新建报告向导」，避免引入新组件（KISS） |
| **D-210** | 一次会话完成 A + B + C + D | 用户 `/plan` 综合需求包含 8 项，明确要求"develop a comprehensive system" |

### Out of Scope
- ❌ 报告定时自动生成（v2.6 + scheduler）
- ❌ PDF / Word 导出（v2.6）
- ❌ 全文搜索（FTS 跨 .md 文件）
- ❌ 版本 diff 可视化
- ❌ 报告重命名 / 软删归档
- ❌ 模板版本控制

---

## 六、Verification Steps

### 6.1 后端（阶段 A + B）
```bash
cd d:\Code\Rust\Vada\src-tauri
cargo check                              # 0 错误
cargo test --lib                         # ≥144 通过
cargo clippy --lib                       # 0 警告
```

### 6.2 前端（阶段 C）
```bash
cd d:\Code\Rust\Vada
pnpm tsc -b                              # 0 错误
pnpm test:run                            # ≥485 通过（451 + 34 新增）
pnpm build                               # 成功
```

### 6.3 完整应用
```bash
pnpm tauri build                         # 成功生成 Vada_2.5.0_x64-setup.exe
```

### 6.4 手动验收（`pnpm tauri dev` 10 步）
1. 点「报告」→ 默认 ProjectScope = 「全部项目」+ generate Tab
2. 切到「具体项目」→ 选「海绵城市」→ 历史列表自动刷新
3. 点「+ 新建」→ 周报 → AI 自动生成 → toast「已生成」+ 文件落盘到 `D:\海绵城市\周报\`
4. 历史列表第一行就是新报告（高亮选中）
5. ReportViewer **默认预览模式** → 看渲染好的 Markdown
6. 点「编辑」→ 改几行 → 停 2s → toast「已自动保存」
7. 切回「预览」→ 看新内容
8. 点「历史」→ 弹版本列表（initial + edit 两条）
9. 点「恢复」→ 弹 useConfirm → 确认 → toast「已恢复」→ 预览显示旧内容
10. 切到「模板管理」Tab → 改 weekly 模板 → 点「保存」→ 刷新页面 → 内容持久化

### 6.5 集成测试（T-906 教训：路由 + 关键交互必须有集成测试）
- `src/__tests__/Reports.integration.test.tsx`：MemoryRouter + Reports 组件
  - 默认 scope = all
  - 切 scope → 历史列表重新拉
  - 选报告 → ReportViewer 渲染
  - 「历史」按钮 → 弹 Dialog

---

## 七、风险与缓解

| 风险 | 影响 | 缓解 |
|------|------|------|
| 修复 3 个 bug 时漏改某处 `ReportService::new` | cargo check 失败 | Step A.2 用 `replace_all` 一次性替换 |
| 模板存 localStorage → 隐私模式下 `setItem` 抛错 | TemplateManagerTab 崩溃 | try/catch 兜住 + 退化到内存态 |
| `useUpdateReportContent` 防抖在卸载时未取消 | "Can't perform a state update on an unmounted component" | useEffect cleanup clearTimeout |
| sonner `<Toaster />` 与现有 dialog 重复弹 | 用户体验割裂 | dialog = 阻塞确认 / toast = 异步通知，分工明确 |
| ReportViewer 渲染时 content 为 undefined | 白屏 | `useReportContent` enabled 守卫 + loading skeleton |
| 自动保存 2s 期间再次编辑 | 中途丢失 | 取消前一次 timeout + 重新 debounce |
| 一次性 17 文件大改动 | 难定位错误 | 阶段 A → B → C → D 串行，每阶段独立验证 |

---

## 八、实施顺序

```
阶段 A（10 min）
  A.1 AppState.data_dir + migrations::run 补参
   ↓
  A.2 commands/report.rs 9 处构造补参（replace_all）
   ↓
  A.3 cargo check + test ← 第一次验证

阶段 B（15 min）
  B.1 4 个新 IPC 命令
   ↓
  B.2 invoke_handler 注册 ← 第二次 cargo test

阶段 C（3 h）
  C.1 pnpm add sonner
   ↓
  C.2 App.tsx Toaster
   ↓
  C.3 types/report.ts 改造
   ↓
  C.4 hooks/useReports.ts 新增 4 hook
   ↓
  C.5 lib/report.ts defaultTemplates
   ↓
  C.6-C.10 5 个新组件（顺序可换）← 组件测试
   ↓
  C.11 routes/Reports.tsx 整体重写 ← 第三次 tsc + test
   ↓
  C.12 ReportEditor.tsx 降级

阶段 D（5 min）
  D.1 ChangeLog.md v2.5.0 段
   ↓
  D.2 TASKS.md T-1028 + T-1029 任务卡
   ↓
  D.3 tauri.conf.json + Cargo.toml version 2.5.0

最终验证：
  cargo test --lib
  pnpm test:run
  pnpm tauri build
```

---

## 九、完成标准（DoD）

- [ ] 阶段 A：B.1-B.2 全部完成
- [ ] 阶段 B：B.1-B.2 全部完成
- [ ] 阶段 C：C.1-C.12 全部完成
- [ ] 阶段 D：D.1-D.3 全部完成
- [ ] `cargo test --lib` ≥ 144 通过
- [ ] `cargo clippy --lib` 0 警告
- [ ] `pnpm tsc -b` 0 错误
- [ ] `pnpm test:run` ≥ 485 通过
- [ ] `pnpm build` 成功
- [ ] `pnpm tauri build` 成功生成 v2.5.0 NSIS
- [ ] 手动 10 步验收全过
- [ ] `docs/ChangeLog.md` v2.5.0 段（中文 + Keep a Changelog）
- [ ] `docs/TASKS.md` T-1028 + T-1029 勾选完成
- [ ] `tauri.conf.json` + `Cargo.toml` 版本号同步 2.5.0
- [ ] 路由层集成测试覆盖（避免 T-906 教训）

---

**计划结束。等待用户批准后开始实施。**
