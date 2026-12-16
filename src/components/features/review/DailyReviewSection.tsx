/**
 * 复盘面板（日 / 周 / 月 / 年共用，v2.40.0 UI 美化）
 *
 * 优化点：
 * - 顶部数据战绩条：3 个带图标底衬的浅底子卡（主题 token + tabular-nums）；
 *   专注时长 >= 60 分钟自动格式化为小时展示，Tooltip 保留精确分钟
 * - 心情选择器：线性表情图标 + 选中/悬浮主色微胶囊与轻微缩放
 * - 复盘笔记：按周期动态占位引导、可一键套用结构模板、仅聚焦时浮现柔和 Focus Ring
 * - AI 润色：产品化主色胶囊按钮（加载态 / 无笔记禁用）、产品级占位文案、一键复制
 * - 保存栏：左侧保存状态提示 + 主按钮
 *
 * 数据层完全复用现有 Hooks（useReviewByPeriod / useReviewAggregate / useUpsertReview / useDeleteReview）。
 */
import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Save,
  Trash2,
  Calendar,
  Flame,
  Clock,
  Battery,
  Smile,
  Loader2,
  Laugh,
  Meh,
  Frown,
  CloudRain,
  ClipboardCopy,
  Check,
  FileText,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useReviewByPeriod,
  useReviewAggregate,
  useUpsertReview,
  useDeleteReview,
} from "@/hooks/useReviews";
import { call } from "@/lib/tauri";
import {
  dailyKey,
  periodKeyFor,
  periodRangeFor,
  REVIEW_PLACEHOLDERS,
  formatFocusDuration,
  formatFocusMinutesExact,
} from "@/lib/review";
import { MOOD_OPTIONS, MOOD_LABELS } from "@/types/review";
import { cn } from "@/lib/cn";

type ReviewKind = "daily" | "weekly" | "monthly" | "yearly";

interface DailyReviewSectionProps {
  /** 复盘类型（默认 daily） */
  reviewType?: ReviewKind;
  /** 标题（默认「日复盘」） */
  title?: string;
  /** 周期键（默认今天 / 本期） */
  periodKey?: string;
  /** 是否展示顶部统计卡 */
  showStats?: boolean;
}

/** 心情 → Lucide 线性图标 */
const MOOD_ICONS: Record<string, LucideIcon> = {
  great: Sparkles,
  good: Smile,
  steady: Meh,
  tired: Frown,
  low: CloudRain,
};

/** 一键套用的 Markdown 复盘结构模板 */
const REVIEW_TEMPLATES: Record<ReviewKind, string> = {
  daily: "## 今日完成\n- \n\n## 遇到的阻碍\n- \n\n## 明日最重要的一件事\n- ",
  weekly: "## 本周关键成果\n- \n\n## 待改进之处\n- \n\n## 下周核心目标\n- ",
  monthly: "## 本月里程碑与收获\n- \n\n## 节奏把控复盘\n- \n\n## 下月聚焦方向\n- ",
  yearly: "## 年度高光时刻\n- \n\n## 遗憾与反思\n- \n\n## 明年年度关键词\n- ",
};

