# 工作台补水站可视化与工程加固实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让「云朵猫补水站」的饮水记录可靠持久化并在工作台以图形化方式展示，同时移除无用的能量概览、美化工作台，并修复检查中发现的高优先级性能 / 稳定性问题。

**Architecture:** 复用现有 `water_logs` 表与 3 个水提醒统计命令，不新增数据表；新增一个纯前端 `WaterStationCard` 组件（CSS 柱状图，不引入图表库）接入工作台；后端补齐连接级 SQLite PRAGMA、饮水写入事件与错误日志；工作台删除 `EnergyPanel` 与两个从未被前端使用的聚合查询，降低每 5 秒轮询的数据库开销。

**Tech Stack:** Tauri 2.x + React 18 + TypeScript + Vite + Tailwind v3 + TanStack Query + SeaORM 1.1 / rusqlite + Vitest。

---

## 0. 项目检查结论（先看这里）

### 0.1 关键结论

1. **补水站数据其实已经持久化**：`water_logs` 表、Entity、DTO、迁移 `0025_water_logs` 都已存在，`water_log_add` / `water_summary_today` / `water_summary_recent` 三个 IPC 命令已注册。用户感知“没有持久化”的直接原因更可能是：弹窗写入失败被静默吞掉，且工作台完全没有展示这些数据。
2. **能量概览在后端仍有依赖**：`energy_service` 被 `report_service` 和 `review_service` 的周期聚合使用。本计划只移除工作台前端展示与前端能量组件，**不删除后端能量表 / 服务 / 命令**，避免破坏周报、月报、复盘的能量均值字段。
3. **工作台当前每 5 秒执行 7 条 SQL**，其中 `week_done` 与 `recent_activities` 在 `Dashboard.tsx` 中从未被读取，属于纯浪费。

### 0.2 问题与优化清单

| 优先级 | 问题 | 证据 | 本计划处理 |
|---|---|---|---|
| P0 | 饮水记录写入失败时弹窗仍关闭，用户以为已记录 | `src/routes/WaterReminderPopup.tsx:112-122` 的 `catch` 为空且 `finally` 关闭 | ✅ Task 2 |
| P0 | 弹窗自动关闭计时器不判断“正在保存”，保存较慢时可能在写入完成前关窗 | `src/routes/WaterReminderPopup.tsx:98-109` | ✅ Task 2 |
| P0 | 补水站数据未在工作台展示，只有设置页一行文字 | `src/components/features/settings/WaterReminderSection.tsx:328-349` | ✅ Task 3 / 4 |
| P0 | r2d2 只在首个连接设置 PRAGMA；SeaORM 连接未设置 `busy_timeout` / `foreign_keys` | `src-tauri/src/db/mod.rs:37-48`、`54-58` | ✅ Task 1 |
| P1 | 工作台每 5 秒轮询 7 条 SQL，其中 2 条结果未被使用 | `src/hooks/useDashboard.ts:10`、`src-tauri/src/services/dashboard_service.rs:68-96` | ✅ Task 6 |
| P1 | 能量概览占据工作台底部，用户明确要求去掉 | `src/routes/Dashboard.tsx:333-339` | ✅ Task 4 / 5 |
| P1 | 工作台视觉层级平，StatCard 与卡片缺少图标容器、悬浮反馈与统一间距 | `src/routes/Dashboard.tsx:353-398` | ✅ Task 4 |
| P2 | `logs_since` 用字符串比较带时区偏移的 ISO 时间，跨时区 / 夏令时会漏查 | `src-tauri/src/services/water_reminder_service.rs:259-269` | ⚠️ 记录，本次不改（中国固定时区，风险低） |
| P2 | “今日待办”统计的是全部 active 任务，不是今天到期的任务 | `src-tauri/src/services/dashboard_service.rs:44-53` | ⚠️ 记录，本次不改口径（会改变用户语义） |
| P2 | 饮水记录没有删除 / 撤销入口 | 现有命令无删除 | ⚠️ 本次不做 |
| P2 | `water_logs` 无保留期清理 | 迁移 `0025` | ⚠️ 数据量极小，本次不做 |
| P2 | 工作台窄屏下固定高度卡片可能溢出 | `src/routes/Dashboard.tsx:107-340` | ✅ Task 4 加入响应式约束 |

### 0.3 本次不做的事

