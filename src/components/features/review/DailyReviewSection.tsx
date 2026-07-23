import { useEffect, useRef, useState } from "react";

import { Sparkles, Save, Trash2, Calendar, Flame, Clock, Battery, Smile, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  useReviewByPeriod,
  useReviewAggregate,
  useUpsertReview,
  useDeleteReview,
} from "@/hooks/useReviews";
import { call } from "@/lib/tauri";
import { dailyKey, periodKeyFor, periodRangeFor } from "@/lib/review";
import { MOOD_OPTIONS, MOOD_LABELS } from "@/types/review";

interface DailyReviewSectionProps {
  /** 复盘类型（默认 daily） */
  reviewType?: "daily" | "weekly" | "monthly" | "yearly";
  /** 标题（默认「日复盘」） */
  title?: string;
  /** 周期键（默认今天） */
  periodKey?: string;
  /** 是否展示顶部统计卡 */
  showStats?: boolean;
}

/**
 * 复盘面板（日 / 周 / 月 / 年共用同一组件）
 *
 * - 自动拉取周期内自动统计（任务数 / 专注时长 / 能量均值）
 * - 笔记 / 心情 / AI 总结三个文本字段
 * - 「保存」调用 upsert（按 period_key 幂等）
 * - 「删除」按当前 review id 删除
 */
