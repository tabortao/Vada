# 任务 44：日历模块优化（v2.6.12）

> 创建于 2026-07-14，依据用户最近请求：
> 1. 任务台取消日历Tab
> 2. /plan 日历页面优化：学习滴答清单日历页面，包含年/月/周/日程视图
>
> 截图参考：[docs/Reference/滴答清单/20260714_*.png](file:///d:/Code/Rust/Vada/docs/Reference/滴答清单)

---

## 一、当前状态分析

### 已完成的工作（v2.6.12 草稿）

1. **任务台取消日历 Tab**（核心需求 1）：
   - ✅ [ViewSwitcher.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/ViewSwitcher.tsx#L13) 移除 `"calendar"` 类型，剩 3 Tab（list/kanban/project）
   - ✅ [Tasks.tsx](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx) 删除 `viewMode === "calendar"` 分支
   - ✅ [ViewSwitcher.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/ViewSwitcher.test.tsx) 更新为 3 tabs 断言

2. **日历页面 4 视图重写**（核心需求 2）：
   - ✅ 工具函数 [calendarGrid.ts](file:///d:/Code/Rust/Vada/src/lib/calendarGrid.ts)（`taskDayKey` / `buildMonthGrid` / `buildYearMonths` / `buildWeekColumns` / `groupAgendaByDay` / 中文标签）
   - ✅ 4 视图组件：[Year](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarYearView.tsx) / [Month](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarMonthView.tsx) / [Week](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx) / [Agenda](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarAgendaView.tsx)
   - ✅ 视图切换器 [CalendarViewSwitcher](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarViewSwitcher.tsx)（年/月/周/日程）
   - ✅ 路由页 [Calendar.tsx](file:///d:/Code/Rust/Vada/src/routes/Calendar.tsx)（含 + 新建 / 上一期间 / 今天 / 下一期间 / 视图切换 / TaskFormDialog 集成）
   - ✅ 集成测试 [Calendar.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Calendar.test.tsx)（4 视图切换 + 上一期间/下一期间 + 编辑对话框）
   - ✅ 工具函数测试 [calendarGrid.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/calendarGrid.test.ts)
   - ✅ 5 个组件/切换器测试

### 仍待完成的工作

#### A. 删除死代码（任务台旧内嵌日历组件）

- 死文件：[src/components/features/tasks/CalendarView.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/CalendarView.tsx)（仅被自己的测试引用）
- 死测试：[src/components/features/tasks/__tests__/CalendarView.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/CalendarView.test.tsx)
- 影响：`pnpm tsc -b` 应无报错（无人引用），但作为 KISS 死代码应当清理

#### B. 视觉细节调整（用户已确认：调整样式细节）

参考 [docs/Reference/滴答清单/20260714_月视图.png](file:///d:/Code/Rust/Vada/docs/Reference/滴答清单/20260714_月视图.png) 和 [20260714_日程视图.png](file:///d:/Code/Rust/Vada/docs/Reference/滴答清单/20260714_日程视图.png)：

| 视图 | 滴答清单样式 | 当前实现 | 差异 |
|---|---|---|---|
| 月视图 | 任务块：彩色背景（按项目色淡化）+ 左侧 3px 色条 + 时间前缀（"10:00"） | `borderLeft: 3px solid color` + 文本 inline | 月视图任务**无背景色**——需加 `${color}33` 背景 + 圆角 |
| 月视图 | 任务块最多 ~3 行，每行一个色块 | 已实现 MAX=3 + +N | ✓ 一致 |
| 周视图 | 任务块：彩色背景 + 左侧色条 + 时间段（"8:00 - 9:00"） | 已实现彩色背景 + 时间 | **缺"开始-结束"时间段格式**（需要 due_date 范围；目前用 DEFAULT_DURATION_HOURS=1） |
| 日程视图 | 左侧大日期 + 星期 + 相对标签；右侧时间轴（圆点+时间+彩色背景块） | 已实现彩色背景 + 时间 | 颜色**饱和度**可微调（滴答清单更柔和），KISS 保持 |
| 年视图 | 12 个月小月历 | 已实现 | ✓ 一致 |

#### C. 验证 + 文档同步

- 验证：`pnpm tsc -b` + `pnpm test:run` + `pnpm build` + `pnpm tauri build`
- 文档：[docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) v2.6.12 段落 + 同步 `tauri.conf.json` / `Cargo.toml` 版本号
- 任务记录：[docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) 新增 T-1060 / T-1061 详细记录

---

## 二、目标详细计划

### Step 1：删除任务台旧内嵌日历组件（KISS 死代码清理）

**预计工时**：5 min

**改动文件**：
- 删除 [src/components/features/tasks/CalendarView.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/CalendarView.tsx)（~238 行）
- 删除 [src/components/features/tasks/__tests__/CalendarView.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/CalendarView.test.tsx)（~172 行）

**验证**：`pnpm tsc -b` 通过 + `pnpm test:run` 通过（无 CalendarView 相关测试）

### Step 2：调整月视图任务块视觉（更贴近滴答清单）

**预计工时**：10 min

**改动文件**：[src/components/features/calendar/CalendarMonthView.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarMonthView.tsx#L129-L148)

**改动**：
- 任务块从 `borderLeft + paddingLeft` 改为 **彩色背景（`${color}1A` / 20% 透明度）+ 左侧 2px 色条**
- `borderLeft: 2px solid color` 紧贴 backgroundColor
- 已完成 / 已取消 状态保持 line-through + 灰字

**测试改动**：[CalendarMonthView.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/__tests__/CalendarMonthView.test.tsx) 新增 1 个用例：任务块含项目色 backgroundColor。

### Step 3：调整周视图任务块样式（彩色背景 + 时间段格式）

**预计工时**：10 min

**改动文件**：[src/components/features/calendar/CalendarWeekView.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx#L141-L160)

**改动**：
- 任务块保持已有彩色背景（`${color}33`） + 左侧 3px 色条
- 时间显示从 `"8:00"` 升级为 `"8:00 - 9:00"`（基于 DEFAULT_DURATION_HOURS=1 计算结束时间）
- 任务块显示 "时间 · 标题"（已实现）调整：标题在上、时间在下（更接近滴答清单）

**测试改动**：[CalendarWeekView.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/__tests__/CalendarWeekView.test.tsx) 新增 1 个用例：任务块含 "8:00 - 9:00" 时间段格式。

### Step 4：微调日程视图颜色（柔和度）

**预计工时**：5 min

**改动文件**：[src/components/features/calendar/CalendarAgendaView.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarAgendaView.tsx#L80-L86)

**改动**：
- 任务块背景透明度从 `${color}1A`（10%）调整为 `${color}14`（8%）——更柔和（参考滴答清单）

**测试**：保持现有断言（不验证具体颜色值），避免测试与样式强耦合。

### Step 5：验证（CLAUDE.md 第 2 / 5 原则）

**预计工时**：10 min

```bash
pnpm tsc -b                          # TypeScript 严格检查
pnpm test:run                        # 前端 575+ 测试
cd src-tauri && cargo check          # Rust 检查
cd src-tauri && cargo test --lib     # Rust 157+ 测试
pnpm build                           # Vite 生产构建
pnpm tauri build                     # Tauri 完整打包
```

**预期结果**：
- 全部测试通过（无回归）
- 生成 `Vada_2.6.12_x64-setup.exe`

### Step 6：文档同步

**预计工时**：10 min

1. [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 新增 `## [2.6.12] - 2026-07-14` 段落：
   - `### 变更（Changed）`：任务台移除日历 Tab + 日历路由页面重写（4 视图）
   - `### 新增（Added）`：年视图 / 周视图 / 日程视图 + CalendarViewSwitcher
   - `### 修复（Fixed）`：删除死代码 CalendarView.tsx（避免误用）
2. [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `version`: `2.6.11` → `2.6.12`
3. [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) `package.version`: `2.6.11` → `2.6.12`
4. [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) 新增 T-1060（任务台移除日历 Tab）+ T-1061（日历 4 视图重写）详细记录

---

## 三、文件修改清单

| 文件 | 操作 | 行数变化 |
|---|---|---|
| [src/components/features/tasks/CalendarView.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/CalendarView.tsx) | **删除** | -238 |
| [src/components/features/tasks/__tests__/CalendarView.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/CalendarView.test.tsx) | **删除** | -172 |
| [src/components/features/calendar/CalendarMonthView.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarMonthView.tsx) | 修改 | +5 -3 |
| [src/components/features/calendar/CalendarWeekView.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarWeekView.tsx) | 修改 | +8 -5 |
| [src/components/features/calendar/CalendarAgendaView.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/CalendarAgendaView.tsx) | 修改 | +1 -1 |
| [src/components/features/calendar/__tests__/CalendarMonthView.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/__tests__/CalendarMonthView.test.tsx) | 修改 | +10 -0 |
| [src/components/features/calendar/__tests__/CalendarWeekView.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/calendar/__tests__/CalendarWeekView.test.tsx) | 修改 | +8 -0 |
| [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) | 修改 | +50 -0 |
| [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) | 修改 | +40 -0 |
| [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) | 修改 | +1 -1 |
| [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) | 修改 | +1 -1 |

**总计**：净减少 ~290 行（删除死代码 410 行，新增/修改 ~100 行）

---

## 四、关键决策与假设

### 决策

- **D-110**：保留 month 视图项目色"左边框"基础上**叠加淡色背景**（滴答清单样式）。背景透明度取 10% 达到「可读但不抢眼」
- **D-111**：周视图"开始-结束"时间格式 = `HH:mm - HH:mm`（基于 taskTimeKey + DEFAULT_DURATION_HOURS=1）
- **D-112**：删除 `tasks/CalendarView.tsx`（死代码，无引用）；删除对应测试
- **D-113**：v2.6.12 PATCH 升级（向下兼容，无 breaking change）

### 假设

- 用户**不**要求农历显示（截图有，但任务数据结构无农历字段；KISS 不加新字段）
- 用户**不**要求日视图 / 多日视图 / 多周视图（截图左下显示有，但用户原始请求只列了年/月/周/日程）
- 现有视图切换器位置「内容区上方居中」与滴答清单一致（已实现）
- 项目色兜底用 `getProjectDisplayColor()`（已存在，无需新逻辑）

---

## 五、风险与缓解

| 风险 | 等级 | 缓解 |
|---|---|---|
| 删除死代码可能漏删引用 | 低 | 验证 `pnpm tsc -b` 无错 + 实际跑 `rg CalendarView` 仅剩 calendarGrid.ts 中的同名工具函数 |
| 视觉调整破坏现有测试 | 低 | 调整 backgroundColor 不影响 testid 断言；新增测试用"任务块有 inline style"而非"具体颜色值" |
| `pnpm tauri build` 因 esbuild postinstall 失败 | 中 | 已记录踩坑（`pnpm approve-builds esbuild`），先执行此命令 |
| HMR 让 Radix 状态卡住 | 低 | 用户最终在 dev 模式点击 4 视图切换 + 任务点击都正常（参考 v1.2.1 教训） |

---

## 六、验证清单（验收）

- [ ] **死代码清理**：`rg "CalendarView" src` 仅命中 `calendarGrid.ts` + `routes/Calendar.tsx` 注释 + `lib/calendarGrid.test.ts`
- [ ] **TypeScript**：`pnpm tsc -b` 0 错误
- [ ] **前端测试**：`pnpm test:run` 全过（含 575+ 用例）
- [ ] **Rust 检查**：`cargo check` 0 错误
- [ ] **Rust 测试**：`cargo test --lib` 全过（含 157+ 用例）
- [ ] **前端构建**：`pnpm build` 成功
- [ ] **Tauri 构建**：`pnpm tauri build` 成功生成 `Vada_2.6.12_x64-setup.exe`
- [ ] **文档同步**：
  - [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 新增 v2.6.12 段落
  - [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `version: 2.6.12`
  - [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) `version: 2.6.12`
  - [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) T-1060 / T-1061 详细记录
- [ ] **功能验证**（dev 模式）：
  - [ ] 任务台无日历 Tab
  - [ ] 侧边栏点击日历 → 跳转到 /calendar
  - [ ] 4 视图切换器（年/月/周/日程）可切换
  - [ ] 任务点击触发 TaskFormDialog
  - [ ] + 新建任务按钮工作
  - [ ] 上一期间 / 今天 / 下一期间工作

---

## 七、不在范围内（明确不做）

- **不**加日视图 / 多日视图 / 多周视图（用户原始请求未要求）
- **不**加农历显示（任务数据无字段）
- **不**改 [AppShell.tsx](file:///d:/Code/Rust/Vada/src/components/layout/AppShell.tsx) / [PrimaryNav.tsx](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx)（日历入口已在侧边栏第 4 项）
- **不**改后端 Rust 代码（v2.6.12 是纯前端优化）
- **不**改 [tasks/CalendarView.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/CalendarView.tsx)——**直接删除**
- **不**重命名文件 / 移动文件结构

---

> **执行顺序**：Step 1（删死代码）→ Step 2（月视图）→ Step 3（周视图）→ Step 4（日程视图）→ Step 5（验证）→ Step 6（文档）
> 每完成一个 Step，立即跑 `pnpm tsc -b` + 该文件相关测试，确认 GREEN 后再进入下一步