- 不新增数据表、不改 `water_logs` 结构。
- 不删除后端 `energy_records` 表、`energy_service`、`energy_*` 命令（报告 / 复盘仍依赖）。
- 不新增图表依赖（如 recharts），沿用项目现有纯 CSS 柱状图风格。
- 不自动 git commit（遵循用户习惯）。

---

## 1. 文件结构规划

**新增**

- `src/components/features/water-reminder/WaterStationCard.tsx`：工作台补水站卡片（今日进度 + 近 7 天柱状图 + 快捷记录）。
- `src/components/features/water-reminder/__tests__/WaterStationCard.test.tsx`：组件单测。

**修改**

- `src-tauri/src/db/mod.rs`：r2d2 / SeaORM 连接级 PRAGMA 加固。
- `src-tauri/src/commands/water_reminder.rs`：`water_log_add` 增加错误日志与 `water:logged` 事件。
- `src/routes/WaterReminderPopup.tsx`：保存失败可见、保存中不自动关闭。
- `src/routes/Dashboard.tsx`：移除 EnergyPanel，接入 WaterStationCard，美化布局。
- `src/routes/__tests__/Dashboard.test.tsx`：更新 mock 与断言。
- `src-tauri/src/services/dashboard_service.rs`：删除未使用查询。
- `src-tauri/src/db/models/common.rs`：删除未使用字段。
- `src/types/dashboard.ts`：同步删除未使用字段。
- `src/hooks/useDashboard.ts`：轮询频率 5s → 30s。
- `docs/ChangeLog.md`：记录本次变更。

**删除**

- `src/components/features/energy/EnergyPanel.tsx`
- `src/components/features/energy/EnergyChart.tsx`
- `src/components/features/energy/EnergySlider.tsx`
- `src/components/features/energy/__tests__/EnergyPanel.test.tsx`
- `src/components/features/energy/__tests__/EnergyChart.test.tsx`
- `src/components/features/energy/__tests__/EnergySlider.test.tsx`
- `src/hooks/useEnergy.ts`
- `src/types/energy.ts`

---

## Task 1: 数据库连接 PRAGMA 加固

**Files:**
- Modify: `src-tauri/src/db/mod.rs:25-58`
- Test: `src-tauri/src/db/mod.rs`（文件末尾新增 `#[cfg(test)] mod tests`）

**背景：** SQLite 的 `foreign_keys`、`busy_timeout`、`synchronous` 都是**连接级** PRAGMA。当前 r2d2 只在首个连接设置一次，SeaORM 完全没设置。应用多窗口、后台 60 秒轮询、CLI 并发访问时，后续连接可能外键不生效、写冲突立即返回 `SQLITE_BUSY`。

- [ ] **Step 1: 改写 r2d2 连接管理器，使用 `with_init` 让每条连接都设置 PRAGMA**

把 `init_pool` 中的连接管理器与 PRAGMA 块改为：

```rust
pub fn init_pool(path: &Path) -> anyhow::Result<Arc<DbPool>> {
    let manager = SqliteConnectionManager::file(path)
        .with_flags(
            OpenFlags::SQLITE_OPEN_READ_WRITE
                | OpenFlags::SQLITE_OPEN_CREATE
                | OpenFlags::SQLITE_OPEN_URI,
        )
        // v2.33.x：SQLite PRAGMA 是连接级配置，必须对每条连接执行，
        // 否则 r2d2 后续连接会退回 foreign_keys=OFF、busy_timeout=0。
        .with_init(|conn| {
            conn.execute_batch(
                "PRAGMA foreign_keys = ON;
                 PRAGMA journal_mode = WAL;
                 PRAGMA synchronous = NORMAL;
                 PRAGMA busy_timeout = 5000;",
            )
        });

    let pool = Pool::builder()
        .max_size(8)
        .build(manager)
        .map_err(|e| anyhow::anyhow!("创建连接池失败: {e}"))?;

    Ok(Arc::new(pool))
}
```

- [ ] **Step 2: 改写 SeaORM 初始化，用 `ConnectOptions` 注入 sqlite 选项**

