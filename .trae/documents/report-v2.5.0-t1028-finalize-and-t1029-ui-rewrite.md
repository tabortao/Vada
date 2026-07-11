# 报告模块 v2.5.0 综合重构 — T-1028 收尾 + T-1029 前端全面重构

> 计划日期：2026-07-11
> 目标版本：v2.5.0（数据格式不兼容 → MAJOR.MINOR bump）
> 任务来源：用户 `/plan` 综合需求（8 项规格）
> 详细参考：[report-v2.5.0-comprehensive-execution-plan.md](file:///d:/Code/Rust/Vada/.trae/documents/report-v2.5.0-comprehensive-execution-plan.md)（本计划是其精简实施版）
> 前置：v2.4.0 报告模块 T-1027 全部完成
> 范围：**一次会话**完成 T-1028 收尾 + T-1029 前端全面重构

---

## 一、Summary

按 v2.5.0 计划分 **3 个阶段** 实施，每阶段独立可验证：

**阶段 B — T-1028 后端补 4 个新 IPC**（2 步，~15 min）
- B.1 [commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) 末尾追加 4 个新 IPC
- B.2 [lib.rs:134-143](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L134-L143) `invoke_handler!` 注册 4 个新命令
- 验证：`cargo test --lib` 通过

**阶段 C — T-1029 前端全面重构**（12 步，~3 h）
- C.1 `pnpm add sonner` 安装 toast
- C.2 [App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx) 挂 `<Toaster />`
- C.3 [types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) 改造：移除 `content_md`，新增 3 类型
- C.4 [hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) 新增 4 个 hook
- C.5 [lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) 导出 `defaultTemplates`
- C.6-C.10 新增 5 个组件：`ProjectScopePicker` / `ReportHistoryPanel` / `ReportViewer` / `ReportVersionHistory` / `TemplateManagerTab`
- C.11 重写 [routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — 双栏布局
- C.12 降级 [ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) 为新建向导

**阶段 D — 文档与版本号**（3 步，~5 min）
- D.1 [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) v2.5.0 段
- D.2 [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) T-1028 + T-1029 任务卡
- D.3 [tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) version 同步 2.5.0

---

## 二、Current State Analysis

### 阶段 A 已完成（探索验证）

| 检查项 | 状态 | 证据 |
|--------|------|------|
| [lib.rs:18-26](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L18-L26) AppState.data_dir | ✅ | `pub data_dir: PathBuf` 已声明 |
| [lib.rs:47](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L47) migrations::run 补参 | ✅ | `db::migrations::run(&pool, &data_dir)` |
| [lib.rs:60-65](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L60-L65) app.manage 补字段 | ✅ | `data_dir: data_dir.clone()` |
| [commands/report.rs:19,25,34,46,52,61,70,78,96](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs#L19) 9 处 ReportService::new | ✅ | 全部 `ReportService::new(state.sea.clone(), state.data_dir.clone())` |

### 阶段 B 阻塞（探索发现）

| # | 位置 | 问题 |
|---|------|------|
| 1 | [commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) 末尾 | **未追加** `report_get_content` / `report_update_content` / `report_versions_list` / `report_restore_version` 4 个 IPC |
| 2 | [lib.rs:134-143](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L134-L143) `invoke_handler!` | **未注册** 4 个新命令 |

后端 service 层 [report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) 4 个新方法已就绪（`get_content` / `update_content` / `list_versions` / `restore_version`）；DB models [report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs#L120-L143) `ReportContent` / `ReportVersion` 已定义；只需 IPC 边界串联。

### 阶段 C 阻塞（探索发现）

| 文件 | 现状 | v2.5.0 需改造 |
|------|------|---------------|
| [types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) | 含 `content_md?: string \| null` | 移除 + 新增 `ReportContent` / `ReportVersion` / `ProjectScope` |
| [hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) | 11 个 hook，缺 content/versions | 新增 4 个 |
| [App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx) | 仅 `<ConfirmHost />` | 加 `<Toaster richColors position="top-right" />` |
| [routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) | 4 档 Tab + 编辑器 + 简单历史 | 整体重写：双栏 + 项目范围 + 模板 Tab |
| [ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) | 读 `existing?.content_md` | 降级为「新建向导」 |
| [ReportList.tsx:50](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportList.tsx#L50) | `confirm()` 浏览器原生 | 改 `useConfirm()` + Sonner toast |
| [package.json](file:///d:/Code/Rust/Vada/package.json) | 无 sonner | `pnpm add sonner` |
| 缺失 | 无自动保存 / 无版本历史 UI | 新增 `ReportViewer` + `ReportVersionHistory` |

### 测试现状
- 后端 132 个测试通过（v2.4.0 = `cargo test` 全部 PASS）
- 本次目标：≥ 144 通过（132 + 12 新增）
- 前端本次目标：≥ 485 通过（451 + 34 新增）

---

## 三、Proposed Changes（按依赖顺序，~17 步）

### 阶段 B：补 4 个新 IPC

#### Step B.1：在 [commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) 末尾追加 4 个 IPC

```rust
use crate::db::models::report::ReportContent;
// ReportVersion 类型在 report::* 已 import（追加即可）

/// 读报告内容（从 .md 文件）
#[tauri::command]
pub async fn report_get_content(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<ReportContent> {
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

#### Step B.2：在 [lib.rs:143](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L143) 之后注册 4 个新命令

```rust
commands::report::report_get_content,           // ← 新增
commands::report::report_update_content,        // ← 新增
commands::report::report_versions_list,         // ← 新增
commands::report::report_restore_version,       // ← 新增
commands::settings::settings_get,               // ← 原位置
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

```tsx
import { Toaster } from "sonner";
// ... 在 ConfirmHost 后追加：
<Toaster richColors position="top-right" />
```

#### Step C.3：修改 [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) — 适配新 DTO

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

`ReportInput.content_md` 保留为可选（向后兼容），`ReportUpdateInput` 移除 `content_md` 字段。

#### Step C.4：修改 [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) — 新增 4 个 hook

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

```typescript
import type { ReportType } from "@/types/report";

export const defaultTemplates: Record<ReportType, string> = {
  weekly: `# 周报（{{报告周期}}）\n\n## 本周完成\n{{本周完成任务}}\n\n## 进行中\n{{进行中任务}}\n\n## 下周计划\n{{下周计划任务}}\n\n## 数据汇总\n- 任务完成率：{{任务完成率}}\n- 专注时长：{{专注总时长}} 分钟\n- 能量均值：{{能量均值}}\n`,
  monthly: `# 月报（{{报告周期}}）\n\n## 本月完成\n{{本月完成任务}}\n\n## 项目状态\n{{项目阶段}}\n\n## 收款情况\n- 合同金额：{{合同金额}}\n- 已收款：{{已收金额}}\n- 待收款：{{待收款}}\n`,
  yearly: `# 年报（{{报告周期}}）\n\n## 年度项目\n{{年度项目列表}}\n\n## 年度数据\n- 总任务：{{总任务}}\n- 完成率：{{任务完成率}}\n`,
  adhoc: `# 报告（{{报告周期}}）\n\n## 内容\n{{自定义内容}}\n`,
};
```

[Reports.tsx:189-289](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx#L189-L289) `defaultTemplateFor` 函数**删除**，改用 `defaultTemplates[reportType]`。

#### Step C.6：新增 [ProjectScopePicker.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ProjectScopePicker.tsx) + 3 个测试

- 顶部 Select 切换「全部项目 / 具体项目」
- API：`{ value: ProjectScope, onChange: (v: ProjectScope) => void }`
- 用 `useProjects()` 拉项目；`data-testid="project-scope-picker"`

#### Step C.7：新增 [ReportHistoryPanel.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportHistoryPanel.tsx) + 5 个测试

- 左栏历史报告列表 + 搜索框（按 title 模糊匹配） + 类型 Select + 状态 Select
- 列表项：标题 + 周期 + 项目名 + 状态 Badge + 更新时间
- API：`{ scope, onSelect, selectedId? }`；`data-testid="report-history-panel"`

#### Step C.8：新增 [ReportViewer.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportViewer.tsx) + 6 个测试

- 右栏查看/编辑/版本历史
- API：`{ report, onDeleted? }`
- 顶部工具栏：状态徽章 + 周期 + 项目 + 4 按钮（[预览] [编辑] [历史] [复制内容]）
- **默认 Markdown 预览**（与 [ReportPreview.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportPreview.tsx) 复用）
- 编辑模式：Textarea + 2s 防抖自动保存（`useUpdateReportContent` + toast）
- 「历史」→ 弹 Dialog 显示 `ReportVersionHistory`
- 「复制内容」→ `navigator.clipboard.writeText` + toast
- `data-testid="report-viewer"`

#### Step C.9：新增 [ReportVersionHistory.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportVersionHistory.tsx) + 3 个测试

- Dialog 内显示版本历史 + 恢复
- API：`{ reportId, onClose }`
- 用 `useReportVersions(reportId)` 拉列表
- 列表项：时间（相对 + 绝对） + reason Badge + 内容预览（前 200 字）
- 每行「恢复此版本」按钮 → `useRestoreReportVersion` + useConfirm + toast
- `data-testid="report-version-history"`

#### Step C.10：新增 [TemplateManagerTab.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\TemplateManagerTab.tsx) + 4 个测试

- 「模板管理」独立 Tab（与「生成报告」平级）
- 4 个模板（weekly / monthly / yearly / adhoc）用 Tabs 切换
- 每个模板：Textarea（等宽字体） + 字符计数 + 「保存」+ 「恢复默认」按钮
- 模板存 `localStorage["vada-report-templates"]`（KISS：暂不入 DB；try/catch 兜住隐私模式）
- `data-testid="template-manager"`

#### Step C.11：重写 [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — 双栏布局

新结构：
```
TopBar (title="报告中心" + 统计徽章)
├── Tabs: ["生成报告" / "模板管理"]
│
├── TabsContent "生成报告":
│   ├── 顶部工具栏:
│   │   ├── <ProjectScopePicker />         ← Step C.6
│   │   ├── <PeriodRangePicker />          ← 现有
│   │   ├── <AutoGenerateButton />         ← 现有
│   │   └── 当前 scope 显示
│   │
│   ├── 双栏布局 (grid-cols-1 lg:grid-cols-[1fr_2fr]):
│   │   ├── 左: <ReportHistoryPanel />     ← Step C.7
│   │   └── 右: 选中报告时 <ReportViewer />|未选中时 <NewReportWizard />
│
└── TabsContent "模板管理":
    └── <TemplateManagerTab />             ← Step C.10
```

关键状态：`scope: ProjectScope`（默认 `{ kind: "all" }`）/ `selectedReportId: string | null` / `activeTab: "generate" | "templates"`

#### Step C.12：降级 [ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) → 「新建报告向导」

- **保留**：占位符面板 + 模板 Textarea + 实时预览 + 「AI 润色」+ 「保存」
- **移除**：读 `existing?.content_md`（已删字段）→ 仅作「新建」用，defaultTemplate 从 props 注入
- AI 润色时调 `report_update`（status 改用）— 改为调 `report_render`（已支持覆盖）
- **测试调整**：删除「calls render on save click」（已迁到 ReportViewer）

---

### 阶段 D：文档与版本号

#### Step D.1：更新 [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) — v2.5.0 段

```markdown
## [2.5.0] - 2026-07-11

### ⚠️ BREAKING CHANGES
- 报告内容从 SQLite `content_md` 列迁出到磁盘 .md 文件
- DB `reports` 表移除 `content_md` 列，新增 `file_size` / `title` / `updated_at`
- 新增 `report_versions` 表（版本历史）
- 升级前：老数据自动迁移到 ${data_dir}/reports/legacy/${id}.md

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

#### Step D.3：同步版本号
- [tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `"version": "2.5.0"`
- [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) `version = "2.5.0"`

---

## 四、文件清单（~17 个改动）

### 后端（2 个文件，阶段 B）
1. ✏️ [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) — 末尾追加 4 IPC
2. ✏️ [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) — 注册 4 IPC

### 前端（12 个文件，阶段 C）
3. ✏️ [package.json](file:///d:/Code/Rust/Vada/package.json) — 加 `sonner` 依赖
4. ✏️ [src/App.tsx](file:///d:/Code/Rust/Vada/src/App.tsx) — 挂 `<Toaster />`
5. ✏️ [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) — 调整 + 新增
6. ✏️ [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) — 新增 4 hook
7. ➕ [src/components/features/reports/ProjectScopePicker.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ProjectScopePicker.tsx)
8. ➕ [src/components/features/reports/ReportHistoryPanel.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportHistoryPanel.tsx)
9. ➕ [src/components/features/reports/ReportViewer.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportViewer.tsx)
10. ➕ [src/components/features/reports/ReportVersionHistory.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\ReportVersionHistory.tsx)
11. ➕ [src/components/features/reports/TemplateManagerTab.tsx](file:///d:\Code\Rust\Vada\src\components\features\reports\TemplateManagerTab.tsx)
12. ✏️ [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — 整体重写
13. ✏️ [src/components/features/reports/ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) — 降级
14. ✏️ [src/components/features/reports/ReportList.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportList.tsx) — 改 useConfirm + toast
15. ✏️ [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) — 导出 defaultTemplates

### 文档（3 个，阶段 D）
16. ✏️ [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) — v2.5.0 段
17. ✏️ [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) — T-1028 + T-1029 任务卡
18. ✏️ [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) — version 同步 2.5.0

### 测试文件（5 个新增 + 3 个调整）
- ➕ ProjectScopePicker.test.tsx（3）
- ➕ ReportHistoryPanel.test.tsx（5）
- ➕ ReportViewer.test.tsx（6）
- ➕ ReportVersionHistory.test.tsx（3）
- ➕ TemplateManagerTab.test.tsx（4）
- ✏️ Reports.test.tsx（调整 4 档 Tab → 双栏 + 范围选择）
- ✏️ ReportEditor.test.tsx（删除 render save click 测试）
- ✏️ ReportList.test.tsx（confirm() → useConfirm + toast）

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
| **D-210** | 阶段 A 视为已完成，不重做 | 探索验证 lib.rs / commands/report.rs 已正确补 data_dir；只补 4 IPC 收尾 |
| **D-211** | ProjectScope 二选一默认「全部项目」 | 用户规格第 1 条明确要求 |

### Out of Scope
- ❌ 报告定时自动生成（v2.6 + scheduler）
- ❌ PDF / Word 导出（v2.6）
- ❌ 全文搜索（FTS 跨 .md 文件）
- ❌ 版本 diff 可视化
- ❌ 报告重命名 / 软删归档
- ❌ 模板版本控制
- ❌ 拖拽排序 / 收藏

---

## 六、Verification Steps

### 6.1 后端（阶段 B）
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
- [src/__tests__/Reports.integration.test.tsx](file:///d:/Code/Rust/Vada/src/__tests__/Reports.integration.test.tsx)：MemoryRouter + Reports 组件
  - 默认 scope = all
  - 切 scope → 历史列表重新拉
  - 选报告 → ReportViewer 渲染
  - 「历史」按钮 → 弹 Dialog

---

## 七、风险与缓解

| 风险 | 影响 | 缓解 |
|------|------|------|
| 自动保存 2s 期间再次编辑 → 中途丢失 | 数据丢失 | 取消前一次 timeout + 重新 debounce |
| 模板 localStorage 隐私模式抛错 | 模板保存失败 | try/catch 兜住 + 退化到内存态 |
| `useUpdateReportContent` 防抖在卸载时未取消 | React 警告 | useEffect cleanup clearTimeout |
| sonner `<Toaster />` 与 dialog 重复弹 | 用户体验割裂 | dialog = 阻塞确认 / toast = 异步通知，分工明确 |
| ReportViewer 渲染时 content 为 undefined | 白屏 | `useReportContent` enabled 守卫 + loading skeleton |
| ReportList.tsx 已有 `confirm()` 未替换 | 浏览器原生弹窗 | 阶段 C.12 同步替换为 useConfirm |

---

## 八、实施顺序

```
阶段 B（15 min）
  B.1 commands/report.rs 末尾追加 4 IPC
   ↓
  B.2 lib.rs invoke_handler 注册 ← cargo test 验证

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
  C.11 routes/Reports.tsx 整体重写 ← tsc + test
   ↓
  C.12 ReportEditor.tsx + ReportList.tsx 降级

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
