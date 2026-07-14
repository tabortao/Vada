# Vada 日历模块优化 + 任务台取消日历 Tab — 实施计划

> **任务编号**：T-1060（任务台取消日历 Tab）+ T-1061（日历页面 4 视图重写）
> **目标版本**：v2.6.12
> **参考设计**：`docs/Reference/滴答清单/20260714_*.png`（5 张截图）
> **执行模式**：KISS + YAGNI，测试先行，按依赖顺序串行

---

## 0. Summary（总览）

按用户 2 个新需求分两阶段实施：

| 任务 | 范围 | 工作量 | 风险点 |
|------|------|--------|--------|
| **T-1060 取消任务台日历 Tab** | ViewSwitcher / Tasks.tsx / 测试 | 极小 | 低，机械删除 |
| **T-1061 日历 4 视图重写** | 4 个视图组件 + 切换器 + Calendar 路由 + 测试 | 中等 | 中，需小心拆分 4 视图的纯函数 |

**前置约束**：
- 已有 `CalendarView.tsx`（月视图）保留作为 T-1061 重构的参考
- 4 视图切换器按用户选择：日历内容区上方居中放切换按钮
- 4 视图：年 / 月 / 周 / 日程（议程）
- 数据源保持不变（Task 列表 + Project 列表）
- 任务字段仅有 `due_date: ISO8601`，无 start_time / end_time；按 due_date 解析时间

---

## 1. Current State Analysis（当前状态）

### 1.1 任务台日历 Tab（要删）
- [`ViewSwitcher.tsx`](d:\Code\Rust\Vada\src\components\features\tasks\ViewSwitcher.tsx)：
  - `ViewMode` 含 `"calendar"`
  - `OPTIONS` 数组含 `{ key: "calendar", label: "日历", icon: CalendarDays }`