```rust
use std::time::Duration;

use sea_orm::sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqliteSynchronous};
use sea_orm::{ConnectOptions, Database, DatabaseConnection};

/// 初始化 SeaORM 连接（异步）
///
/// v2.33.x：通过 `map_sqlx_sqlite_opts` 让连接池中的每条连接都启用
/// busy_timeout / WAL / synchronous / foreign_keys，避免并发写直接 SQLITE_BUSY。
pub async fn init_sea(path: &Path) -> anyhow::Result<DatabaseConnection> {
    let url = format!("sqlite://{}?mode=rwc", path.display());
    let mut options = ConnectOptions::new(url);
    options
        .max_connections(8)
        .map_sqlx_sqlite_opts(|opts: SqliteConnectOptions| {
            opts.busy_timeout(Duration::from_secs(5))
                .journal_mode(SqliteJournalMode::Wal)
                .synchronous(SqliteSynchronous::Normal)
                .foreign_keys(true)
        });

    let db = Database::connect(options).await?;
    Ok(db)
}
```

- [ ] **Step 3: 增加回归测试，验证 SeaORM 连接确实启用了外键与忙等待**

在 `src-tauri/src/db/mod.rs` 末尾新增：

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectionTrait, DbBackend, Statement};

    #[tokio::test]
    async fn sea_connections_enable_foreign_keys_and_busy_timeout() {
        let dir = tempfile::tempdir().expect("tempdir");
        let path = dir.path().join("pragma_test.db");
        let db = init_sea(&path).await.expect("init_sea");

        let fk = db
            .query_one(Statement::from_string(
                DbBackend::Sqlite,
                "PRAGMA foreign_keys;".to_string(),
            ))
            .await
            .expect("query foreign_keys")
            .expect("row");
        assert_eq!(fk.try_get_by::<i64, _>(0).unwrap_or(-1), 1);

        let busy = db
            .query_one(Statement::from_string(
                DbBackend::Sqlite,
                "PRAGMA busy_timeout;".to_string(),
            ))
            .await
            .expect("query busy_timeout")
            .expect("row");
        assert_eq!(busy.try_get_by::<i64, _>(0).unwrap_or(-1), 5000);
    }
}
```

- [ ] **Step 4: 运行测试**

Run: `cargo test --manifest-path src-tauri/Cargo.toml db::tests::sea_connections_enable_foreign_keys_and_busy_timeout`
Expected: PASS

- [ ] **Step 5: 全量编译检查**

Run: `cargo check --manifest-path src-tauri/Cargo.toml`
Expected: 0 errors（允许已有 warning）

---

## Task 2: 饮水记录写入可靠性与跨窗口刷新

**Files:**
- Modify: `src-tauri/src/commands/water_reminder.rs:120-135`
- Modify: `src/routes/WaterReminderPopup.tsx:98-122`
- Modify: `src/App.tsx`（新增 `water:logged` 监听）

**目标：** 写入失败必须可见、保存中不被自动关闭；写入成功后主窗口工作台立即刷新。

- [ ] **Step 1: 后端 `water_log_add` 增加错误日志与事件**

把命令改为：

```rust
/// 记录一次饮水并返回今日汇总
#[tauri::command]
pub async fn water_log_add(
    app: AppHandle,
    state: State<'_, AppState>,
    amount_ml: i32,
) -> Result<WaterTodaySummary, String> {
    if !(1..=2000).contains(&amount_ml) {
        return Err(format!("饮水量需在 1–2000ml 之间，收到 {amount_ml}"));
    }
    svc::add_log(state.sea.as_ref(), amount_ml)
        .await
        .map_err(|e| {
            tracing::error!(amount_ml, "写入饮水记录失败: {e}");
            e.to_string()
        })?;
    let summary = svc::summary_today(state.sea.as_ref())
        .await
        .map_err(|e| {
            tracing::error!("读取今日饮水汇总失败: {e}");
            e.to_string()
        })?;
    // 通知主窗口失效 water-today / water-recent 查询
    let _ = app.emit("water:logged", ());
    Ok(summary)
}
```

- [ ] **Step 2: 弹窗保存失败可见 + 保存中暂停自动关闭**

在 `WaterReminderPopup` 中新增 `error` 状态：

```tsx
const [busy, setBusy] = useState(false);
const [error, setError] = useState<string | null>(null);
```

自动关闭 effect 增加 `busy` 守卫：

```tsx
useEffect(() => {
  if (!payload || busy) return;
  const timer = setTimeout(() => {
    void dismiss();
  }, autoCloseSeconds * 1000);
  return () => clearTimeout(timer);
}, [payload, autoCloseSeconds, dismiss, busy]);
```

`handleDrink` 改为：

```tsx
const handleDrink = async () => {
  if (!payload || busy) return;
  setBusy(true);
  setError(null);
  try {
    await call("water_log_add", { amountMl: payload.amount_ml });
    await dismiss();
  } catch {
    // 写入失败：保持卡片可见，让用户重试，而不是静默关闭
    setError("记录失败，请重试");
  } finally {
    setBusy(false);
  }
};
```

文案区域改为错误优先展示：

```tsx
<p
  data-testid="water-reminder-message"
  className={cn(
    "mt-1 line-clamp-2 text-[12px] leading-snug",
    error ? "text-destructive" : "text-muted-foreground",
  )}
  data-tauri-drag-region
