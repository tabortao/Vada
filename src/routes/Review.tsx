/**
 * 复盘中心（v2.40.0 UI 重构）
 *
 * - 顶栏整合：标题 + 日/周/月/年周期分段切换 + `< 当前周期 >` 翻页器 + 回到本期
 * - 主体 7:5 等高双栏（最大宽度 1100px）：左侧复盘编辑器，右侧历史复盘列表
 * - 历史列表支持点击载入对应周期补写；空状态温暖引导
 * - 数据层完全复用现有 useReviewList / DailyReviewSection 内部 hooks
 */
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Brain,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  RotateCcw,
  History,
} from "lucide-react";

import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Empty } from "@/components/features/common/Empty";
import { DailyReviewSection } from "@/components/features/review/DailyReviewSection";
import { useReviewList } from "@/hooks/useReviews";
import {
  periodKeyFor,
  periodRangeFor,
  shiftPeriodKey,
} from "@/lib/review";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { REVIEW_TYPE_LABELS, MOOD_LABELS, type ReviewType } from "@/types/review";
import type { Review } from "@/types/review";

const REVIEW_TYPES: ReviewType[] = ["daily", "weekly", "monthly", "yearly"];

/** 复盘中心：日 / 周 / 月 / 年 四种复盘共用一个面板 */
export function Review() {
  const [searchParams, setSearchParams] = useSearchParams();
  // v2.8.1：URL ?type=:reviewType 指定跳转目标；不传时默认 daily
  const initialType = (() => {
    const t = searchParams.get("type");
    if (t && REVIEW_TYPES.includes(t as ReviewType)) return t as ReviewType;
    return "daily" as ReviewType;
  })();
  const [activeType, setActiveType] = useState<ReviewType>(initialType);
  // v2.8.1：URL ?period=:periodKey 指定要高亮的历史项
  const jumpPeriod = searchParams.get("period");
  // v2.40.0：当前查看周期（undefined = 本期），由顶栏 < > 翻页器驱动
  const [selectedPeriod, setSelectedPeriod] = useState<string | undefined>(
    jumpPeriod ?? undefined,
  );

  const { data: list = [] } = useReviewList({
    review_type: activeType,
    limit: 20,
  });

  const todayKey = periodKeyFor(activeType);
  const currentKey = selectedPeriod ?? todayKey;
  const isCurrentPeriod = currentKey === todayKey;

  // v2.8.1：处理 URL ?type=&period= 跳转（来自 GlobalSearch）
  useEffect(() => {
    if (!jumpPeriod && initialType === "daily") return;
    if (initialType !== activeType) {
      setActiveType(initialType);
    }
    if (jumpPeriod) setSelectedPeriod(jumpPeriod);
    const id = window.setTimeout(() => {
      const el = document.querySelector(
        `[data-review-period="${jumpPeriod ?? periodKeyFor(initialType)}"]`,
      ) as HTMLElement | null;
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (el) {
        el.classList.add("ring-2", "ring-primary/60");
        window.setTimeout(() => {
          el.classList.remove("ring-2", "ring-primary/60");
        }, 2000);
      }
    }, 250);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("type");
        next.delete("period");
        return next;
      },
      { replace: true },
    );
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpPeriod, initialType]);

  const historyList = useMemo(() => list, [list]);

  /** 切换复盘周期类型：重置选中周期为本期 */
  function handleTypeChange(next: ReviewType) {
    setActiveType(next);
    setSelectedPeriod(undefined);
  }

  function stepPeriod(delta: number) {
    setSelectedPeriod(shiftPeriodKey(activeType, currentKey, delta));
  }

  return (
    <Tabs
      value={activeType}
      onValueChange={(v) => handleTypeChange(v as ReviewType)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <TopBar
        title="复盘中心"
        subtitle={
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {REVIEW_TYPE_LABELS[activeType]} · {currentKey}
            {!isCurrentPeriod && "（历史周期）"}
          </span>
        }
        right={
          <div className="flex items-center gap-2">
            {/* 日 / 周 / 月 / 年 周期切换整合进顶栏 */}
            <TabsList className="h-7 items-center gap-0.5 rounded-lg bg-secondary/60 p-0.5">
              {REVIEW_TYPES.map((t) => (
                <TabsTrigger
                  key={t}
                  value={t}
                  data-testid={`review-tab-${t}`}
                  className="h-6 rounded-md px-2 text-[11px] data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm"
                >
                  {REVIEW_TYPE_LABELS[t]}
                </TabsTrigger>
              ))}
            </TabsList>

            {/* < 当前周期 > 翻页器 + 回到本期 */}
            <div
              className="flex items-center gap-0.5 rounded-lg border border-border/60 bg-card p-0.5"
              data-testid="review-period-stepper"
            >
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                aria-label="上一周期"
                title="上一周期"
                data-testid="review-prev-period"
                className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span
                className="min-w-[72px] px-1.5 text-center text-[11px] font-medium tabular-nums text-foreground"
                data-testid="review-period-label"
              >
                {currentKey}
              </span>
              <button
                type="button"
                onClick={() => stepPeriod(1)}
                aria-label="下一周期"
                title="下一周期"
                data-testid="review-next-period"
                className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              {!isCurrentPeriod && (
                <button
                  type="button"
                  onClick={() => setSelectedPeriod(undefined)}
                  aria-label="回到本期"
                  title="回到本期"
                  data-testid="review-reset-period"
                  className="ml-0.5 flex h-6 items-center gap-0.5 rounded-md bg-primary/10 px-1.5 text-[10px] text-primary transition-colors hover:bg-primary/20"
                >
                  <RotateCcw className="h-3 w-3" />
                  本期
                </button>
              )}
            </div>
          </div>
        }
      />

      <ScrollArea className="flex-1">
        <div className="mx-auto w-full max-w-[1100px] space-y-4 p-6">
          {REVIEW_TYPES.map((t) => (
            <TabsContent key={t} value={t} className="mt-0">
              {/* 7:5 等高双栏：左右卡片同高对齐 */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-stretch">
                <div className="min-w-0">
                  <DailyReviewSection reviewType={t} periodKey={currentKey} />
                </div>
                <div className="min-w-0">
                  <HistoryList
                    reviewType={t}
                    list={historyList}
                    currentKey={currentKey}
                    onSelectPeriod={(key) => setSelectedPeriod(key)}
                  />
                </div>
              </div>
            </TabsContent>
          ))}
        </div>
      </ScrollArea>
    </Tabs>
  );
}

/** 复盘历史列表（最多 20 条，卡片质感：周期 + 心情标签 + 摘要 + 任务数 / AI 标记） */
function HistoryList({
  reviewType,
  list,
  currentKey,
  onSelectPeriod,
}: {
  reviewType: ReviewType;
  list: Review[];
  currentKey: string;
  onSelectPeriod: (periodKey: string) => void;
}) {
  return (
    <Card className="flex h-full flex-col border-border/60 shadow-sm" data-testid="review-history">
      <CardContent className="flex min-h-0 flex-1 flex-col gap-2 p-4">
        <p className="flex shrink-0 items-center gap-1.5 text-sm font-medium">
          <History className="h-3.5 w-3.5 text-primary" />
          历史 {REVIEW_TYPE_LABELS[reviewType]}
          <span className="ml-auto rounded-full bg-secondary/70 px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
            {list.length}
          </span>
        </p>
        {list.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-6">
            <Empty
              icon={<Brain className="h-7 w-7" />}
              title="尚无复盘记录"
              desc="使用顶部 < > 切换历史周期，补写过去的复盘"
            />
          </div>
        ) : (
          <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
            {list.map((r) => {
              const isCurrent = r.period_key === currentKey;
              const moodLabel = r.mood ? MOOD_LABELS[r.mood] ?? r.mood : null;
              return (
                <li
                  key={r.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectPeriod(r.period_key)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectPeriod(r.period_key);
                    }
                  }}
                  className={cn(
                    "cursor-pointer rounded-lg border px-3 py-2 text-xs transition-colors",
                    isCurrent
                      ? "border-primary/50 bg-primary/5"
                      : "border-border/60 bg-card hover:border-primary/30 hover:bg-secondary/40",
                  )}
                  data-testid="review-history-item"
                  data-review-period={r.period_key}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium tabular-nums">
                      {formatHistoryKey(reviewType, r.period_key)}
                    </span>
                    {moodLabel && (
                      <span className="shrink-0 rounded-full bg-secondary/70 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {moodLabel}
                      </span>
                    )}
                  </div>
                  {r.notes && (
                    <div className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                      {r.notes}
                    </div>
                  )}
                  <div className="mt-1.5 flex items-center gap-2 text-[10px] tabular-nums text-muted-foreground">
                    <span className="inline-flex items-center gap-0.5">
                      <ListChecks className="h-3 w-3" />
                      完成 {r.completed_tasks ?? 0} 项
                    </span>
                    {r.ai_summary && (
                      <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] text-primary">
                        AI 总结
                      </span>
                    )}
                    <span className="ml-auto">{formatDate(r.created_at)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function formatHistoryKey(reviewType: ReviewType, key: string): string {
  const r = periodRangeFor(reviewType, key);
  if (reviewType === "daily") return formatDate(r.start);
  if (reviewType === "weekly") return `${r.start} ~ ${r.end}`;
  if (reviewType === "monthly") {
    const m = /^(\d{4})-(\d{2})$/.exec(key);
    return m ? `${m[1]} 年 ${m[2]} 月` : key;
  }
  return `${key} 年`;
}