export function DailyReviewSection({
  reviewType = "daily",
  title,
  periodKey,
  showStats = true,
}: DailyReviewSectionProps) {
  const finalKey = periodKey ?? periodKeyFor(reviewType);
  const range = periodRangeFor(reviewType, finalKey);
  const { data: existing } = useReviewByPeriod(reviewType, finalKey);
  const { data: stats } = useReviewAggregate(range.start, range.end);

  const [notes, setNotes] = useState("");
  const [mood, setMood] = useState<string>("");
  const [aiSummary, setAiSummary] = useState("");
  const [completedTasks, setCompletedTasks] = useState<number | null>(null);
  const [totalMinutes, setTotalMinutes] = useState<number | null>(null);
  const [energyAvg, setEnergyAvg] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [copied, setCopied] = useState(false);

  /** T-3021：进入复盘页面时自动聚焦「复盘笔记」输入框 */
  const notesRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setTimeout(() => {
      const el = notesRef.current;
      if (!el) return;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }, 0);
  }, []);

  // 同步服务端已有数据到本地 state；切换到无记录周期时重置编辑器
  useEffect(() => {
    if (existing) {
      setNotes(existing.notes ?? "");
      setMood(existing.mood ?? "");
      setAiSummary(existing.ai_summary ?? "");
      setCompletedTasks(existing.completed_tasks ?? null);
      setTotalMinutes(existing.total_minutes ?? null);
      setEnergyAvg(existing.energy_avg ?? null);
    } else {
      setNotes("");
      setMood("");
      setAiSummary("");
      setCompletedTasks(null);
      setTotalMinutes(null);
      setEnergyAvg(null);
    }
    setDirty(false);
  }, [existing, reviewType, finalKey]);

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
    setDirty(false);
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
      setDirty(false);
    }
  }

  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const displayTitle = title ?? defaultTitle(reviewType);
  const periodLabel = formatPeriodLabel(reviewType, finalKey);
  const placeholder = REVIEW_PLACEHOLDERS[reviewType] ?? REVIEW_PLACEHOLDERS.daily;

  async function handleAiSummary() {
    if (!notes.trim()) {
      setAiError("请先输入复盘笔记，再让 AI 润色总结");
      return;
    }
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
      setDirty(true);
    } catch (e) {
      setAiError((e as Error).message ?? "AI 调用失败");
    } finally {
      setAiBusy(false);
    }
  }

  async function handleCopyAi() {
    if (!aiSummary.trim()) return;
    try {
      await navigator.clipboard.writeText(aiSummary);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setAiError("复制失败，请手动选择文本复制");
    }
  }

  const totalMinutesValue = stats?.total_minutes ?? 0;
  const saveStatus = dirty
    ? "有尚未保存的更改"
    : existing
      ? "已保存"
      : "尚未保存";

  return (
    <TooltipProvider delayDuration={150}>
      <Card
        className="flex h-full flex-col border-border/60 shadow-sm"
        data-testid="daily-review-section"
      >
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Calendar className="h-3.5 w-3.5" />
              </span>
              {displayTitle}
            </CardTitle>
            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
              <Badge variant="outline" className="text-[10px] tabular-nums">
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
        <CardContent className="flex flex-1 flex-col space-y-4">
          {/* 1. 顶部数据战绩条：浅底子卡 + 图标底衬 + 主题 token */}
          {showStats && stats && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" data-testid="review-stats">
              <StatCard
                icon={<Flame className="h-3.5 w-3.5" />}
                label="完成任务"
                value={String(stats.completed_tasks)}
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <StatCard
                      icon={<Clock className="h-3.5 w-3.5" />}
                      label="专注时长"
                      value={
                        <span data-testid="review-focus-value">
                          {formatFocusDuration(totalMinutesValue)}
                        </span>
                      }
                      hint={formatFocusMinutesExact(totalMinutesValue)}
                    />
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  {formatFocusMinutesExact(totalMinutesValue)}
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <StatCard
                      icon={<Battery className="h-3.5 w-3.5" />}
                      label="平均能量"
                      value={stats.energy_avg.toFixed(1)}
                      sub="/ 10"
                    />
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  根据本周期专注记录与状态数据自动计算的平均能量（0–10）
                </TooltipContent>
              </Tooltip>
            </div>
          )}

          {/* 2. 心情选择器：线性表情图标 + 主色选中态 */}
          <div>
            <div className="mb-1.5 flex items-center gap-1 text-xs text-muted-foreground">
              <Smile className="h-3.5 w-3.5" />
              心情
            </div>
            <div className="flex flex-wrap gap-1.5" data-testid="mood-options">
              {MOOD_OPTIONS.map((opt) => {
                const selected = mood === opt.value;
                const Icon = MOOD_ICONS[opt.value] ?? Smile;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-all duration-200",
                      selected
                        ? "scale-[1.03] border-primary/50 bg-primary/10 font-medium text-primary"
                        : "border-border/70 bg-secondary/30 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                    )}
                    onClick={() => {
                      setMood(selected ? "" : opt.value);
                      setDirty(true);
                    }}
                    data-testid={`mood-${opt.value}`}
                    aria-pressed={selected}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. 复盘笔记：按周期动态占位引导 + 模板骨架 + 仅聚焦主色 Focus Ring */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">复盘笔记</span>
              <button
                type="button"
                onClick={() => {
                  setNotes(REVIEW_TEMPLATES[reviewType]);
                  setDirty(true);
                  notesRef.current?.focus();
                }}
                data-testid="review-use-template"
                className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-0.5 text-[10px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
              >
                <FileText className="h-3 w-3" />
                套用结构模板
              </button>
            </div>
            <Textarea
              ref={notesRef}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setDirty(true);
              }}
              placeholder={placeholder}
              rows={4}
              data-testid="review-notes"
              className="min-h-[120px] border-border/70 bg-secondary/20 focus-visible:border-primary/50 focus-visible:ring-1 focus-visible:ring-primary/25"
            />
          </div>

          {/* 4. AI 总结：产品化胶囊按钮 + 一键复制 */}
          <div className="flex flex-1 flex-col">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                AI 总结
              </div>
              <div className="flex items-center gap-1">
                {aiSummary.trim() && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => void handleCopyAi()}
                        aria-label="复制 AI 总结"
                        title="复制 AI 总结"
                        data-testid="review-ai-copy"
                        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-primary" />
                        ) : (
                          <ClipboardCopy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{copied ? "已复制" : "复制 AI 总结"}</TooltipContent>
                  </Tooltip>
                )}
                <Button
                  type="button"
                  size="sm"
                  className="h-7 rounded-full border border-primary/30 bg-primary/10 px-3 text-[11px] text-primary shadow-none hover:bg-primary/20"
                  disabled={aiBusy || !notes.trim()}
                  title={!notes.trim() ? "请先输入复盘笔记" : "基于笔记与当期数据生成总结"}
                  onClick={() => void handleAiSummary()}
                  data-testid="review-ai-generate"
                >
                  {aiBusy ? (
                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="mr-1 h-3 w-3" />
                  )}
                  {aiBusy ? "润色中…" : "AI 润色"}
                </Button>
              </div>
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
              onChange={(e) => {
                setAiSummary(e.target.value);
                setDirty(true);
              }}
              placeholder="点击「AI 润色」将基于上方笔记与当期数据自动提炼总结，也支持直接在此编辑…"
              rows={3}
              data-testid="review-ai-summary"
              className="min-h-[96px] flex-1 border-border/70 bg-secondary/15 focus-visible:border-primary/50 focus-visible:ring-1 focus-visible:ring-primary/25"
            />
          </div>

          {/* 5. 底部保存栏：左侧保存状态 + 主按钮 */}
          <div className="flex items-center justify-between gap-2 border-t border-border/50 pt-3">
            <span
              className="text-[11px] tabular-nums text-muted-foreground"
              data-testid="review-save-status"
            >
              {saveStatus}
            </span>
            <div className="flex gap-2">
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
                className="rounded-full px-4"
                onClick={handleSave}
                disabled={upsert.isPending}
                data-testid="review-save"
              >
                <Save className="mr-1 h-3.5 w-3.5" />
                {upsert.isPending ? "保存中…" : "保存"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </TooltipProvider>
  );
}

/** 顶部数据子卡：浅底微块 + 主色图标底衬 + 等宽数字 */
function StatCard({
  icon,
  label,
  value,
  sub,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: string;
  hint?: string;
}) {
  return (
    <div
      className="flex items-center gap-2.5 rounded-lg bg-secondary/30 px-3 py-2 transition-colors hover:bg-secondary/50"
      title={hint}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </span>
      <div className="min-w-0">
        <div className="text-[10px] text-muted-foreground">{label}</div>
        <div className="flex items-baseline gap-1 text-base font-semibold leading-tight tabular-nums text-foreground">
          {value}
          {sub && <span className="text-[10px] font-normal text-muted-foreground">{sub}</span>}
        </div>
      </div>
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
  if (reviewType === "weekly") {
    const r = periodRangeFor(reviewType, key);
    return `${key} · ${r.start} ~ ${r.end}`;
  }
  if (reviewType === "monthly") {
    const m = /^(\d{4})-(\d{2})$/.exec(key);
    return m ? `${m[1]} 年 ${m[2]} 月` : key;
  }
  if (reviewType === "yearly") return `${key} 年`;
  return key;
}

void MOOD_LABELS;
void dailyKey;