>
  {error ?? copy.message}
</p>
```

> 注意：`WaterReminderPopup.tsx` 当前没有导入 `cn`，需要在文件顶部补 `import { cn } from "@/lib/cn";`。

- [ ] **Step 3: 主窗口监听 `water:logged` 并失效查询**

在 `src/App.tsx` 现有的 `task:updated` 监听之后新增：

```tsx
// 喝水记录写入后刷新工作台补水站
useEffect(() => {
  const unlisten = listen<void>("water:logged", () => {
    qc.invalidateQueries({ queryKey: ["water-today"] });
    qc.invalidateQueries({ queryKey: ["water-recent"] });
  });
  return () => {
    void unlisten.then((u) => u());
  };
}, [qc]);
```

- [ ] **Step 4: 编译检查**

Run: `cargo check --manifest-path src-tauri/Cargo.toml`
Expected: 0 errors

Run: `pnpm build`
Expected: TypeScript 0 errors

---

## Task 3: 新增 `WaterStationCard` 组件（TDD）

**Files:**
- Create: `src/components/features/water-reminder/WaterStationCard.tsx`
- Test: `src/components/features/water-reminder/__tests__/WaterStationCard.test.tsx`

- [ ] **Step 1: 先写失败测试**

```tsx
/**
 * WaterStationCard 测试
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const mutate = vi.fn();

vi.mock("@/hooks/useWaterReminder", () => ({
  useWaterToday: () => ({
    data: { date: "2026-12-02", total_ml: 1250, cups: 5, logs: [] },
  }),
  useWaterRecent: () => ({
    data: [
      { date: "2026-12-02", total_ml: 1250 },
      { date: "2026-12-01", total_ml: 500 },
    ],
  }),
  useAddWaterLog: () => ({ mutate, isPending: false }),
}));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: { water_cup_ml: 250 } }),
}));

import { WaterStationCard } from "../WaterStationCard";

beforeEach(() => {
  mutate.mockReset();
});

describe("WaterStationCard", () => {
  it("展示今日累计、杯数与 7 天图表", () => {
    render(<WaterStationCard />);
    expect(screen.getByTestId("water-station-card")).toBeInTheDocument();
    expect(screen.getByTestId("water-today-total")).toHaveTextContent("1250");
    expect(screen.getByTestId("water-today-cups")).toHaveTextContent("5 杯");
    expect(screen.getByTestId("water-7day-chart")).toBeInTheDocument();
  });

  it("点击「喝一杯」按设置的单次水量记录", () => {
    render(<WaterStationCard />);
    fireEvent.click(screen.getByTestId("water-quick-add"));
    expect(mutate).toHaveBeenCalledWith(250);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm vitest run src/components/features/water-reminder/__tests__/WaterStationCard.test.tsx`
Expected: FAIL（找不到 `../WaterStationCard`）

- [ ] **Step 3: 实现组件**

```tsx
/**
 * 工作台「云朵猫补水站」卡片
 *
 * - 今日累计 / 每日目标进度
 * - 最近 7 天柱状图（纯 CSS，无图表库）
 * - 「喝一杯」快捷记录（调用 water_log_add）
 */
import { Droplets, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  useAddWaterLog,
  useWaterRecent,
  useWaterToday,
} from "@/hooks/useWaterReminder";
import { useSettings } from "@/hooks/useSettings";
import { cn } from "@/lib/cn";

/** 每日建议饮水量（ml）；仅用于进度展示，不写库 */
const DAILY_GOAL_ML = 2000;

interface Props {
  className?: string;
}

/** `YYYY-MM-DD` → `MM-DD` */
function shortDate(date: string): string {
  return date.length >= 10 ? date.slice(5) : date;
}

