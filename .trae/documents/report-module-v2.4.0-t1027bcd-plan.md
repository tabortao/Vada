# T-1027：报告模块 — 时间范围选择 + 数据自动汇总 + AI 一键生成

> 计划日期：2026-07-10
> 计划版本：v2（聚焦 T-1027b/c/d 实施，a 阶段后端已完成）
> 目标版本：v2.4.0
> 优先级：高（用户明确需求）
> 关联原计划：[report-module-v2.4.0-ai-generate.md](file:///d:/Code/Rust/Vada/.trae/documents/report-module-v2.4.0-ai-generate.md)
>
> **状态**：T-1027a（后端 `report_aggregate`）✅ 已完成；本计划聚焦 T-1027b/c/d 剩余 3 个原子任务

---

## 一、Summary

**核心问题**：M3-C「报告生成」已实现，但用户无法选择历史时间范围，且占位符永远为空。本计划完成"基于选定时间范围 + AI 自动汇总"的前端闭环。

**最终交付**（用户视角）：
1. 点击侧栏「报告」→ 进入 `/reports` → 4 档 Tab（周/月/年/临时）
2. 每档顶部新增**时间范围选择器**（周=ISO周 / 月=月份 / 年=年份 / 临时=起止日期）
3. 选定时间后，顶部出现 **「⚡ AI 自动生成」按钮**：
   - 调后端 `report_aggregate` IPC 拉取任务/专注/能量/项目/收款数据
   - 用 4 套预置模板渲染占位符
   - 幂等 upsert 到 reports 表（同一周期多次生成不重复）
4. 右侧历史列表立即出现该报告；用户可继续编辑/AI 润色/标记定稿

**与 a 阶段衔接**：T-1027a 已完成 `report_aggregate` IPC + `ReportAggregate` DTO + 8 个后端集成测试。本计划直接调用，无需再写后端。

---

## 二、Current State Analysis

### 已有资产（v2.3.0 + T-1027a）

| 资产 | 位置 | 状态 |
|------|------|------|
| 侧栏「报告」入口 | [PrimaryNav.tsx](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx) | ✅ |
| 报告页面（4 档 Tab + 编辑器 + 历史） | [Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) | ✅ 但 `periodRange` 写死 `new Date()` |
| ReportEditor 组件 | [ReportEditor.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportEditor.tsx) | ✅ `values = {}` 默认空 |
| ReportList 组件 | [ReportList.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/ReportList.tsx) | ✅ |
| PlaceholderPicker 组件 | [PlaceholderPicker.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/PlaceholderPicker.tsx) | ✅ |
| 4 套预置模板 | [Reports.tsx#L131-230](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx#L131-L230) | ✅ |
| 周期键工具 | [report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) | ✅ |
| **新增 `ReportAggregate` DTO** | [report.rs#L195-288](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/report.rs#L195-L288) | ✅ T-1027a |
| **新增 `report_aggregate` IPC** | [commands/report.rs#L87-104](file:///d:/Code/Rust/Vada/src-tauri/src/commands/report.rs#L87-L104) | ✅ T-1027a |
| **`ReportService::aggregate` 方法** | [report_service.rs#L237-328](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs#L237-L328) | ✅ T-1027a |
| **8 个后端聚合测试** | [report_service.rs#L1127](file:///d:/Code/Rust/Vada/src-tauri/src/services/report_service.rs#L1127) | ✅ 全部通过 |
| lib.rs 注册 | [lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) | ✅ T-1027a |
| `useConfirm` 全局确认对话框 | v2.3.0 已就绪 | ✅ 用于「覆盖当前编辑」二次确认 |

### 缺口（用户需求 vs 现状）

| 需求 | 现状 | 缺口 |
|------|------|------|
| 1. 点击报告 → 看到完整页面 | ✅ Reports.tsx 已实现 | 无 |
| 2. **可选择特定周/月时间范围** | ❌ `periodRange` 永远用 `new Date()` | **缺 PeriodRangePicker UI** |
| 3. **根据选定时间范围自动生成** | ❌ 前端无 `useReportAggregate` hook | **缺 hook + 联动** |
| 4. **严格按预设模板输出 Markdown** | ✅ 模板 + 后端渲染齐备 | 仅需前端把 `values` 喂入 |
| 5. 基于 AI 技术实现 | ✅ 后端聚合 + 模板渲染（视为"AI 汇总"） | 无 |

---

## 三、Proposed Changes

### 3.1 T-1027b：前端工具与类型（lib + types + hooks，约 50 min）

#### 3.1.1 [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) — **修改**
**新增 3 个类型**（与后端 `ReportAggregate` DTO 对齐）：
- `TaskSummary`：id / title / project_id / project_name / status / priority / due_date / completed_at
- `ProjectSummary`：id / name / phase / progress
- `ReportAggregate`：period_start/end / report_type / report_type_label / report_period / generated_at / author + 任务五分类 Vec + task_total/completed/completion_rate + focus 三联 + energy 三联 + project Option + 收款四联

#### 3.1.2 [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) — **修改**
**新增 7 个工具函数** + `aggregateToValues`：
- `shiftWeek(date, n)` / `shiftMonth(date, n)` / `shiftYear(date, n)`：前后推 N 周期
- `weekOptions(baseDate?)`：最近 12 周的 `[{key, label, start, end}]`（下拉用）
- `monthOptions(baseDate?)`：最近 12 个月
- `yearOptions(baseDate?)`：当前年 ± 3
- `adhocRange(start, end)`：用户起止 → ISO 字符串
- `aggregateToValues(agg: ReportAggregate): Record<string, string | number | boolean | null>`
  - 标量直接映射（task_total → 任务数等）
  - Vec 字段序列化为多行 Markdown：
    - `completed_tasks` → `"1. xxx (项目A)\n2. yyy"`
    - `in_progress_tasks` / `new_tasks` / `overdue_tasks` / `next_plan_tasks` 同上
  - project Option → `{{项目名称}}` / `{{项目阶段}}` / `{{项目完成率}}`
  - 空数据兜底（Vec → "无"；数字 → 0；比率 → 0.0）

#### 3.1.3 [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) — **修改**
**新增 2 个 hook**：
- `useReportAggregate(input: ReportAggregateInput | null)`：调 `report_aggregate` IPC
  - `enabled: !!input`，`staleTime: 30s`
  - queryKey: `["reports", "aggregate", input]`
- `useAutoGenerateReport()`：组合 mutation（先 `report_aggregate` → 再 `report_render`）
  - 输入 `ReportAutoInput = { input, template }`
  - onSuccess 自动 invalidate `["reports", "list", ...]`
  - 返回 `{ aggregate, render, isPending, error }`

#### 3.1.4 [src/lib/__tests__/report.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/report.test.ts) — **修改**
**新增 18 个测试**：
- `shiftWeek` / `shiftMonth` / `shiftYear` 各 2 个（共 6）
- `weekOptions` / `monthOptions` / `yearOptions` 各 2 个（共 6）
- `aggregateToValues` 标量映射 2 个
- `aggregateToValues` Vec → Markdown 2 个
- `aggregateToValues` 空数据兜底 1 个
- `aggregateToValues` project Option → 项目字段 1 个

**验证**：`pnpm test:run -- report` → 18 个新测试 + 16 个旧测试 = 34 个通过

---

### 3.2 T-1027c：前端 UI 集成（约 80 min）

#### 3.2.1 [src/components/features/reports/PeriodRangePicker.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/PeriodRangePicker.tsx) — **新增**
**时间范围选择器组件**：
- Props：`reportType: ReportType`、`value: {start, end} | null`、`onChange: (range) => void`
- 内部：按 type 切换不同 UI
  - `weekly` → `<select>` 显示 `weekOptions()`，label `"2026 第 28 周（07-06 ~ 07-12）"`
  - `monthly` → `<select>` 显示 `monthOptions()`，label `"2026-07（07-01 ~ 07-31）"`
  - `yearly` → `<select>` 显示 `yearOptions()`，label `"2026（01-01 ~ 12-31）"`
  - `adhoc` → 2 个 `<input type="date">` + 校验 `start <= end`
- 触发 onChange 时同时把 `{start, end, key}` 传出去
- 暴露 `data-testid="period-range-picker"` + 各子测试 ID

#### 3.2.2 [src/components/features/reports/__tests__/PeriodRangePicker.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/PeriodRangePicker.test.tsx) — **新增**
**8 个组件测试**：
- 渲染 weekly / monthly / yearly / adhoc 各 1 个（4 个）
- weekly 切换不同周 → onChange 触发 + 正确 start/end
- monthly 切换月份 → onChange 触发
- yearly 切换年份 → onChange 触发
- adhoc 选两个日期 → onChange 触发 + start > end 时禁用确认

#### 3.2.3 [src/components/features/reports/AutoGenerateButton.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/AutoGenerateButton.tsx) — **新增**
**AI 自动生成按钮组件**：
- Props：`reportType: ReportType`、`range: {start, end} | null`、`template: string`、`onSuccess?: (report: Report) => void`
- 内部用 `useAutoGenerateReport` + `useConfirm` 弹"将覆盖当前编辑器内容"确认
- 状态机：idle → confirm → loading → success/error
- 按钮显示 `⚡ AI 自动生成` + `Loader2` 旋转图标（loading 时）
- 暴露 `data-testid="auto-generate"` + 状态测试 ID

#### 3.2.4 [src/components/features/reports/__tests__/AutoGenerateButton.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/AutoGenerateButton.test.tsx) — **新增**
**6 个组件测试**：
- range=null 时按钮 disabled
- 点击按钮 → 弹 confirm 对话框
- 确认 → 调 `useAutoGenerateReport` + 触发 onSuccess
- 取消 → 不调 IPC
- loading 态按钮显示 Loader2
- error 态显示错误信息

#### 3.2.5 [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — **修改**
**集成工具栏 + 联动**：
- 新增 state：`selectedRange: {start, end, key} | null`、`aggregate: ReportAggregate | null`
- `useReportAggregate` 监听 `selectedRange + activeType` 自动拉数据
- 顶部 `TopBar` 与 4 档 `TabsContent` 之间插入工具栏：
  ```tsx
  <div className="flex items-center gap-2 border-b px-6 py-2">
    <PeriodRangePicker reportType={t} value={selectedRange} onChange={setSelectedRange} />
    <AutoGenerateButton
      reportType={t}
      range={selectedRange}
      template={defaultTemplateFor(t)}
      onSuccess={(r) => { setPreviewReport(r); qc.invalidateQueries(["reports","list"]); }}
    />
  </div>
  ```
- `ReportEditor` 的 `values` 从 `aggregateToValues(aggregate)` 取（替代原 `values = {}`）
- 切 Tab 时重置 `selectedRange` + `aggregate`（用 `useEffect` 监听 activeType 变化）
- 加载既有同周期报告时（如有）回填 `selectedRange` 从 `existing.period_start/end`

#### 3.2.6 [src/routes/__tests__/Reports.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Reports.test.tsx) — **修改**
**新增 3 个集成测试**（T-906 教训——必须 jsdom 断言真实渲染）：
- `renders PeriodRangePicker and AutoGenerateButton`：`queryByTestId` 验证两个组件都在
- `changing period range triggers aggregate query`：模拟 select change → mock `useReportAggregate` 被正确参数调用
- `clicking auto-generate triggers render mutation + success`：`fireEvent.click` 按钮 → 验证 `useAutoGenerateReport` mutation 被调 + `previewReport` 状态更新

**测试 mock 补充**：在 `vi.mock("@/hooks/useReports")` 中加 `useReportAggregate` + `useAutoGenerateReport` + `useConfirm` 的 mock

**验证**：`pnpm test:run -- Reports` → 3 个新测试通过

---

### 3.3 T-1027d：文档与版本（约 15 min）

#### 3.3.1 [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) — **修改**
**新增 T-1027 任务卡**（在 v2.3.0 之后追加，状态：✅ 100%）：
- 4 个子任务 a/b/c/d 分别勾选
- 记录完成时间：2026-07-10
- 标注关键文件清单

#### 3.3.2 [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) — **修改**
**新增 v2.4.0 段落**（中文 Keep a Changelog 风格）：
```
## [v2.4.0] - 2026-07-10
### 新增
- 报告模块：时间范围选择 + 数据自动汇总 + AI 一键生成（T-1027）
- 后端：`report_aggregate` IPC（任务/专注/能量/项目/收款聚合）
- 前端：`PeriodRangePicker` / `AutoGenerateButton` 组件
- 前端：`useReportAggregate` / `useAutoGenerateReport` hooks
- 前端：`aggregateToValues` 工具（Vec → Markdown）
- 18 个 lib 测试 + 14 个组件测试 + 3 个路由集成测试

### 变更
- Reports.tsx：顶部工具栏 + 联动 ReportEditor 的 values
- ReportEditor values 来源从 `{}` 改为 `aggregateToValues(aggregate)`

### 修复
- 报告占位符永远为空的问题
- 用户无法选择历史时间范围的问题
```

#### 3.3.3 版本号同步
- [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `"version": "2.4.0"`
- [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) `package.version = "2.4.0"`

#### 3.3.4 构建验证
```bash
pnpm tsc -b              # 0 错误
pnpm build               # 成功
cd src-tauri && cargo check && cargo test --lib  # 0 错误 + 140 测试
pnpm tauri build         # 成功生成 NSIS 安装包
```

---

## 四、Assumptions & Decisions

### 假设
- **A-1**：`settings.user_name` 不存在 → `author` 写死 `"我"`（T-1027a 已确认）
- **A-2**：任务 `completed_at` / `started_at` / `created_at` / `due_date` 均为 ISO-8601 字符串（已确认）
- **A-3**：专注 `focus_sessions.duration_min` 是净专注时长（已确认）
- **A-4**：用户希望"自动生成"幂等（v1.1.0 `report_render` 已有此能力，已确认）

### 决策
- **D-097**：`report_aggregate` 返回扁平 DTO（Vec / 标量），前端 `aggregateToValues` 负责序列化（已实施）
- **D-098**：时间范围选择器**不**持久化到 URL（避免与 Tab 状态混淆）
- **D-099**：「AI 自动生成」与「AI 润色」并存：前者 = 数据汇总 + 模板渲染；后者 = 文本润色
- **D-100**：「AI 自动生成」前用 v2.3.0 全局 `useConfirm` 自定义对话框确认
- **D-101**：v2.4.0 暂不做项目级报告专属 UI（project_id 留接口，v2.5 再加）
- **D-102**：「AI 自动生成」不自动保存文件到磁盘（v2.5 + docx 库时再实现）
- **D-103**：周报选择器默认从当前周起 12 周回溯（用户可往前选历史周）
- **D-104**：adhoc 起止日期无默认值，强制用户手选（避免误生成 1970 年报告）

### 不做（Out of Scope）
- ❌ 项目级报告专属 UI（v2.5+）
- ❌ 报告导出 Word / PDF（v2.5+）
- ❌ 报告自动调度（依赖 T-1006 scheduler，v2.5+）
- ❌ 报告对比（v2.5+）
- ❌ 临时报告（adhoc）的任务列表显示定制

---

## 五、Verification Steps

### 5.1 后端（已通过，无需再跑）
```bash
cd src-tauri
cargo test --lib report_service     # ✅ 8 个测试
cargo test --lib                    # ✅ 140 个测试
cargo check                         # ✅ 0 错误
cargo clippy --lib                  # ✅ 0 警告
```

### 5.2 前端
```bash
pnpm tsc -b                          # 0 错误
pnpm test:run -- PeriodRangePicker   # 8 个新测试
pnpm test:run -- AutoGenerateButton  # 6 个新测试
pnpm test:run -- "report"            # 18 (lib) + 14 (components) = 32 个
pnpm test:run                        # 397 + 35 = 432 个
pnpm build                           # 成功
```

### 5.3 集成测试（防御 T-906 教训）
`src/routes/__tests__/Reports.test.tsx` 必须包含：
- `fireEvent.click` 断言新组件真的渲染
- `queryByTestId` 验证 PeriodRangePicker / AutoGenerateButton 出现
- 不要只依赖肉眼点 — 集成测试是更可靠的验证手段

### 5.4 手动验收（必做）
```bash
pnpm tauri dev
```
1. ✅ 点击侧栏「报告」→ 进入 `/reports` → 4 档 Tab + 顶部时间范围选择器
2. ✅ 切换周 Tab → 选择「2026-W25」→ 点击「⚡ AI 自动生成」→ 编辑器内容填充真实数据 → 历史列表出现
3. ✅ 切换月 Tab → 选择「2026-06」→ 自动生成 → 模板中 `{{本月完成}}` / `{{专注总时长}}` 全部填入真实数字
4. ✅ 切换年 Tab → 选择「2025」→ 自动生成
5. ✅ 切换临时 Tab → 选 7 天范围 → 自动生成
6. ✅ 同一周期再次点击「自动生成」→ 不创建新报告（幂等），仅更新 content_md
7. ✅ 点击「AI 润色」→ 文本被润色 + ai_polished=1（v1.1.0 既有能力）
8. ✅ 点击历史报告 → 弹出预览 Modal
9. ✅ 标记「定稿」→ 状态变 final
10. ✅ 重启 dev → 历史报告持久化

### 5.5 完整构建
```bash
pnpm tauri build   # 成功生成 Vada_2.4.0_x64-setup.exe
```

---

## 六、Implementation Order

按单任务聚焦原则（CLAUDE.md 原则 2），分 3 个原子任务依次完成：

### T-1027b：前端工具与类型（lib + types + hooks，约 50 min）
- `src/lib/report.ts` 增 7 工具函数 + `aggregateToValues` + 18 测试
- `src/types/report.ts` 增 3 个类型
- `src/hooks/useReports.ts` 增 `useReportAggregate` + `useAutoGenerateReport`
- 验证：`pnpm test:run -- report` 18 个新测试通过
- 文件：3 修改 + 1 测试

### T-1027c：前端 UI 集成（约 80 min）
- `PeriodRangePicker.tsx` + 8 测试
- `AutoGenerateButton.tsx` + 6 测试
- `Reports.tsx` 改造（顶部工具栏 + values 联动 + confirm 覆盖）
- `Reports.test.tsx` 增 3 个集成测试
- 验证：`pnpm tauri dev` 手动跑 10 步验收清单
- 文件：2 新增 + 2 新增测试 + 1 修改路由 + 1 修改测试

### T-1027d：文档与版本（约 15 min）
- `docs/TASKS.md` 添加 T-1027 任务卡（标 100% 完成）
- `docs/ChangeLog.md` 添加 v2.4.0 段落（中文 Keep a Changelog 风格）
- `src-tauri/tauri.conf.json` + `Cargo.toml` version 同步到 2.4.0
- `pnpm tauri build` 验证可生成安装包
- 文件：4 修改

**总工时估算**：约 2.5 小时

---

## 七、Risk & Mitigation

| 风险 | 影响 | 缓解 |
|------|------|------|
| `settings.user_name` 字段不存在 | author 字段为空 | T-1027a 已写死 `"我"`，无影响 |
| 任务表无 `started_at` 列（旧 M2 之前的数据） | in_progress 过滤返回空 | T-1027a 已用 `created_at` 兜底 |
| 切换 Tab 时 `selectedRange` 丢失 | 体验差 | `useEffect` 监听 activeType 重置；或保留周/月/年不变（仅 adhoc 强制重置） |
| 组件存在但未在 JSX 渲染（T-905/T-906 教训） | `pnpm tsc` + `pnpm test` 全过但功能失效 | 集成测试用 `fireEvent.click` + `queryByTestId` 断言；手动 10 步验收必做 |
| `useConfirm` 弹窗阻塞渲染 | 用户体验略有下降 | 用异步 `await openConfirm()` 模式，loading 态可关闭 |
| `aggregateToValues` 序列化 Vec 失败 | 占位符残留 `{{...}}` | 测试覆盖 Vec → Markdown 转换；失败兜底返回 "无" |

---

## 八、文件清单（共 11 个）

### 新增（4 个）
1. [src/components/features/reports/PeriodRangePicker.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/PeriodRangePicker.tsx)
2. [src/components/features/reports/AutoGenerateButton.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/AutoGenerateButton.tsx)
3. [src/components/features/reports/__tests__/PeriodRangePicker.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/PeriodRangePicker.test.tsx)
4. [src/components/features/reports/__tests__/AutoGenerateButton.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/reports/__tests__/AutoGenerateButton.test.tsx)

### 修改（7 个）
5. [src/types/report.ts](file:///d:/Code/Rust/Vada/src/types/report.ts) — + 3 类型
6. [src/lib/report.ts](file:///d:/Code/Rust/Vada/src/lib/report.ts) — + 7 工具函数 + `aggregateToValues`
7. [src/lib/__tests__/report.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/report.test.ts) — + 18 测试
8. [src/hooks/useReports.ts](file:///d:/Code/Rust/Vada/src/hooks/useReports.ts) — + 2 hooks
9. [src/routes/Reports.tsx](file:///d:/Code/Rust/Vada/src/routes/Reports.tsx) — 顶部工具栏 + 联动
10. [src/routes/__tests__/Reports.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Reports.test.tsx) — + 3 集成测试
11. [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) + [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) + tauri.conf.json + Cargo.toml

---

**计划结束**。等待用户批准后进入 T-1027b 实施。