- [`Tasks.tsx`](d:\Code\Rust\Vada\src\routes\Tasks.tsx#L179-L185)：
  - 当 `viewMode === "calendar"` 渲染 `<CalendarView ... />`
- [`ViewSwitcher.test.tsx`](d:\Code\Rust\Vada\src\components\features\tasks\__tests__\ViewSwitcher.test.tsx)：
  - 7 个测试用例，3 个直接验证 "日历" 按钮

### 1.2 日历路由页面（要重写）
- [`Calendar.tsx`](d:\Code\Rust\Vada\src\routes\Calendar.tsx)：
  - 现状：直接套用 `CalendarView` 月视图
  - 缺：4 视图切换、4 视图渲染分支
- [`CalendarView.tsx`](d:\Code\Rust\Vada\src\components\features\tasks\CalendarView.tsx)：
  - 现状：仅月视图（6×7 网格）
  - 复用价值：月视图渲染逻辑、任务日期桶逻辑
- 路由：`App.tsx` 已挂 `/calendar → CalendarPage`（✅ 无需改）
- 主导航：`PrimaryNav.tsx` 已有「日历」入口（✅ 保留）
- 任务台内的 `TasksSecondaryPanel.tsx`：与日历路由无关，无需改

### 1.3 参考设计要点（5 张截图）
- **年视图**：4×3 = 12 个月网格，每格小月历（周一-周日 7 列），蓝色高亮周末
- **月视图**：6×7 网格，每格显示日期 + 当天任务（带时间标签如 "8:00"）
- **周视图**：7 列 × 24 小时时间轴，任务以"色块 + 时间段"显示
- **日程视图**：按天分组，左侧大日期（6 / 周三 / 廿二），右侧是当天任务时间线（圆点 + 时间 + 彩色块）
- **底部 Tab 切换器**：固定底部居中，胶囊样式（参考图中含 7 个 tab + "立即升级"按钮，但只实现 4 个）

### 1.4 数据结构
- 任务仅有 `due_date: string | null`（ISO8601），如 `"2026-07-15T08:00:00.000Z"`
- 时间提取：解析 `due_date` 含 `T` 部分则取 HH:mm，否则用 `created_at` 兜底
- 项目颜色：`Project.color ?? getProjectDisplayColor(p)`

---

## 2. Proposed Changes（具体改动）

### 阶段 1：T-1060 任务台取消日历 Tab（极小改动，先做）

#### 2.1.1 [`ViewSwitcher.tsx`](d:\Code\Rust\Vada\src\components\features\tasks\ViewSwitcher.tsx)
- **删除**：`CalendarDays` import
- **修改**：`ViewMode` 去掉 `"calendar"` → `"list" | "kanban" | "project"`
- **修改**：`OPTIONS` 数组删除 `{ key: "calendar", label: "日历", icon: CalendarDays }` 项
- **修改**：更新文件头注释（4 选项 → 3 选项）

#### 2.1.2 [`Tasks.tsx`](d:\Code\Rust\Vada\src\routes\Tasks.tsx)
- **删除**：`import { CalendarView } from "@/components/features/tasks/CalendarView"`
- **修改**：`viewMode` 初始化态不变（`"list"`），但用类型缩窄后代码可读性更好
- **删除**：`viewMode === "calendar"` 分支（line 179-185）
- **修改**：现有 `viewMode === "kanban" | "project" | default(list)` 三分支逻辑不变
- **不删除**：`CalendarView` 组件本身（T-1061 会在 Calendar 路由中复用为月视图）

#### 2.1.3 [`ViewSwitcher.test.tsx`](d:\Code\Rust\Vada\src\components\features\tasks\__tests__\ViewSwitcher.test.tsx)
- **修改**：测试 "渲染 4 个视图按钮" → "渲染 3 个视图按钮"
- **修改**：移除 "点击'日历'触发 onChange('calendar')" 用例
- **修改**："所有 ViewMode 枚举值都受支持" 用例去掉 `"calendar"`，断言模式改为 3 个
- **修改**：导出 `ViewMode` 测试断言去掉 `"calendar"`

---

### 阶段 2：T-1061 日历 4 视图重写

#### 2.2.1 新增工具函数 [`lib/calendarGrid.ts`](d:\Code\Rust\Vada\src\lib\calendarGrid.ts)
- 目的：所有日历视图共用的纯函数（便于单测）
- 内容：
  - `taskDayKey(t: Task): string | null` — 从 `CalendarView.tsx` 抽离出来（YYYY-MM-DD 本地时区）
  - `taskTimeKey(t: Task): string | null` — 提取 "HH:mm"（due_date 含 T 部分）
  - `buildMonthGrid(year, monthIdx, tasks): Cell[]` — 月视图 6×7 网格（从 `CalendarView.tsx` 抽离）
  - `buildYearMonths(year): { year, monthIdx, label, cells: Cell[] }[]` — 年视图 4×3 月份数据
  - `buildWeekColumns(weekStart: Date, tasks: Task[]): Column[]` — 周视图 7 列数据
  - `groupAgendaByDay(tasks: Task[]): { dayKey, dayLabel, dayOfMonth, weekdayLabel, lunarOrCn, tasks }[]` — 日程视图按天分组
  - `WEEKDAY_LABELS = ["一", "二", "三", "四", "五", "六", "日"]`（保留中文字符）

#### 2.2.2 新增工具测试 [`lib/__tests__/calendarGrid.test.ts`](d:\Code\Rust\Vada\src\lib\__tests__\calendarGrid.test.ts)
- 覆盖：
  - `taskDayKey`：due_date / created_at 兜底 / null 安全
  - `taskTimeKey`：有 T 部分返回 "HH:mm"，无 T 部分返回 null
  - `buildMonthGrid`：6×7 = 42 格，首列周一
  - `buildYearMonths`：12 个月正确（monthIdx 0-11）
  - `buildWeekColumns`：7 列正确，跨月日期处理
  - `groupAgendaByDay`：按 dayKey 排序、空数组、null 过滤

#### 2.2.3 新增 [`components/features/calendar/CalendarYearView.tsx`](d:\Code\Rust\Vada\src\components\features\calendar\CalendarYearView.tsx)
- 4×3 网格 12 个月，每格：
  - 月份标题（一月 / 二月 / ...）
  - 7 列周标签（一-日）
  - 6 行日期（30/31 格）
  - 周末（周六/日）蓝色高亮
  - 今天高亮（primary 色 + 圆点）
- 单元格点击 → 调用 `onDayClick(date)`（打开 TaskFormDialog）
- 任务标识：可选（用户截图中年视图没有显示任务，只有日期；KISS 保持简洁）

#### 2.2.4 新增 [`components/features/calendar/CalendarMonthView.tsx`](d:\Code\Rust\Vada\src\components\features\calendar\CalendarMonthView.tsx)
- 复用 `buildMonthGrid` 函数
- 6×7 网格：
  - 表头：周一-周日
  - 每格：日期 + 至多 3 个任务标题 + "+N"
  - 任务左侧色条按项目色
  - 已完成 line-through + 灰色
  - 今天高亮
- 任务点击 → onEdit / onOpenDetail
- 数据流：tasks / projects / cursor / onEdit / onOpenDetail（与现有 CalendarView 保持兼容）

#### 2.2.5 新增 [`components/features/calendar/CalendarWeekView.tsx`](d:\Code\Rust\Vada\src\components\features\calendar\CalendarWeekView.tsx)
- 7 列（周一-周日）× 24 小时时间轴
- 顶部表头：周数（36周）+ 周一-周日日期
- 左侧时间轴：00:00 - 23:00（每小时一行）
- 任务块：基于 `taskTimeKey` 提取的 HH:mm 计算 Y 位置
  - 有时间的任务：按时段显示（默认 1 小时 = 48px 高度）
  - 无时间的任务：固定在顶部"全天"区域
- 任务块左侧色条 + 标题 + 时间范围
- 任务点击 → onEdit / onOpenDetail

#### 2.2.6 新增 [`components/features/calendar/CalendarAgendaView.tsx`](d:\Code\Rust\Vada\src\components\features\calendar\CalendarAgendaView.tsx)
- 复用 `groupAgendaByDay`
- 按天分组（无任务的日期不显示）
- 每天布局：
  - 左侧：大日期数字 + 星期 + 农历/中文（如"廿二"，无农历库时用"今天"/"明天"）
  - 右侧：时间线任务列表
    - 每条：圆点（项目色）+ 时间 + 任务标题（彩色块背景）
    - 时间用 `taskTimeKey` 提取（无时间则不显示时间列）
- 任务点击 → onEdit / onOpenDetail

#### 2.2.7 新增 [`components/features/calendar/CalendarViewSwitcher.tsx`](d:\Code\Rust\Vada\src\components\features\calendar\CalendarViewSwitcher.tsx)
- 4 个 Tab：年 / 月 / 周 / 日程
- 受控组件（value + onChange）
- 样式：底部居中固定，胶囊 + 当前项高亮（参考截图风格）
- `data-testid="calendar-view-switcher"`

#### 2.2.8 新增 [`components/features/calendar/CalendarViewSwitcher.test.tsx`](d:\Code\Rust\Vada\src\components\features\calendar\__tests__\CalendarViewSwitcher.test.tsx)
- 渲染 4 个 Tab
- 点击各 Tab 触发 onChange
- 当前 value 高亮（aria-pressed="true"）

#### 2.2.9 新增 [`components/features/calendar/__tests__/CalendarYearView.test.tsx`](d:\Code\Rust\Vada\src\components\features\calendar\__tests__\CalendarYearView.test.tsx)
- 渲染 12 个月份标题
- 渲染 4×3 网格
- 今天高亮
- 点击某天触发 onDayClick

#### 2.2.10 新增 [`components/features/calendar/__tests__/CalendarMonthView.test.tsx`](d:\Code\Rust\Vada\src\components\features\calendar\__tests__\CalendarMonthView.test.tsx)
- 渲染月历标题、7 天列头
- 任务按 due_date 分发
- 同一日期 >3 任务显示 +N
- 上一月/下一月/今天按钮
- 任务点击触发 onOpenDetail

#### 2.2.11 新增 [`components/features/calendar/__tests__/CalendarWeekView.test.tsx`](d:\Code\Rust\Vada\src\components\features\calendar\__tests__\CalendarWeekView.test.tsx)
- 渲染 7 列 + 24 小时时间轴
- 任务按时段定位
- 全天任务在顶部
- 任务点击触发 onEdit

#### 2.2.12 新增 [`components/features/calendar/__tests__/CalendarAgendaView.test.tsx`](d:\Code\Rust\Vada\src\components\features\calendar\__tests__\CalendarAgendaView.test.tsx)
- 按天分组
- 无任务日期不显示
- 多任务按时间排序
- 任务点击触发 onEdit

#### 2.2.13 重写 [`Calendar.tsx`](d:\Code\Rust\Vada\src\routes\Calendar.tsx)
- 顶部布局：
  - TopBar：title="日历"（不变），右侧放「+ 新建任务」按钮
  - TopBar 下方：视图模式指示 + 上一期间 / 今天 / 下一期间（根据视图模式自适应）
  - 例如月视图：< 9月 > / 今天，月显示"9月"；年显示"2026年"；周显示"9月4日 - 9月10日"；日程显示"9月"
- 内容区：根据 `viewMode` 渲染 4 个视图组件
- 底部：固定居中 `<CalendarViewSwitcher value={viewMode} onChange={setViewMode} />`
- 集成 TaskFormDialog：点击日期 / + 按钮时打开（默认 due_date 预填）
- 保留点击任务打开编辑/详情面板
- 文件大小控制 ≤ 200 行

#### 2.2.14 新增 [`__tests__/Calendar.test.tsx`](d:\Code\Rust\Vada\src\routes\__tests__\Calendar.test.tsx)
- 默认 viewMode = "month"
- 4 个 Tab 切换生效
- + 新建按钮打开对话框
- 任务点击触发 onEdit

#### 2.2.15 [旧文件处理] `src/components/features/tasks/CalendarView.tsx`
- 不删除（仍可被其他代码引用）
- 加 `// @deprecated v2.6.12 moved to src/components/features/calendar/CalendarMonthView.tsx` 注释
- 测试文件 `CalendarView.test.tsx` 同步保留（无破坏性改动）

---

## 3. Assumptions & Decisions（关键决策）

| 决策 | 选项 | 理由 |
|------|------|------|
| 视图切换器位置 | 日历内容区上方居中 | 用户确认 |
| 周视图样式 | 7 列 × 24 小时时间轴 | 用户确认 + 截图 |
| 日程视图样式 | 按日期分组的时间线 | 用户确认 + 截图 |
| 截图未提供 | 采用通用滴答清单标准结构 | 用户确认 |
| 任务时间字段 | 仅 due_date，无 start_time | 现有数据结构 |
| CalendarView 旧文件 | 保留 + @deprecated，不破坏 | 既有引用 + 单测 |
| 视图切换器文案 | 年视图 / 月视图 / 周视图 / 日程视图 | 与截图一致 |
| 任务颜色映射 | 项目色 + 状态灰（已完成） | 与现有 CalendarView 一致 |
| 月份/日期格式 | 中文（"9月"、"周三"、"廿二"） | 沿用现有 i18n 风格 |
| 农历显示 | KISS：无农历库，"廿二"用中文数字兜底或省略 | 不引入新依赖 |
| 顶部日期切换 | 月：`< 9月 >` / 年：`<< 2023年 >>` / 周：`< 9月4日 - 9月10日 >` / 日程：`< 9月 >` | 与截图一致 |

---

## 4. Verification（验证步骤）

### 阶段 1（T-1060）：
```bash
cd d:\Code\Rust\Vada
pnpm tsc -b                    # TypeScript 检查
pnpm test:run -- ViewSwitcher  # ViewSwitcher 3 个测试通过
pnpm build                     # Vite 构建
```

### 阶段 2（T-1061）：
```bash
cd d:\Code\Rust\Vada
pnpm tsc -b                    # TypeScript 检查
pnpm test:run -- calendarGrid  # 工具函数单测
pnpm test:run -- Calendar      # 4 个视图组件测试 + 路由测试
pnpm build                     # Vite 构建
cd src-tauri
cargo check                    # Rust 检查（无后端改动，应直接通过）
```

### 集成验证：
1. `pnpm tauri dev` 启动应用
2. 任务台：确认只剩 3 个 Tab（列表/看板/项目），无"日历"
3. 点击侧边栏"日历" → 路由到 /calendar → 默认显示月视图
4. 测试 4 个 Tab 切换：年 → 月 → 周 → 日程
5. 月视图：任务按 due_date 落在日期格，点击任务打开编辑
6. 周视图：有时段的任务按时段定位，无时段任务在顶部
7. 日程视图：按天分组，今天/明天识别正确
8. 年视图：12 个月正确显示（4×3 网格），今天高亮

### 文档更新：
- `docs/ChangeLog.md`：v2.6.12 条目
- `docs/TASKS.md`：T-1060 / T-1061 状态更新
- `src-tauri/tauri.conf.json` + `src-tauri/Cargo.toml`：版本号 2.6.12

---

## 5. Out of Scope（不在范围）

- 不实现：日视图、多日视图、多周视图（用户只要求 4 视图）
- 不实现：农历/节假日（KISS，截图"廿二"用简单中文兜底）
- 不引入：dayjs / date-fns / 农历库等重型日期库（使用原生 Date + 自写工具）
- 不实现：任务拖拽到日历格子（v2.6.12 仅展示，可后续 P1 增强）
- 不实现：日历分享、导出 iCal（KISS，v2.6.12 只做视图层）

---

## 6. Execution Order（执行顺序）

```
T-1060 阶段 1（任务台取消日历 Tab）
  ├─ 2.1.1 ViewSwitcher.tsx
  ├─ 2.1.2 Tasks.tsx
  └─ 2.1.3 ViewSwitcher.test.tsx

T-1061 阶段 2（日历 4 视图重写）
  ├─ 2.2.1 lib/calendarGrid.ts (新)
  ├─ 2.2.2 lib/__tests__/calendarGrid.test.ts (新)
  ├─ 2.2.7 CalendarViewSwitcher.tsx (新)
  ├─ 2.2.8 CalendarViewSwitcher.test.tsx (新)
  ├─ 2.2.3 CalendarYearView.tsx (新)
  ├─ 2.2.4 CalendarMonthView.tsx (新) ← 复用 2.2.1 buildMonthGrid
  ├─ 2.2.5 CalendarWeekView.tsx (新)
  ├─ 2.2.6 CalendarAgendaView.tsx (新) ← 复用 2.2.1 groupAgendaByDay
  ├─ 2.2.9 ~ 2.2.12 4 个视图组件测试 (新)
  ├─ 2.2.13 Calendar.tsx 重写
  └─ 2.2.14 Calendar.test.tsx (新)

最终验证
  ├─ pnpm tsc -b
  ├─ pnpm test:run
  ├─ pnpm build
  └─ pnpm tauri build
```
