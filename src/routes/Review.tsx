import { useState } from "react";

import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Empty } from "@/components/features/common/Empty";
import { DailyReviewSection } from "@/components/features/review/DailyReviewSection";
import { useReviewList } from "@/hooks/useReviews";
import { periodKeyFor, periodRangeFor } from "@/lib/review";
import { formatDate } from "@/lib/format";
import { Brain, FileText, ListChecks } from "lucide-react";
import { REVIEW_TYPE_LABELS, type ReviewType } from "@/types/review";
import { Link } from "react-router-dom";

const REVIEW_TYPES: ReviewType[] = ["daily", "weekly", "monthly", "yearly"];

/** 复盘中心：日 / 周 / 月 / 年 四种复盘共用一个面板 */
export function Review() {
  const [activeType, setActiveType] = useState<ReviewType>("daily");
  const { data: list = [] } = useReviewList({
    review_type: activeType,
    limit: 20,
  });

  return (
    <>
      <TopBar
        title="复盘中心"
        subtitle="日 / 周 / 月 / 年 多维度回顾"
      />
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-5xl space-y-4 p-6">
          <Tabs
            value={activeType}
            onValueChange={(v) => setActiveType(v as ReviewType)}
          >
            <TabsList>
              {REVIEW_TYPES.map((t) => (
                <TabsTrigger key={t} value={t} data-testid={`review-tab-${t}`}>
                  {REVIEW_TYPE_LABELS[t]}
                </TabsTrigger>
              ))}
            </TabsList>
            {REVIEW_TYPES.map((t) => (
              <TabsContent key={t} value={t} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  {/* 主面板：当前周期的复盘编辑器 */}
                  <div className="lg:col-span-2">
                    <DailyReviewSection reviewType={t} />
                  </div>
                  {/* 侧栏：历史复盘列表 */}
                  <div>
                    <HistoryList
                      reviewType={t}
                      list={list}
                      currentKey={periodKeyFor(t)}
                    />
                  </div>
                </div>
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </ScrollArea>
    </>
  );
}

/** 复盘历史列表（最多 20 条） */
function HistoryList({
  reviewType,
  list,
  currentKey,
}: {
  reviewType: ReviewType;
  list: import("@/types/review").Review[];
  currentKey: string;
}) {
  return (
    <Card data-testid="review-history">
      <CardContent className="space-y-2 p-4">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <ListChecks className="h-3.5 w-3.5" />
          历史 {REVIEW_TYPE_LABELS[reviewType]}
        </p>
        {list.length === 0 ? (
          <div className="py-6 text-center">
            <Empty
              icon={<Brain className="h-6 w-6" />}
              title="尚无复盘记录"
              desc="开始第一个周期复盘吧"
            />
          </div>
        ) : (
          <ul className="space-y-1.5">
            {list.map((r) => {
              const isCurrent = r.period_key === currentKey;
              return (
                <li
                  key={r.id}
                  className={`rounded-md border px-2 py-1.5 text-xs transition-colors ${
                    isCurrent
                      ? "border-primary/50 bg-primary/5"
                      : "border-border hover:border-primary/30 hover:bg-accent/30"
                  }`}
                  data-testid="review-history-item"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">
                      {formatHistoryKey(reviewType, r.period_key)}
                    </span>
                    {r.mood && (
                      <span className="text-[10px] text-muted-foreground">
                        {r.mood}
                      </span>
                    )}
                  </div>
                  {r.notes && (
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                      {r.notes}
                    </div>
                  )}
                  <div className="mt-0.5 text-[10px] text-muted-foreground">
                    {formatDate(r.created_at)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="flex items-center gap-1 pt-1 text-[10px] text-muted-foreground">
          <FileText className="h-3 w-3" />
          切换到任意历史周期，进入「项目详情 / 任务 / 备注」Tab 可补写详情
        </p>
      </CardContent>
    </Card>
  );
}

function formatHistoryKey(reviewType: ReviewType, key: string): string {
  const r = periodRangeFor(reviewType, key);
  if (reviewType === "daily") return formatDate(r.start);
  if (reviewType === "weekly") return `${formatDate(r.start)} ~ ${formatDate(r.end)}`;
  if (reviewType === "monthly") return key;
  return key;
}

// 保留 Link import 以便未来扩展跳转到对应项目
void Link;