export function DailyReviewSection({
  reviewType = "daily",
  title,
  periodKey,
  showStats = true,
}: DailyReviewSectionProps) {
  const finalKey = periodKey ?? periodKeyFor(reviewType);
  const { data: existing } = useReviewByPeriod(reviewType, finalKey);
  const { data: stats } = useReviewAggregate(
    periodRangeFor(reviewType, finalKey).start,
    periodRangeFor(reviewType, finalKey).end,
  );

  const [notes, setNotes] = useState("");
  const [mood, setMood] = useState<string>("");
  const [aiSummary, setAiSummary] = useState("");
  const [completedTasks, setCompletedTasks] = useState<number | null>(null);
  const [totalMinutes, setTotalMinutes] = useState<number | null>(null);
  const [energyAvg, setEnergyAvg] = useState<number | null>(null);

  /**
   * T-3021 / v2.11.11：进入复盘页面时自动聚焦"复盘笔记"输入框
   * - 行为：mount 时调 `notesRef.current?.focus()`，光标停在末尾
   * - 触发点：日 / 周 / 月 / 年 任一复盘 tab 进入时
   * - 用 setTimeout 0 让 Radix Card / 标签面板等初始化完成后再 focus
   *   （与 TaskInputBar T-3019 / GlobalSearch L92 行为对齐）
   */
  const notesRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setTimeout(() => {
      const el = notesRef.current;
      if (!el) return;
      el.focus();
      // 把光标钉到末尾（用户常希望续写昨日笔记）
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }, 0);
  }, []);

  // 同步服务端已有数据到本地 state
  useEffect(() => {
    if (existing) {
      setNotes(existing.notes ?? "");
      setMood(existing.mood ?? "");
      setAiSummary(existing.ai_summary ?? "");
      setCompletedTasks(existing.completed_tasks ?? null);
      setTotalMinutes(existing.total_minutes ?? null);
      setEnergyAvg(existing.energy_avg ?? null);
    }
  }, [existing]);

  const upsert = useUpsertReview();
  const del = useDeleteReview();

  function handleSave() {
    const r = periodRangeFor(reviewType, finalKey);
    upsert.mutate({
      review_type: reviewType,
      period_key: finalKey,
      period_start: r.start,
      period_end: r.end,
      completed_tasks: completedTasks ?? stats?.completed_tasks ?? null,
      total_minutes: totalMinutes ?? stats?.total_minutes ?? null,
      energy_avg: energyAvg ?? stats?.energy_avg ?? null,
      mood: mood || null,
      notes: notes || null,
      ai_summary: aiSummary || null,
    });
  }

  function handleDelete() {
    if (existing && confirm("确定删除此复盘？")) {
      del.mutate(existing.id);
      setNotes("");
      setMood("");
      setAiSummary("");
      setCompletedTasks(null);
      setTotalMinutes(null);
      setEnergyAvg(null);
    }
  }

  // AI 总结生成
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const displayTitle = title ?? defaultTitle(reviewType);
  const periodLabel = formatPeriodLabel(reviewType, finalKey);

  async function handleAiSummary() {
    if (!notes.trim() && !stats) {
      setAiError("请先写笔记或确保有统计数据");
      return;
    }
    setAiBusy(true);
    setAiError(null);
    try {
      const label = displayTitle + " · " + periodLabel;
      const statsText = stats
        ? `完成 ${stats.completed_tasks} 任务 / 专注 ${stats.total_minutes} 分钟 / 平均能量 ${stats.energy_avg.toFixed(1)}。`
        : "无统计数据。";
      const moodText = mood ? `心情：${MOOD_LABELS[mood] ?? mood}。` : "";
      const prompt =
        `你是一位项目经理助手，正在帮用户写【${label}】的复盘总结。\n` +
        `周期统计：${statsText}${moodText}\n` +
        `用户笔记：\n${notes || "（无）"}\n\n` +
        `请基于以上信息，用 2-3 段中文输出：\n` +
        `1) 本周期核心成果\n2) 遇到的挑战或问题\n3) 下一周期的改进建议\n` +
        `要求：客观、简洁、不超过 250 字。`;
      const res = await call<{ reply: string }>("ai_chat", {
        input: {
          messages: [{ role: "user", content: prompt }],
        },
      });
      setAiSummary(res.reply);
    } catch (e) {
      setAiError((e as Error).message ?? "AI 调用失败");
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <Card data-testid="daily-review-section">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Calendar className="h-4 w-4" />
            {displayTitle}
          </CardTitle>
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <Badge variant="outline" className="text-[10px]">
              {periodLabel}
            </Badge>
            {existing && (
              <Badge variant="secondary" className="text-[10px]">
                已保存
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* 顶部自动统计 */}
        {showStats && stats && (
          <div
            className="grid grid-cols-3 gap-2 rounded-md border border-border bg-muted/30 p-2"
            data-testid="review-stats"
          >
            <StatItem
              icon={<Flame className="h-3.5 w-3.5 text-orange-500" />}
              label="完成任务"
              value={String(stats.completed_tasks)}
            />
            <StatItem
              icon={<Clock className="h-3.5 w-3.5 text-blue-500" />}
              label="专注分钟"
              value={String(stats.total_minutes)}
            />
            <StatItem
              icon={<Battery className="h-3.5 w-3.5 text-purple-500" />}
              label="平均能量"
              value={stats.energy_avg.toFixed(1)}
            />
          </div>
        )}

        {/* 心情选择 */}
        <div>
          <div className="mb-1.5 flex items-center gap-1 text-xs text-muted-foreground">
            <Smile className="h-3.5 w-3.5" />
            心情
          </div>
          <div className="flex flex-wrap gap-1.5" data-testid="mood-options">
            {MOOD_OPTIONS.map((opt) => {
              const selected = mood === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={`rounded-md border px-2 py-1 text-xs transition-colors ${
                    selected
                      ? "border-primary bg-primary/10 font-medium"
                      : "border-border hover:border-primary/40"
                  }`}
                  onClick={() => setMood(selected ? "" : opt.value)}
                  data-testid={`mood-${opt.value}`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 复盘笔记 */}
        <div>
          <div className="mb-1.5 text-xs text-muted-foreground">复盘笔记</div>
          <Textarea
            ref={notesRef}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="今日完成的核心事项 / 遇到的挑战 / 明日计划"
            rows={4}
            data-testid="review-notes"
          />
        </div>

        {/* AI 总结（可选） */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5" />
              AI 总结
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 text-[11px]"
              disabled={aiBusy}
              onClick={handleAiSummary}
              data-testid="review-ai-generate"
            >
              {aiBusy ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="mr-1 h-3 w-3" />
              )}
              {aiBusy ? "生成中…" : "AI 润色"}
            </Button>
          </div>
          {aiError && (
            <div
              className="mb-1 rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1 text-[11px] text-destructive"
              data-testid="review-ai-error"
            >
              {aiError}
            </div>
          )}
          <Textarea
            value={aiSummary}
            onChange={(e) => setAiSummary(e.target.value)}
            placeholder="可由 AI 润色后填入（手动或调用 AI 后端）"
            rows={3}
            data-testid="review-ai-summary"
          />
        </div>

        {/* 操作按钮 */}
        <div className="flex justify-end gap-2">
          {existing && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              disabled={del.isPending}
              data-testid="review-delete"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" />
              删除
            </Button>
          )}
          <Button
            size="sm"
            onClick={handleSave}
            disabled={upsert.isPending}
            data-testid="review-save"
          >
            <Save className="mr-1 h-3.5 w-3.5" />
            {upsert.isPending ? "保存中…" : "保存"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function StatItem({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="text-base font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function defaultTitle(reviewType: string): string {
  switch (reviewType) {
    case "daily":
      return "日复盘";
    case "weekly":
      return "周复盘";
    case "monthly":
      return "月复盘";
    case "yearly":
      return "年复盘";
    default:
      return "复盘";
  }
}

function formatPeriodLabel(reviewType: string, key: string): string {
  if (reviewType === "daily") {
    const d = new Date(key);
    if (isNaN(d.getTime())) return key;
    return d.toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
    });
  }
  return key;
}

// suppress unused import warning (mood labels are exported for consumers)
void MOOD_LABELS;
void dailyKey;
