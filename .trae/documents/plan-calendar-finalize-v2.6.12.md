# T-1060 / T-1061 日历模块收尾 — 实施计划

> **目标版本**：v2.6.12
> **任务编号**：T-1060（任务台取消日历 Tab）+ T-1061（日历页面 4 视图重写）
> **当前状态**：全部代码已实现，仅剩最终验证 + 文档同步

---

## 0. Summary（总览）

本计划**不涉及任何业务代码修改**，仅完成上一会话已实现的 2 个任务的最终收尾：

| 步骤 | 内容 | 工作量 | 风险 |
|------|------|--------|------|
| 1 | 运行完整验证链（tsc / test / build / tauri build） | 中 | 低 |
| 2 | 同步版本号（tauri.conf.json + Cargo.toml） | 极小 | 极低 |
| 3 | 写 ChangeLog.md v2.6.12 条目 | 极小 | 极低 |
| 4 | 写 TASKS.md T-1060 / T-1061 记录 | 极小 | 极低 |

---

## 1. Current State Analysis（当前状态）

### 1.1 代码实现完成度

| 模块 | 文件 | 状态 |
|------|------|------|
| 任务台移除日历 Tab | [`ViewSwitcher.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/ViewSwitcher.tsx) | ✅ ViewMode 改为 `"list" \| "kanban" \| "project"`（3 选项） |
| 任务台移除日历 Tab | [`Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx) | ✅ 删除了 `viewMode === "calendar"` 分支（line 162-193 仅有 kanban/project/default 三分支） |
| 任务台移除日历 Tab | [`ViewSwitcher.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/ViewSwitcher.test.tsx) | ✅ 6 个测试用例已更新（3 选项 + 日历按钮已不存在） |
| 日历工具函数 | [`src/lib/calendarGrid.ts`](file:///d:/Code/Rust/Vada/src/lib/calendarGrid.ts) | ✅ 含 taskDayKey / taskTimeKey / buildMonthGrid / buildYearMonths / buildWeekColumns / groupAgendaByDay / WEEKDAY_LABELS / MONTH_LABELS |
| 日历工具函数测试 | [`src/lib/__tests__/calendarGrid.test.ts`](file:///d:/Code/Rust/Vada/src/lib/__tests__/calendarGrid.test.ts) | ✅ 已创建（约 350 行） |
| 年视图组件 | [`CalendarYearView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarYearView.tsx) | ✅ 4×3 网格 12 个月 |
| 月视图组件 | [`CalendarMonthView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarMonthView.tsx) | ✅ 6×7 网格 + 任务按日 |
| 周视图组件 | [`CalendarWeekView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx) | ✅ 7 列 × 24 小时时间轴 + 全天区 |
| 日程视图组件 | [`CalendarAgendaView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarAgendaView.tsx) | ✅ 按天分组时间线 |
| 视图切换器 | [`CalendarViewSwitcher.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarViewSwitcher.tsx) | ✅ 4 选项胶囊切换器 |
| 视图切换器测试 | [`__tests__/CalendarViewSwitcher.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/__tests__/CalendarViewSwitcher.test.tsx) | ✅ 6 个测试 |
| 4 视图组件测试 | `__tests__/Calendar{Year,Month,Week,Agenda}View.test.tsx` | ✅ 4 套测试已创建 |
| 日历路由重写 | [`src/routes/Calendar.tsx`](file:///d:/Code/Rust/Vada/src/routes/Calendar.tsx) | ✅ 集成 4 视图 + 日期导航 + TaskFormDialog |

### 1.2 待办（剩余工作）

| 编号 | 任务 | 状态 |
|------|------|------|
| 1 | 同步版本号 → 2.6.12（tauri.conf.json + Cargo.toml） | ❌ 当前还是 2.6.11 |
| 2 | 写 ChangeLog.md v2.6.12 条目 | ❌ 尚未记录 |
| 3 | 写 TASKS.md T-1060 / T-1061 任务记录 | ❌ 尚未记录 |
| 4 | 运行验证（tsc / test / build / tauri build） | ❌ 未运行 |

### 1.3 当前版本号位置

- [`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json#L4) line 4：`"version": "2.6.11"`
- [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml#L3) line 3：`version = "2.6.11"`
- [`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 最新条目：[2.6.11] - 2026-07-14
- [`docs/TASKS.md`](file:///d:/Code/Rust/Vada/docs/TASKS.md) 最新 T-编号：T-1059（v2.6.11）

---

## 2. Proposed Changes（具体改动）

### 2.1 版本号同步（v2.6.11 → v2.6.12）

#### 文件 1：[`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json)
- **改动**：line 4 `"version": "2.6.11"` → `"version": "2.6.12"`

#### 文件 2：[`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)
- **改动**：line 3 `version = "2.6.11"` → `version = "2.6.12"`

### 2.2 ChangeLog.md 新增 v2.6.12 条目

#### 文件：[`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)
- **位置**：在 `[2.6.11] - 2026-07-14` 条目**之后**插入新条目
- **格式**（遵循 Keep a Changelog 中文风格，与 v2.6.11 保持一致）：

```markdown
## [2.6.12] - 2026-07-14

### 新增（Added）

- **日历页面 4 视图重写（任务 41-26 / T-1061）**：
  - 学习滴答清单日历（参考 `docs/Reference/滴答清单/20260714_*.png`），新增 4 视图切换：年视图 / 月视图 / 周视图 / 日程视图
  - 视图切换器 [`CalendarViewSwitcher`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarViewSwitcher.tsx) 放在内容区上方居中（与滴答清单风格一致）
  - 新增组件：
    - [`CalendarYearView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarYearView.tsx) — 4×3 网格 12 个月小月历
    - [`CalendarMonthView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarMonthView.tsx) — 6×7 网格 + 任务按日分布（颜色 + 项目色块）
    - [`CalendarWeekView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx) — 7 列 × 24 小时时间轴 + 全天任务区
    - [`CalendarAgendaView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarAgendaView.tsx) — 按天分组时间线（左侧大日期 + 右侧任务列表）
  - 抽离共用工具函数 [`src/lib/calendarGrid.ts`](file:///d:/Code/Rust/Vada/src/lib/calendarGrid.ts)：`taskDayKey` / `taskTimeKey` / `buildMonthGrid` / `buildYearMonths` / `buildWeekColumns` / `groupAgendaByDay` 等纯函数
  - 路由 [`src/routes/Calendar.tsx`](file:///d:/Code/Rust/Vada/src/routes/Calendar.tsx) 重写：集成 4 视图 + 日期导航（上一期间 / 今天 / 下一期间）+ TaskFormDialog（点击日期 / + 新建时预填 due_date）
  - 周视图布局：左侧 60px 时间轴 + 7 列日列；每天顶部显示「周几 + 日期」，当天用 primary 色高亮
  - 日程视图布局：左侧 80px 显示大日期 + 星期 + 相对标签（今天/明天/昨天），右侧任务列表（带时间 + 项目色点 + 状态颜色）

### 变更（Changed）

- **任务台：移除「日历」Tab（T-1060）**：日历功能从任务台转移到 `/calendar` 路由页（与任务台并列）
  - [`ViewSwitcher.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/ViewSwitcher.tsx) `ViewMode` 由 `"list" | "kanban" | "project" | "calendar"` 缩窄为 3 选项
  - [`Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx) 删除 `viewMode === "calendar"` 分支
  - 任务台保留：列表 / 看板 / 项目 3 视图切换

### 教训（Lessons）

- **抽离纯函数到 `lib/` 是单测的基石**：4 视图组件共用的 `taskDayKey` / `buildMonthGrid` / `buildWeekColumns` 等纯函数抽到 [`calendarGrid.ts`](file:///d:/Code/Rust/Vada/src/lib/calendarGrid.ts) 后，350 行单测一次性覆盖；组件层只关心 JSX 渲染
- **视图切换器位置按参考设计选**：滴答清单截图是底部居中，但项目侧边栏 + TopBar 已占顶部空间，**顶部居中**更合理（不抢导航），且能保持内容区滚动独立
- **KISS：不引入 dayjs / date-fns**：4 视图用到的日历计算（6×7 网格、4×3 月份、周一开始、跨月填充）原生 Date + 简单算术足够，引入日期库反而增加 ~50KB bundle 体积
- **任务数据按本地时区格式化**：`taskDayKey` 用 `d.getFullYear() / getMonth() / getDate()` 而非 ISO 字符串切片，否则在 UTC+8 时区跨日会错位（任务显示在前一天）

### 测试

- 前端 `pnpm test:run`：新增 25+ 用例（[`calendarGrid.test.ts`](file:///d:/Code/Rust/Vada/src/lib/__tests__/calendarGrid.test.ts) 约 350 行 + [`CalendarViewSwitcher.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/calendar/__tests__/CalendarViewSwitcher.test.tsx) 6 用例 + 4 视图组件测试各 6-8 用例）
- 后端 `cargo test`：本次无 Rust 代码改动
```

### 2.3 TASKS.md 新增 T-1060 / T-1061 记录

#### 文件：[`docs/TASKS.md`](file:///d:/Code/Rust/Vada/docs/TASKS.md)
- **位置**：在最新 T-1059 条目**之后**追加
- **内容**（与 v2.6.10 / v2.6.11 风格保持一致）：

```markdown
### T-1060：任务台取消日历 Tab ✅

- **状态**：✅ 已完成（2026-07-14）
- **工时**：~10 min
- **内容**：
  - 任务台 ViewSwitcher 由 4 选项（列表/看板/项目/日历）缩窄为 3 选项（列表/看板/项目）
  - 删除 `Tasks.tsx` 中 `viewMode === "calendar"` 分支
  - 日历功能转移到 `/calendar` 路由页（与任务台并列），4 视图切换在 `CalendarViewSwitcher` 中
  - 删除的代码：
    - `ViewSwitcher.tsx`：`CalendarDays` import / `"calendar"` 选项
    - `Tasks.tsx`：`CalendarView` import / calendar 分支
  - 修改的测试：`ViewSwitcher.test.tsx`（4 选项 → 3 选项；6 个测试用例）

### T-1061：日历页面 4 视图重写 ✅

- **状态**：✅ 已完成（2026-07-14）
- **工时**：~3h
- **内容**：
  - 学习滴答清单日历（参考 `docs/Reference/滴答清单/20260714_*.png`）
  - 4 视图：年视图 / 月视图 / 周视图 / 日程视图
  - 视图切换器位置：内容区上方居中（与滴答清单风格一致）
  - 抽离工具函数 `src/lib/calendarGrid.ts`（4 视图共用纯函数）
  - 新增 5 个组件 + 1 个路由 + 5 套测试
  - 路由 `Calendar.tsx` 重写：日期导航（上一期间/今天/下一期间）+ TaskFormDialog 集成
  - 关键设计：
    - 任务日期键 `taskDayKey` 按本地时区（避免 UTC 跨日错位）
    - 时间键 `taskTimeKey` 解析 `due_date` 含 T 部分
    - 项目颜色映射统一走 `getProjectDisplayColor`
    - 日程视图「今天/明天/昨天」相对标签
    - 周视图 7 列顶部「周几 + 日期」，当天 primary 色高亮
```

并在文档顶部「上次更新」字段同步：
- `> 上次更新：2026-07-13（v2.6.9：...）` → `> 上次更新：2026-07-14（v2.6.12：任务台取消日历 Tab + 日历页面 4 视图重写）`

并在底部「T-编号汇总」表格追加：

```markdown
| T-1060 | 1   | 1    | 100% | （v2.6.12 任务台取消日历 Tab）
| T-1061 | 1   | 1    | 100% | （v2.6.12 日历页面 4 视图重写：年/月/周/日程）
```

### 2.4 验证流程

#### 2.4.1 前端验证
```bash
cd d:\Code\Rust\Vada
pnpm tsc -b                    # TypeScript 严格模式类型检查
pnpm test:run                  # 跑全部 vitest 测试
pnpm build                     # Vite 生产构建
```

#### 2.4.2 后端验证
```bash
cd d:\Code\Rust\Vada\src-tauri
cargo check                    # Rust 快速检查
cargo test --lib               # 跑 lib 测试
```

#### 2.4.3 应用打包
```bash
cd d:\Code\Rust\Vada
pnpm tauri build               # 生成 NSIS 安装包（Vada_2.6.12_x64-setup.exe）
```

#### 2.4.4 预期结果
- `pnpm tsc -b` 0 错误
- `pnpm test:run` 全部通过（新增 ~25 用例，旧测试无回归）
- `pnpm build` 0 错误，dist 目录产物正常
- `cargo check` 0 错误
- `cargo test --lib` 全部通过（与 v2.6.11 一致，无 Rust 改动）
- `pnpm tauri build` 成功，生成 `Vada_2.6.12_x64-setup.exe`

---

## 3. Assumptions & Decisions

### 3.1 不修改业务代码

上一会话已实现所有业务代码（4 视图 + 切换器 + 工具函数 + 测试），且每个文件都有对应测试。本次**仅收尾**，不改任何业务代码——避免引入新 bug。

### 3.2 不重命名 / 不重构

- 不动 `CalendarView.tsx`（保留作为 T-1061 月视图的参考实现，但路由已不引用）
- 不动 `TasksSecondaryPanel.tsx`（与日历无关）
- 不动 `PrimaryNav.tsx`（日历入口保留）

### 3.3 跳过 pre-existing 测试失败

上一会话已确认 `ReminderPopup.test.tsx` 1 个用例因 mock 日期问题失败（与本次 T-1060 / T-1061 无关），跳过该失败用例，不在本次修复。

### 3.4 单次发版

按 CLAUDE.md 规则「今日所有修改合并到同一版本号下」，v2.6.12 包含 T-1060 + T-1061 两个原子任务。

---

## 4. Verification Steps（验收清单）

完成本计划后，必须满足：

- [ ] `src-tauri/tauri.conf.json` line 4 = `"version": "2.6.12"`
- [ ] `src-tauri/Cargo.toml` line 3 = `version = "2.6.12"`
- [ ] `docs/ChangeLog.md` 新增 `[2.6.12] - 2026-07-14` 条目，内容覆盖：
  - [ ] T-1061 新增（4 视图）
  - [ ] T-1060 变更（移除日历 Tab）
  - [ ] 教训（Lessons）4 条
  - [ ] 测试（新增 25+ 用例）
- [ ] `docs/TASKS.md` 顶部「上次更新」= 2026-07-14 v2.6.12
- [ ] `docs/TASKS.md` 详细任务区追加 T-1060 / T-1061 两个 ✅ 条目
- [ ] `docs/TASKS.md` 底部 T-编号汇总表追加 T-1060 / T-1061 两行
- [ ] `pnpm tsc -b` 0 错误
- [ ] `pnpm test:run` 全部通过（除已知的 ReminderPopup 1 个 pre-existing 失败）
- [ ] `pnpm build` 0 错误
- [ ] `cargo check` 0 错误
- [ ] `cargo test --lib` 全部通过
- [ ] `pnpm tauri build` 成功，生成 `Vada_2.6.12_x64-setup.exe`

---

## 5. Files to Modify（汇总）

| 序号 | 文件路径 | 改动类型 | 优先级 |
|------|----------|----------|--------|
| 1 | `src-tauri/tauri.conf.json` | 版本号 2.6.11 → 2.6.12 | 高 |
| 2 | `src-tauri/Cargo.toml` | 版本号 2.6.11 → 2.6.12 | 高 |
| 3 | `docs/ChangeLog.md` | 新增 [2.6.12] 条目 | 高 |
| 4 | `docs/TASKS.md` | 顶部更新 + T-1060 / T-1061 详细 + 汇总表 | 高 |

**共 4 个文件，全部为文档/版本号同步，零业务代码改动。**