export function WaterStationCard({ className }: Props) {
  const { data: today } = useWaterToday();
  const { data: recent = [] } = useWaterRecent(7);
  const { data: settings } = useSettings();
  const addLog = useAddWaterLog();

  const cupMl = settings?.water_cup_ml ?? 250;
  const totalMl = today?.total_ml ?? 0;
  const cups = today?.cups ?? 0;
  const percent = Math.min(100, Math.round((totalMl / DAILY_GOAL_ML) * 100));

  // 后端按日期倒序（今天在最前）；图表从左到右按时间正序
  const series = [...recent].reverse();
  const maxValue = Math.max(...series.map((d) => d.total_ml), 1);

  return (
    <Card
      className={cn(
        "overflow-hidden bg-gradient-to-br from-primary/5 via-card to-accent/5",
        className,
      )}
      data-testid="water-station-card"
    >
      <CardHeader className="flex-row items-center justify-between space-y-0 px-4 pb-2 pt-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Droplets className="h-3.5 w-3.5" />
          </span>
          云朵猫补水站
        </CardTitle>
        <Button
          size="sm"
          className="h-7 px-2.5 text-[11px]"
          onClick={() => addLog.mutate(cupMl)}
          disabled={addLog.isPending}
          data-testid="water-quick-add"
        >
          <Plus className="mr-0.5 h-3 w-3" />
          喝一杯 {cupMl}ml
        </Button>
      </CardHeader>

      <CardContent className="grid grid-cols-1 gap-4 px-4 pb-3 md:grid-cols-[200px_1fr]">
        {/* 今日进度 */}
        <div className="flex flex-col justify-center rounded-lg border border-border/60 bg-card/60 p-3">
          <div className="flex items-baseline gap-1">
            <span
              className="text-2xl font-semibold tabular-nums"
              data-testid="water-today-total"
            >
              {totalMl}
            </span>
            <span className="text-[11px] text-muted-foreground">
              ml / {DAILY_GOAL_ML}ml
            </span>
          </div>
          <Progress value={percent} className="mt-2 h-1.5" />
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
            <span data-testid="water-today-cups">今日 {cups} 杯</span>
            <span>{percent}%</span>
          </div>
        </div>

        {/* 近 7 天柱状图 */}
        <div className="flex min-h-[96px] flex-col">
          <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>近 7 天</span>
            <span>单位 ml</span>
          </div>
          {series.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-[11px] text-muted-foreground">
              暂无饮水记录
            </div>
          ) : (
            <div
              className="flex flex-1 items-end gap-1.5"
              data-testid="water-7day-chart"
            >
              {series.map((d) => {
                const height = Math.max(
                  3,
                  Math.round((d.total_ml / maxValue) * 100),
                );
                const isToday = d.date === today?.date;
                return (
                  <div
                    key={d.date}
                    className="flex min-w-0 flex-1 flex-col items-center"
                  >
                    <div className="flex h-20 w-full items-end">
                      <div
                        className={cn(
                          "w-full rounded-t transition-all",
                          isToday ? "bg-primary" : "bg-primary/35",
                        )}
                        style={{ height: `${height}%` }}
                        title={`${d.date}: ${d.total_ml}ml`}
                      />
                    </div>
                    <span
                      className={cn(
                        "mt-1 text-[9px] tabular-nums",
                        isToday ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {shortDate(d.date)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm vitest run src/components/features/water-reminder/__tests__/WaterStationCard.test.tsx`
Expected: PASS（2 个用例）

---

## Task 4: 工作台接入补水站、移除能量概览并美化

**Files:**
- Modify: `src/routes/Dashboard.tsx`
- Modify: `src/routes/__tests__/Dashboard.test.tsx`

- [ ] **Step 1: 更新 Dashboard 测试（先去 EnergyPanel，再加 WaterStationCard）**

删除 `Dashboard.test.tsx` 中的 EnergyPanel mock：

```tsx
// 删除这一段
vi.mock("@/components/features/energy/EnergyPanel", () => ({
  EnergyPanel: ({ compact }: { compact?: boolean }) => (
    <div data-testid={compact ? "energy-panel-compact" : "energy-panel"}>
      {compact ? "EnergyPanel(compact)" : "EnergyPanel"}
    </div>
  ),
}));
```

替换为：

```tsx
vi.mock("@/components/features/water-reminder/WaterStationCard", () => ({
  WaterStationCard: () => (
    <div data-testid="water-station-card">WaterStationCard</div>
  ),
}));
```

把断言：

```tsx
expect(screen.getByTestId("energy-panel-compact")).toBeInTheDocument();
```

改为：

```tsx
expect(screen.getByTestId("water-station-card")).toBeInTheDocument();
```

同时把第一个用例标题改为：

```tsx
it("默认渲染 TopBar + 4 个 StatCard + 中部两栏 + 补水站卡片", () => {
```

- [ ] **Step 2: 修改 Dashboard.tsx 的导入**

删除：

```tsx
import { EnergyPanel } from "@/components/features/energy/EnergyPanel";
```

新增：

```tsx
import { WaterStationCard } from "@/components/features/water-reminder/WaterStationCard";
```

- [ ] **Step 3: 替换底部区域**

把：

```tsx
{/* 3. 能力概览（紧凑模式：横向布局） */}
<div
  className="shrink-0"
  data-testid="dashboard-energy"
>
  <EnergyPanel compact />
  </div>
```

改为：

```tsx
{/* 3. 云朵猫补水站（今日进度 + 近 7 天柱状图 + 快捷记录） */}
<div className="shrink-0" data-testid="dashboard-water">
  <WaterStationCard />
</div>
```

- [ ] **Step 4: 页面背景与 StatCard 美化**

给工作台内容根节点加渐变背景：

```tsx
<div
  className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-3 overflow-y-auto bg-gradient-to-b from-background via-background to-secondary/20 p-4 lg:overflow-hidden"
  data-testid="dashboard-root"
>
```

说明：`overflow-y-auto` 仅用于窄屏（补水站卡片会从两列堆叠为单列，高度增加），`lg:overflow-hidden` 保持桌面端单屏不滚动。

把 `StatCardLink` 改为更立体的结构：

```tsx
function StatCardLink({
  to,
  icon,
  label,
  value,
  sub,
  accent,
  testId,
  highlight = false,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  value: number | string;
  sub?: string;
  accent?: string;
  testId?: string;
  highlight?: boolean;
}) {
  return (
    <Link
      to={to}
      data-testid={testId}
      className={`group relative block overflow-hidden rounded-xl border border-border/70 bg-card p-3.5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md ${
        highlight ? "border-primary/30 bg-primary/5" : ""
      }`}
    >
      <div className="mb-1.5 flex items-start justify-between">
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-lg bg-secondary/60 ${accent ?? ""}`}
        >
          {icon}
        </span>
        <ChevronRight className="mt-1 h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div
        className={`mt-0.5 text-2xl font-semibold leading-tight tabular-nums ${accent ?? ""}`}
      >
        {value}
      </div>
      {sub && (
        <div className="mt-0.5 truncate text-[10px] text-muted-foreground">
          {sub}
        </div>
      )}
    </Link>
  );
}
```

- [ ] **Step 5: 美化项目总览 / 今日待办卡片头部**

给两个 `CardHeader` 的标题加图标（在 `Dashboard.tsx` 顶部 `lucide-react` 导入中补 `FolderKanban`、`ListTodo`）：

```tsx
<CardTitle className="flex items-center gap-2 text-sm font-semibold">
  <FolderKanban className="h-4 w-4 text-primary" />
  项目总览
</CardTitle>
```

```tsx
<CardTitle className="flex items-center gap-2 text-sm font-semibold">
  <ListTodo className="h-4 w-4 text-emerald-600" />
  今日待办
</CardTitle>
```

- [ ] **Step 6: 运行 Dashboard 测试**

Run: `pnpm vitest run src/routes/__tests__/Dashboard.test.tsx`
Expected: PASS

---

## Task 5: 清理能量相关前端代码

**Files:**
- Delete: `src/components/features/energy/EnergyPanel.tsx`
- Delete: `src/components/features/energy/EnergyChart.tsx`
- Delete: `src/components/features/energy/EnergySlider.tsx`
- Delete: `src/components/features/energy/__tests__/EnergyPanel.test.tsx`
- Delete: `src/components/features/energy/__tests__/EnergyChart.test.tsx`
- Delete: `src/components/features/energy/__tests__/EnergySlider.test.tsx`
- Delete: `src/hooks/useEnergy.ts`
- Delete: `src/types/energy.ts`

**说明：** 后端 `energy_*` 命令与 `energy_service` 保留，因为 `report_service` / `review_service` 仍聚合 `energy_records`。本次只删除前端无入口的死代码。

- [ ] **Step 1: 确认没有其他引用**

Run: `rg "features/energy|useEnergy|types/energy|ENERGY_COLORS|ENERGY_LABELS" src`
Expected: 只匹配到待删除文件本身，无其他业务引用

- [ ] **Step 2: 删除文件**

删除上述 8 个文件（整个 `src/components/features/energy` 目录 + 2 个文件）。

- [ ] **Step 3: 类型检查**

Run: `pnpm build`
Expected: TypeScript 0 errors

---

## Task 6: 工作台查询与轮询优化

**Files:**
- Modify: `src/hooks/useDashboard.ts:10`
- Modify: `src-tauri/src/services/dashboard_service.rs:31-97,149-177`
- Modify: `src-tauri/src/db/models/common.rs:5-22,55-63`
- Modify: `src/types/dashboard.ts`
- Modify: `src/routes/__tests__/Dashboard.test.tsx:25-76`

**目标：** 删除前端从未使用的 `week_done` 与 `recent_activities`，把每 5 秒轮询降到 30 秒，减少 2 条 SQL 与一次列表序列化。

- [ ] **Step 1: 前端轮询频率改为 30 秒**

```ts
export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: () => call<DashboardStats>("dashboard_stats"),
    // v2.33.x：工作台依赖 dashboard / task / project 事件主动失效，
    // 空闲轮询从 5s 放宽到 30s，避免每 5 秒重复执行多条聚合 SQL。
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
  });
}
```

- [ ] **Step 2: 后端删除 `week_done` 查询与 `recent_activities`**

在 `dashboard_service.rs` 的 `stats()` 中删除这两段（保留前后编号注释可重排为 1/2/3/4）：

```rust
// 4) 本周完成
let week_done = scalar_count(
    &self.db,
    "SELECT COUNT(*) FROM tasks t \
     JOIN task_statuses ts ON ts.value = t.status \
     WHERE ts.kind = 'completed' AND t.completed_at >= date('now','localtime','-7 days') \
     AND t.deleted_at IS NULL",
)
.await?;
```

```rust
// 7) 最近动态
let recent_activities = self.recent_activities().await?;
```

并从 `DashboardStats { ... }` 构造中删除 `week_done,` 与 `recent_activities,` 两行。

删除整个 `recent_activities` 方法（当前 `src-tauri/src/services/dashboard_service.rs:149-177`）：

```rust
async fn recent_activities(&self) -> CmdResult<Vec<ActivityItem>> {
    let sql = "SELECT t.id, t.title, t.project_id, p.name, t.status, t.updated_at, ts.kind \
               FROM tasks t \
               LEFT JOIN projects p ON p.id = t.project_id \
               JOIN task_statuses ts ON ts.value = t.status \
               WHERE t.deleted_at IS NULL \
               ORDER BY t.updated_at DESC \
               LIMIT 10";
    let stmt = Statement::from_string(DbBackend::Sqlite, sql);
    let rows = self.db.query_all(stmt).await?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        let kind_str: String = r.try_get_by("kind").unwrap_or_default();
        let kind = match kind_str.as_str() {
            "completed" => "task_completed",
            "active" => "task_updated",
            _ => "task_created",
        };
        out.push(ActivityItem {
            id: r.try_get_by::<String, _>("id").unwrap_or_default(),
            title: r.try_get_by::<String, _>("title").unwrap_or_default(),
            project_id: r.try_get_by::<Option<String>, _>("project_id").ok().flatten(),
            project_name: r.try_get_by::<Option<String>, _>("name").ok().flatten(),
            kind: kind.to_string(),
            at: r.try_get_by::<String, _>("updated_at").unwrap_or_default(),
        });
    }
    Ok(out)
}
```

同时把顶部导入从：

```rust
use crate::db::models::common::{
    ActivityItem, DashboardStats, ProjectProgressInfo, ProjectSummary, TaskListItem,
};
```

改为：

```rust
use crate::db::models::common::{
    DashboardStats, ProjectProgressInfo, ProjectSummary, TaskListItem,
};
```

- [ ] **Step 3: 同步修改后端 DTO**

`src-tauri/src/db/models/common.rs` 中删除：

```rust
/// 本周完成
pub week_done: i64,
```

```rust
/// 最近动态（最多 10 条）
pub recent_activities: Vec<ActivityItem>,
```

并删除 `ActivityItem` 结构体（当前 `src-tauri/src/db/models/common.rs:55-63`，确认无其他引用后）。

- [ ] **Step 4: 同步修改前端类型**

`src/types/dashboard.ts` 删除：

```ts
week_done: number;
recent_activities: ActivityItem[];
```

以及 `ActivityItem` 接口。

- [ ] **Step 5: 更新后端测试与前端测试样本**

`dashboard_service.rs` 测试中删除：

```rust
assert_eq!(s.week_done, 0);
assert!(s.recent_activities.is_empty());
```

`Dashboard.test.tsx` 的 `SAMPLE_DASHBOARD` 中删除 `week_done: 4,` 与 `recent_activities: [],`。

- [ ] **Step 6: 运行测试**

Run: `cargo test --manifest-path src-tauri/Cargo.toml services::dashboard_service::tests`
Expected: PASS

Run: `pnpm vitest run src/routes/__tests__/Dashboard.test.tsx`
Expected: PASS

---

## Task 7: 文档与全量验收

**Files:**
- Modify: `docs/ChangeLog.md`

- [ ] **Step 1: 追加 ChangeLog（同一天合并到 `[2.33.0] - 2026-12-02`）**

```markdown
### Added

- **工作台「云朵猫补水站」数据卡片**：展示今日饮水量 / 每日目标 2000ml 进度、杯数、最近 7 天柱状图，并支持「喝一杯」快捷记录；数据来自已持久化的 `water_logs` 表（今日 / 最近 7 天统计命令），应用重启、关窗后不丢失
- **饮水记录跨窗口刷新**：`water_log_add` 成功后广播 `water:logged` 事件，工作台补水站即时刷新，无需等待轮询

### Changed

- **工作台移除能量概览**：删除工作台底部 `EnergyPanel` 及前端能量自评 / 趋势图 / 最近记录组件；后端 `energy_records` 与报告 / 复盘能量聚合保持不变
- **工作台视觉优化**：StatCard 增加图标容器、悬浮位移与阴影反馈；项目总览 / 今日待办标题增加图标；内容区增加轻量渐变背景
- **工作台轮询降频**：`useDashboard` 轮询由 5 秒调整为 30 秒，并移除前端未使用的 `week_done`、`recent_activities` 聚合查询，减少空闲态数据库开销

### Fixed

- **饮水记录失败静默丢失**：弹窗「喝了 xxx ml」写入失败时不再静默关闭，改为显示「记录失败，请重试」；保存过程中暂停自动关闭计时，避免写入尚未完成就关窗
- **SQLite 连接级 PRAGMA 缺失**：r2d2 与 SeaORM 连接池的每条连接均启用 `foreign_keys`、`busy_timeout=5000`、`WAL`、`synchronous=NORMAL`，降低多窗口 / CLI 并发写入时的 `SQLITE_BUSY` 与外键失效风险
```

- [ ] **Step 2: 前端全量测试**

Run: `pnpm test:run`
Expected: 全部 PASS

- [ ] **Step 3: 前端生产构建**

Run: `pnpm build`
Expected: 0 errors

- [ ] **Step 4: 后端全量测试**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 全部 PASS

- [ ] **Step 5: 后端 release 编译**

Run: `cargo build --release --manifest-path src-tauri/Cargo.toml`
Expected: 编译成功

- [ ] **Step 6: 最终安装包（用户确认后执行）**

Run: `pnpm tauri build`
Expected: 生成 NSIS 安装包

- [ ] **Step 7: 手动验收（用户执行，不自动运行 browser_use）**

请用户手动确认：
1. 工作台底部显示「云朵猫补水站」卡片，今日总量 / 杯数 / 近 7 天柱状图正常。
2. 点击「喝一杯」后数字与柱状图立即变化。
3. 从右下角喝水弹窗点「喝了 xxx ml」后，工作台数字在 1 秒内变化。
4. 关闭并重启应用，今日与近 7 天数据仍在。
5. 工作台不再出现「能量概览 / 能力概览」相关内容。

---

## 验收清单

- [ ] 工作台无「能量概览」/「能力概览」/EnergyPanel 相关内容。
- [ ] 工作台存在 `data-testid="water-station-card"`，展示今日累计、杯数、7 天柱状图。
- [ ] 「喝一杯」调用 `water_log_add`，成功后缓存失效。
- [ ] 喝水弹窗写入失败时显示错误，不关闭。
- [ ] 饮水数据在重启后仍存在（`water_logs`）。
- [ ] `pnpm test:run`、`cargo test`、`pnpm build`、`cargo build --release` 全部通过。
- [ ] `docs/ChangeLog.md` 已按 Keep a Changelog 结构更新。
