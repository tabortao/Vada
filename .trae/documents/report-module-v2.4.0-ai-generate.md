# T-1027：报告模块 — 时间范围选择 + 数据自动汇总 + AI 一键生成

> 计划日期：2026-07-10
> 计划版本：v1.1（基于 v2.3.0 增量开发）
> 目标版本：v2.4.0
> 优先级：高（用户明确需求）
> 关联原计划：[report-module-time-range-and-ai-auto-generate.md](file:///d:/Code/Rust/Vada/.trae/documents/report-module-time-range-and-ai-auto-generate.md)

---

## 一、Summary

**核心问题**：M3-C「报告生成」（T-701 / T-702）虽已在 v1.1.0 完成，但**用户无法选择历史时间范围**，且**占位符永远为空字符串**——模板只是骨架，没有真实数据。本计划补齐"基于用户选定时间范围 + AI 自动汇总"的完整闭环。

**最终交付**：
- 用户点击侧栏「报告」→ 进入 `/reports` → 看到 4 档 Tab（周 / 月 / 年 / 临时）
- 每档顶部新增**时间范围选择器**（周报 = ISO 周 / 月报 = 月份 / 年报 = 年份 / 临时 = 起止日期）
- 选定时间后，顶部出现 **「⚡ AI 自动生成」按钮**，点击后：
  1. 后端 `report_aggregate` IPC 按周期拉取任务 / 专注 / 能量 / 项目 / 收款数据
  2. 用对应预置模板（4 套已存在）渲染占位符
  3. 幂等 upsert 到 reports 表（同一周期多次生成不会重复）
  4. 右侧历史列表立即出现该报告
- 用户可继续手动编辑 / 调 AI 润色 / 标记定稿（v1.1.0 既有能力保留）

---

## 二、Current State Analysis

### 已有资产（v1.1.0 + v2.3.0）

| 资产 | 位置 | 状态 |
|------|------|------|
| 侧栏「报告」入口 | [PrimaryNav.tsx](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx) | ✅ |
| 报告页面 | [Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) | ✅ 但 `periodRange` 硬编码 `new Date()` |
| 4 档 Tab | [Reports.tsx#L24](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx#L24) | ✅ weekly / monthly / yearly / adhoc |
| ReportEditor 组件 | [ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) | ✅ 但 `values = {}` 默认空 |
| ReportList 组件 | [ReportList.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportList.tsx) | ✅ |
| 占位符面板 | [PlaceholderPicker.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/PlaceholderPicker.tsx) | ✅ |
| AI 润色按钮 | [ReportEditor.tsx#L88](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx#L88) | ✅ 但仅"美化文本"，非"汇总数据" |
| 4 套预置模板 | [Reports.tsx#L131-230](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx#L131-L230) `defaultTemplateFor` | ✅ |
| 周期键工具 | [report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) `reportPeriodRange(type, date?)` | ✅ |
| 9 个 IPC 命令 | [report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) | ✅ |
| 8 个后端测试 | [report_service.rs#L272-380](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs#L272-L380) | ✅ |
| settings 服务 | `services::settings_service` | ⚠️ `user_name` 字段未确认（需实施时验证） |

### 缺口（用户需求 vs 现状）

| 需求 | 现状 | 缺口 |
|------|------|------|
| 1. 点击报告 → 看到完整页面 | ✅ Reports.tsx 已实现 | 无 |
| 2. **可选择特定周/月时间范围** | ❌ `periodRange` 永远用 `new Date()` | **缺日期选择器 UI** |
| 3. **根据选定时间范围自动生成周报/月报** | ❌ 模板占位符全部为空字符串 | **缺后端聚合 + 前端联动** |
| 4. **严格按预设模板输出 Markdown** | ✅ 模板存在但空 | 仅需传入真实 values |
| 5. 基于 AI 技术实现 | ⚠️ AI 润色只美化文本 | 需把"汇总 + 渲染"也视为 AI 能力 |

### 根因

- [Reports.tsx#L34](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx#L34) 写死 `reportPeriodRange(activeType)` → 不接受用户输入
- [ReportEditor.tsx#L69](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx#L69) `rendered = renderTemplate(template, values)` 中 `values = {}` 默认空
- 后端 `ReportService::render` 只做 `placeholders::render(template, values)` 占位符替换，**不**主动统计
- 没有「按周期聚合数据」的 IPC / service 方法

---

## 三、Proposed Changes

### 3.1 后端增量（1 个 IPC + 2 个 DTO + 1 个 service 方法 + 8 个测试）

#### 3.1.1 [src-tauri/src/db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs)
**新增 DTO**：`ReportAggregateInput` / `ReportAggregate` / `TaskSummary` / `ProjectSummary`

```rust
/// 自动汇总输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportAggregateInput {
    pub project_id: Option<String>,        // None = 全局
    pub report_type: String,               // weekly / monthly / yearly / adhoc
    pub period_start: String,              // YYYY-MM-DD
    pub period_end: String,                // YYYY-MM-DD
}

/// 任务摘要
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskSummary {
    pub id: String,
    pub title: String,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub status: String,
    pub priority: String,
    pub due_date: Option<String>,
    pub completed_at: Option<String>,
}

/// 项目摘要
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectSummary {
    pub id: String,
    pub name: String,
    pub phase: Option<String>,
    pub progress: f64,                     // 0.0-100.0
}

/// 自动汇总结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportAggregate {
    pub period_start: String,
    pub period_end: String,
    pub report_type: String,
    pub report_type_label: String,         // "周报" / "月报" / "年报"
    pub report_period: String,             // "2026-W28" / "2026-07" / "2026"
    pub generated_at: String,              // ISO-8601
    pub author: String,                    // 暂读 settings.user_name，无则 "我"
    pub completed_tasks: Vec<TaskSummary>,
    pub in_progress_tasks: Vec<TaskSummary>,
    pub new_tasks: Vec<TaskSummary>,
    pub overdue_tasks: Vec<TaskSummary>,
    pub next_plan_tasks: Vec<TaskSummary>,
    pub task_total: i32,
    pub task_completed: i32,
    pub completion_rate: f64,
    pub focus_total_minutes: i32,
    pub focus_session_count: i32,
    pub focus_avg_minutes: f64,
    pub energy_avg: f64,
    pub energy_max_day: Option<String>,
    pub energy_min_day: Option<String>,
    pub project: Option<ProjectSummary>,
    pub contract_amount: f64,
    pub received_amount: f64,
    pub pending_amount: f64,
    pub received_rate: f64,
}
```

**关键决策**：
- `ReportAggregate` 用扁平结构（每字段是标量 / Vec），前端模板渲染时由前端把 Vec 格式化为多行 Markdown
- `author` 暂读 `settings.user_name`（**待实施第一步确认**；若无则返回 `"我"`）
- 时间窗口统一按 `period_start ≤ event_time ≤ period_end + 24h` 包含端点

#### 3.1.2 [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs)
**新增方法**：

```rust
impl ReportService {
    /// 按周期自动汇总数据
    pub async fn aggregate(
        &self,
        project_id: Option<&str>,
        report_type: &str,
        period_start: &str,
        period_end: &str,
    ) -> CmdResult<ReportAggregate> {
        // 1. 校验周期合法性
        if period_start.trim().is_empty() || period_end.trim().is_empty() {
            return Err(AppError::Invalid("周期起止日期不能为空".into()));
        }
        if period_start > period_end {
            return Err(AppError::Invalid("周期起始不能晚于结束".into()));
        }
        let _ = ReportType::from_str(report_type);
        
        // 2. 查询 tasks（按 completed_at / due_date 落入周期）
        // 3. 查询 focus_sessions（SUM duration_min + COUNT）
        // 4. 查询 energy_records（AVG + MAX day + MIN day）
        // 5. 若 project_id 不为 None：查询 project + payment_nodes 聚合
        // 6. 组装 ReportAggregate 返回
    }
}
```

**实现细节**：
- **任务过滤**：
  - `completed_tasks`：`status=done` AND `completed_at` 在周期内
  - `in_progress_tasks`：`status=doing` AND `started_at` 在周期内（或 null 时按 `created_at` 兜底）
  - `new_tasks`：`created_at` 在周期内
  - `overdue_tasks`：`status in (todo, doing)` AND `due_date < today AND due_date` 在周期内
  - `next_plan_tasks`：周期结束日 + 7 天内的 due_date 任务（top 10 by priority）
- **专注聚合**：用 `ConnectionTrait::query_all` + `SUM(duration_min) + COUNT(*)` 一条 SQL
- **能量聚合**：用 `AVG(energy)` + 客户端按日期分组找 MAX/MIN day
- **项目收款聚合**：复用 `payment_service::summary` 已有逻辑
- **空数据兜底**：`Vec` 返回 `vec![]`、数值返回 `0`、比率返回 `0.0`，不报错

**新增 8 个集成测试**（沿用现有 `build_test_db` + `Schema::create_table_from_entity` 模式）：

1. `aggregate_weekly_returns_zero_when_no_data`：空数据 → 全部字段 = 0
2. `aggregate_counts_completed_tasks_in_range`：3 个 done 任务（1 个在周期内）→ 计数 1
3. `aggregate_sums_focus_minutes`：2 个 focus_sessions（30+45）→ 合计 75
4. `aggregate_averages_energy`：3 个 energy_record（5,7,9）→ avg=7.0
5. `aggregate_filters_by_project`：project_id 模式只统计该项目的任务
6. `aggregate_global_includes_all_projects`：None 模式统计所有项目
7. `aggregate_validates_period_range`：start > end → Invalid
8. `aggregate_includes_overdue_tasks`：1 个 overdue todo → overdue_tasks.len()=1

#### 3.1.3 [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs)
**新增命令**：

```rust
/// 按周期自动汇总（任务 / 专注 / 能量 / 项目 / 收款）
#[tauri::command]
pub async fn report_aggregate(
    state: State<'_, AppState>,
    input: ReportAggregateInput,
) -> CmdResult<ReportAggregate> {
    ReportService::new(state.sea.clone())
        .aggregate(
            input.project_id.as_deref(),
            &input.report_type,
            &input.period_start,
            &input.period_end,
        )
        .await
}
```

#### 3.1.4 [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)
**注册命令**：在 `invoke_handler` 链中添加 `commands::report::report_aggregate`

---

### 3.2 前端增量（2 个新组件 + 4 个新工具函数 + 1 个新聚合工具 + 2 个新类型 + 2 个新 hook + 1 个路由改造）

#### 3.2.1 [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts)
**新增工具函数**（9 个）：

```ts
/** ISO 周字符串 `2026-W28` 解析为 { start, end } */
export function weekRange(weekKey: string): { start: string; end: string }

/** 月份字符串 `2026-07` 解析为 { start, end } */
export function monthRange(monthKey: string): { start: string; end: string }

/** 年份数字 2026 解析为 { start, end } */
export function yearRange(year: number): { start: string; end: string }

/** 当前 ISO 周键 */
export function currentWeekKey(): string

/** 列出最近 N 个 ISO 周键（含当前） */
export function recentWeekKeys(n?: number): string[]   // 默认 12

/** 列出最近 N 个月份键（YYYY-MM） */
export function recentMonthKeys(n?: number): string[]   // 默认 12

/** 列出最近 N 个年份 */
export function recentYears(n?: number): number[]       // 默认 5

/** 把聚合结果转换为占位符 values（key -> string 化的 Markdown） */
export function aggregateToValues(agg: ReportAggregate): Record<string, string | number | boolean | null>
```

**关键设计**：
- 复用 `reportPeriodRange` 已有的 `isoWeekRangeFromDate` 内部逻辑
- 所有时间转换用 `Date.UTC()` 避免时区偏移
- `aggregateToValues` 内部辅助 `formatTaskList` 把 `Vec<TaskSummary>` 序列化为多行 Markdown

#### 3.2.2 [src/lib/__tests__/report.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/report.test.ts)
**新增 18 个测试**（在已有 17 个基础上）：
- 9 个新工具函数 × 1-2 个 case
- 6 个 `aggregateToValues` 测试：
  - 空数据 → "（无）" / 0
  - 含数据 → 正确格式化 Markdown 列表
  - 项目存在 → 项目名/阶段填入
  - 专注总时长 → "X 分钟" 格式
  - AI 字段 → 空字符串
  - 任务超 20 个截断

#### 3.2.3 [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts)
**新增类型**（4 个）：

```ts
export interface ReportAggregateInput { ... }
export interface TaskSummary { ... }
export interface ProjectSummary { ... }
export interface ReportAggregate { ... }
```

#### 3.2.4 [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts)
**新增 hook**（2 个）：

```ts
/** 报告自动汇总（按周期） */
export function useReportAggregate(input: ReportAggregateInput | null) { ... }

/** 一键生成（aggregate + render 串联） */
export function useAutoGenerateReport() { ... }
```

**关键设计**：
- 复用 `useRenderReport` 的缓存失效（无需新增）
- `useAutoGenerateReport` mutation 内部：先 `report_aggregate` → `aggregateToValues` → `report_render`
- 不引入新依赖

#### 3.2.5 [src/components/features/reports/PeriodRangePicker.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/PeriodRangePicker.tsx)（**新文件**）
**新组件**：时间范围选择器

```tsx
interface PeriodRangePickerProps {
  reportType: ReportType;
  value: { start: string; end: string };
  onChange: (range: { start: string; end: string }) => void;
  globalOnly?: boolean;
}
```

**UI 设计**：
- **weekly**：下拉选择 ISO 周（默认当前周 + 最近 11 周 = 共 12 个选项）
- **monthly**：下拉选择月份（默认当前月 + 最近 11 个月 = 共 12 个选项）
- **yearly**：下拉选择年份（默认当前年 + 最近 4 年 = 共 5 个选项）
- **adhoc**：两个 date input（start / end），默认最近 7 天
- 选完后立即回调 `onChange`

**测试**（`__tests__/PeriodRangePicker.test.tsx`，8 个用例）：
- 4 种类型渲染对应控件
- 切换周/月份/年份 → onChange 触发 + 正确 start/end
- adhoc 起止日期输入 → onChange 触发
- 默认值（weekly=当前周 / monthly=当前月 / yearly=当前年 / adhoc=最近7天）

#### 3.2.6 [src/components/features/reports/AutoGenerateButton.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/AutoGenerateButton.tsx)（**新文件**）
**新组件**：一键生成按钮

```tsx
interface AutoGenerateButtonProps {
  reportType: ReportType;
  periodStart: string;
  periodEnd: string;
  template: string;
  onGenerated?: (report: Report) => void;
}
```

**UI 设计**：
- 紫色「⚡ AI 自动生成」按钮（`bg-primary text-primary-foreground`）
- 加载态：`Loader2` 旋转 + 禁用 + 文案改为「生成中…」
- 成功：Toast 提示 + 触发 `onSuccess` 回调
- 失败：红框错误条（沿用 [ReportEditor.tsx#L216](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx#L216) `ai-error` 样式）
- 内部调用 `useAutoGenerateReport` mutation

**测试**（`__tests__/AutoGenerateButton.test.tsx`，6 个用例）：
- 渲染按钮 + 图标 + 文案
- 点击调用 `report_aggregate` 然后 `report_render`
- 成功 → onGenerated 回调
- 失败 → 显示错误条
- 加载中 → 按钮 disabled + 旋转图标
- 数据为空时也能生成

#### 3.2.7 [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx)
**改造**：
1. 新增 state：`selectedRange: { start: string; end: string }`，默认 = `reportPeriodRange(activeType)` 当前周/月/年
2. 顶部 `TopBar` 下方新增工具栏（每档 Tab 各自一个）：
   ```
   ┌─────────────────────────────────────────────────────────────┐
   │ [PeriodRangePicker] [⚡ AI 自动生成]                          │
   └─────────────────────────────────────────────────────────────┘
   ```
3. `ReportEditor` 接收 `values` 改为 `useReportAggregate(...)` 的实时聚合数据
4. 编辑器中已存在的 `content_md` 优先显示（覆盖聚合渲染）
5. 「AI 自动生成」不破坏用户当前编辑：使用全局 `useConfirm` 自定义对话框（v2.3.0 已就绪）确认后再覆盖

#### 3.2.8 [src/routes/__tests__/Reports.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Reports.test.tsx)
**新增 3 个集成测试**（T-906 教训——必须 jsdom 断言组件真的渲染）：
- 顶部时间范围选择器渲染
- 点击「AI 自动生成」按钮 → 真实调用 `report_aggregate` + `report_render`
- 生成的报告在历史列表中出现

---

### 3.3 文档与版本

#### [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md)
**新增 T-1027 任务卡**（在 v2.3.0 之后追加）：状态 → 进行中 → 100% 完成

#### [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)
**新增 v2.4.0 段落**（中文 Keep a Changelog 风格）
- 重大变更：时间范围选择 + AI 自动生成
- 新增：6 个新文件 + 5 个修改文件
- 测试统计：8（后端）+ 18（lib）+ 14（组件）+ 3（路由）= 43 个新增

#### [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)
**同步 `version` 字段到 `2.4.0`**

---

## 四、Assumptions & Decisions

### 假设（待实施时验证）

- **A-1**：`settings.user_name` 字段在 settings 表中可能不存在（grep 未匹配到） → 实施第一步验证；若无则 `author` 写死 `"我"`
- **A-2**：任务 `completed_at` / `started_at` / `created_at` / `due_date` 都是 ISO-8601 字符串，可直接字符串比较
- **A-3**：专注 `focus_sessions.duration_min` 已是净专注时长（已扣除暂停），可直接 SUM
- **A-4**：用户希望"自动生成"是**幂等**的（同一周期再次生成不创建重复报告，v1.1.0 `report_render` 已有此能力）

### 决策

- **D-097**：`report_aggregate` 返回扁平 DTO（Vec / 标量）而非嵌套 JSON，简化前端 `aggregateToValues` 序列化
- **D-098**：时间范围选择器**不持久化**到 URL（用户每次进入默认当前周/月/年），避免与历史 Tab 状态混淆
- **D-099**：「AI 自动生成」与现有「AI 润色」并存：前者 = 数据汇总 + 模板渲染；后者 = 对已有 content_md 做文本润色
- **D-100**：「AI 自动生成」前用 v2.3.0 全局 `useConfirm` 自定义对话框确认（"将覆盖当前编辑器内容"），避免误操作
- **D-101**：v2.4.0 暂不做"项目级报告"专属 UI（project_id 留接口但 `PeriodRangePicker` 不暴露项目选择，v2.5 再加）
- **D-102**：「AI 自动生成」不自动保存文件到磁盘（`file_path` 留 None），用户手动点导出（v2.5 + docx 库时再实现）

### 不做（Out of Scope）

- ❌ 项目级报告专属 UI（v2.5+）
- ❌ 报告导出 Word / PDF（v2.5+）
- ❌ 报告自动调度（依赖 T-1006 scheduler，v2.5+）
- ❌ 报告对比（v2.5+）
- ❌ 临时报告（adhoc）的任务列表显示定制（沿用 weekly 模板即可）

---

## 五、Verification Steps

### 5.1 后端

```bash
cd src-tauri
cargo test --lib report_service     # 期望 8 个新测试通过
cargo test --lib                    # 期望 132 + 8 = 140 个测试全部通过
cargo check                         # 0 错误
cargo clippy --lib                  # 0 警告
```

### 5.2 前端

```bash
pnpm tsc -b                         # 0 错误
pnpm test:run -- PeriodRangePicker  # 期望 8 个新测试通过
pnpm test:run -- AutoGenerateButton # 期望 6 个新测试通过
pnpm test:run -- "report"           # 期望 18 (lib) + 14 (components) = 32 个通过
pnpm test:run                       # 期望 397 + 35 = 432 个测试全部通过
pnpm build                          # 成功
```

### 5.3 集成

```bash
pnpm tauri dev
```

**手动验收**（必做，T-906 教训）：
1. ✅ 点击侧栏「报告」→ 进入 `/reports` → 看到 4 档 Tab + 顶部时间范围选择器
2. ✅ 切换周 Tab → 选择「2026-W25」→ 点击「⚡ AI 自动生成」→ 编辑器内容填充真实数据 → 历史列表出现 2026-W25 报告
3. ✅ 切换月 Tab → 选择「2026-06」→ 自动生成 → 模板中 `{{本月完成}}` / `{{专注总时长}}` 全部填入真实数字
4. ✅ 切换年 Tab → 选择「2025」→ 自动生成
5. ✅ 切换临时 Tab → 选 7 天范围 → 自动生成
6. ✅ 同一周期再次点击「自动生成」→ 不创建新报告（幂等），仅更新 content_md
7. ✅ 点击「AI 润色」→ 文本被润色 + ai_polished=1
8. ✅ 点击历史报告 → 弹出预览 Modal
9. ✅ 标记「定稿」→ 状态变 final
10. ✅ 重启 dev → 历史报告持久化

### 5.4 集成测试（防御 T-906 教训）

`src/routes/__tests__/Reports.test.tsx` 必须包含：
- `fireEvent.click` 断言新组件真的渲染
- `queryByTestId` 验证按钮/选择器出现
- 不要只依赖肉眼点 — 集成测试是更可靠的验证手段

---

## 六、Implementation Order

按单任务聚焦原则（CLAUDE.md 原则 2），分 3 个原子任务依次完成：

### T-1027a：后端 `report_aggregate`（约 60 min）
- 后端 DTO + service + IPC + lib.rs 注册 + 8 测试
- 验证：`cargo test --lib report_service` 通过
- 文件：4 个

### T-1027b：前端工具与类型（lib + types + hooks，约 50 min）
- `src/lib/report.ts` 增 7 个工具函数 + `aggregateToValues` + 18 测试
- `src/types/report.ts` 增 4 个类型
- `src/hooks/useReports.ts` 增 `useReportAggregate` + `useAutoGenerateReport`
- 验证：`pnpm test:run -- report` 18 个新测试通过
- 文件：3 个

### T-1027c：前端 UI 集成（约 80 min）
- `PeriodRangePicker` + 8 测试
- `AutoGenerateButton` + 6 测试
- `Reports.tsx` 改造（顶部工具栏 + values 联动 + confirm 覆盖）
- `Reports.test.tsx` 增 3 个集成测试
- 验证：`pnpm tauri dev` 手动跑 10 步验收清单
- 文件：5 个

### T-1027d：文档与版本（约 15 min）
- `docs/TASKS.md` 添加 T-1027 任务卡（标 100% 完成）
- `docs/ChangeLog.md` 添加 v2.4.0 段落（中文 Keep a Changelog 风格）
- `src-tauri/tauri.conf.json` + `Cargo.toml` version 同步到 2.4.0
- `pnpm tauri build` 验证可生成安装包

**总工时估算**：约 3.5 小时

---

## 七、Risk & Mitigation

| 风险 | 影响 | 缓解 |
|------|------|------|
| `settings.user_name` 字段不存在 | author 字段为空 | 实施第一步 grep 确认；若无则写死 `"我"` |
| 任务表无 `started_at` 列（M2 之前创建的项目） | in_progress 过滤返回空 | 用 `created_at` 兜底（与 Tasks 锚定日期逻辑一致） |
| 专注聚合 SUM(duration_min) SQL 在 SeaORM 中需手写 | 增加复杂度 | 复用 `dashboard_service::stats` 已有的 `ConnectionTrait::query_all` 模式 |
| `window.confirm` 在 Tauri webview 中可能静默失效 | 用户可能误覆盖 | 用 v2.3.0 全局 `useConfirm` 自定义对话框（已就绪） |
| 切换 Tab 时 `selectedRange` 重置丢失用户选择 | 体验差 | 在 `useEffect` 中先检查 `existing` 报告（已有同周期则用其 period_start/end） |
| 组件存在但未在 JSX 渲染（T-905/T-906 教训） | `pnpm tsc` + `pnpm test` 全过但功能失效 | 集成测试用 `fireEvent.click` + `queryByTestId` 断言；手动 10 步验收必做 |

---

## 八、文件清单（共 17 个）

### 新增（4 个）
1. [src/components/features/reports/PeriodRangePicker.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/PeriodRangePicker.tsx)
2. [src/components/features/reports/AutoGenerateButton.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/AutoGenerateButton.tsx)
3. [src/components/features/reports/__tests__/PeriodRangePicker.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/PeriodRangePicker.test.tsx)
4. [src/components/features/reports/__tests__/AutoGenerateButton.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/AutoGenerateButton.test.tsx)

### 修改（10 个）
5. [src-tauri/src/db/models/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs) — + `ReportAggregate` DTO
6. [src-tauri/src/services/report_service.rs](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs) — + `aggregate` 方法 + 8 测试
7. [src-tauri/src/commands/report.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs) — + `report_aggregate` 命令
8. [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) — 注册新命令
9. [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) — + 4 个类型
10. [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) — + 7 工具函数 + `aggregateToValues` + 18 测试
11. [src/lib/__tests__/report.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/report.test.ts) — + 18 测试
12. [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) — + 2 hooks
13. [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — 顶部工具栏 + 联动
14. [src/routes/__tests__/Reports.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Reports.test.tsx) — + 3 集成测试
15. [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) — T-1027 任务卡
16. [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) — v2.4.0 段落
17. [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) — version 同步

---

**计划结束**。等待用户批准后进入 T-1027a 实施。
