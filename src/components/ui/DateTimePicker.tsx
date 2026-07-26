/**
 * DateTimePicker 组件（v2.16.0 / T-3062）
 *
 * 需求来源：用户希望任务编辑中点击"日历图标"从弹窗中选择时间（替代浏览器原生 datetime-local）。
 *
 * 特性：
 * - 触发器：日历图标按钮 + 当前值预览（YYYY-MM-DD HH:mm 格式）
 * - Popover 弹出：日历网格 + 时分秒选择 + 快捷按钮
 * - 清除按钮：value 设为 null
 * - 跨时区安全：内部统一用 Date 对象；输出用 "YYYY-MM-DDTHH:mm" 字符串
 *
 * @example
 * ```tsx
 * <DateTimePicker
 *   value={startedAt}
 *   onChange={setStartedAt}
 *   placeholder="留空则不设"
 * />
 * ```
 */
import { useEffect, useMemo, useState } from "react";
import { Calendar, X } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { toLocalDateTimeInputValue } from "@/lib/calendarGrid";

interface Props {
  /** 当前值（"YYYY-MM-DDTHH:mm" 格式，null/空 = 未设） */
  value: string | null;
  /** 值变化（v 为 "YYYY-MM-DDTHH:mm" 格式；清空时为 null） */
  onChange: (v: string | null) => void;
  /** placeholder 文本 */
  placeholder?: string;
  /** 触发器 testid */
  testId?: string;
  /** 是否禁用 */
  disabled?: boolean;
  /** className 附加到触发器 */
  triggerClassName?: string;
  /** 紧凑模式（用于图标按钮 + 文字混排） */
  compact?: boolean;
}

/** 星期标签（周一开头，中文） */
const WEEK_LABELS = ["一", "二", "三", "四", "五", "六", "日"];

/** 中文月份 */
const MONTH_LABELS = [
  "一月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "十一月", "十二月",
];

/** 小时选项：0-23 */
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => i);
/** 分钟选项：0-59（5 分钟间隔，简化选项；实际支持任意分钟由时分输入框支持） */
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, i) => i);

/**
 * v2.17.0 / 阶段 35：计算从"现在"起下一个半点/整点开始的 6 个时间点
 *
 * 学习滴答清单的时间快选：基于当前时间往后递推，第一个选项是"最近的半点或整点"。
 *
 * 规则：
 * - now 分钟 = 0     → 起点 = now + 30min（下个半点）
 * - now 分钟 1-30    → 起点 = 当前小时的 :30（下个半点）
 * - now 分钟 31-59   → 起点 = 下一小时的 :00（下个整点）
 *
 * 例：
 * - now=14:20 → [14:30, 15:00, 15:30, 16:00, 16:30, 17:00]
 * - now=14:50 → [15:00, 15:30, 16:00, 16:30, 17:00, 17:30]
 * - now=14:00 → [14:30, 15:00, 15:30, 16:00, 16:30, 17:00]
 *
 * @param now 当前时间基准
 * @returns 6 个 Date（间隔 30 分钟），均保留 now 的年月日
 */
function computeQuickTimeOptions(now: Date): Date[] {
  const start = new Date(now);
  const min = start.getMinutes();
  if (min === 0) {
    start.setMinutes(30, 0, 0);
  } else if (min <= 30) {
    start.setMinutes(30, 0, 0);
  } else {
    start.setHours(start.getHours() + 1, 0, 0, 0);
  }
  const opts: Date[] = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(start);
    d.setMinutes(start.getMinutes() + i * 30);
    opts.push(d);
  }
  return opts;
}

/**
 * 把 Date 转为 "YYYY-MM-DD" 字符串（本地时区）
 */
function dateToYmd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * 把 "YYYY-MM-DDTHH:mm" 解析为 Date（本地时区解释）
 */
function parseLocal(s: string): Date | null {
  if (!s) return null;
  // 接受 YYYY-MM-DDTHH:mm 与 YYYY-MM-DDTHH:mm:ss 两种
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s2] = m;
  return new Date(
    Number(y),
    Number(mo) - 1,
    Number(d),
    Number(h),
    Number(mi),
    s2 ? Number(s2) : 0,
    0,
  );
}

/**
 * 格式化 Date 为 datetime-local 输入格式（YYYY-MM-DDTHH:mm）
 */
function toLocalString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function DateTimePicker({
  value,
  onChange,
  placeholder = "选择时间",
  testId,
  disabled,
  triggerClassName,
  compact = false,
}: Props) {
  // 解析当前值
  const current = useMemo(() => parseLocal(value ?? ""), [value]);
  // 弹层中"草稿"日期：进入弹窗时拷贝 current，外部值变化不强制同步
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date | null>(current);
  // v2.17.0：标记用户是否显式设置了时间（用于"只选日期未选时间 → 默认 9:00"）
  // false = 未设时间，handleConfirm 时若 draft 存在则改为 09:00
  const [hasTimeSet, setHasTimeSet] = useState(false);
  // v2.17.0：滴答清单式快选时间选项（每次打开弹窗刷新，避免长时间打开后过期）
  const [quickOptions, setQuickOptions] = useState<Date[]>([]);
  // 弹窗打开时重置草稿 + hasTimeSet + 刷新快选选项
  useEffect(() => {
    if (open) {
      setDraft(current ?? null);
      setHasTimeSet(false);
      setQuickOptions(computeQuickTimeOptions(new Date()));
    }
  }, [open, current]);

  // 当前展示月份的年月（草稿所在月）
  const [viewYear, setViewYear] = useState<number>(draft?.getFullYear() ?? new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(draft?.getMonth() ?? new Date().getMonth());
  useEffect(() => {
    if (draft) {
      setViewYear(draft.getFullYear());
      setViewMonth(draft.getMonth());
    }
  }, [draft]);

  /** 选择某一天 */
  const handleSelectDay = (day: number) => {
    const newDate = new Date(
      viewYear,
      viewMonth,
      day,
      draft?.getHours() ?? new Date().getHours(),
      draft?.getMinutes() ?? 0,
      0,
      0,
    );
    setDraft(newDate);
  };

  /** 设置时分 */
  const handleSetTime = (h: number, m: number) => {
    if (!draft) {
      const now = new Date();
      setDraft(new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0));
    } else {
      const newDate = new Date(draft);
      newDate.setHours(h, m, 0, 0);
      setDraft(newDate);
    }
    // v2.17.0：用户显式设置时间 → 标记，handleConfirm 时不再覆盖 9:00
    setHasTimeSet(true);
  };

  /**
   * 确认：把草稿写回 onChange
   *
   * v2.17.0：若用户只选了日期未选时间（hasTimeSet=false），统一默认为当天 09:00
   * （开始/截止/提醒三个字段一致；用户主动设时间或点快选/现在则保留）
   */
  const handleConfirm = () => {
    if (draft) {
      const finalDate = new Date(draft);
      if (!hasTimeSet) {
        finalDate.setHours(9, 0, 0, 0);
      }
      onChange(toLocalString(finalDate));
    } else {
      onChange(null);
    }
    setOpen(false);
  };

  /** 清除：把 value 设为 null */
  const handleClear = () => {
    setDraft(null);
    onChange(null);
    setOpen(false);
  };

  /** 快捷：今天 + 9:00 */
  const handleQuickToday = () => {
    const d = new Date();
    d.setHours(9, 0, 0, 0);
    setDraft(d);
    setHasTimeSet(true);
  };

  /** 快捷：明天 + 9:00 */
  const handleQuickTomorrow = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    setDraft(d);
    setHasTimeSet(true);
  };

  /** 快捷：现在 */
  const handleQuickNow = () => {
    setDraft(new Date());
    setHasTimeSet(true);
  };

  /**
   * v2.17.0：滴答清单式快选 — 点击半点/整点立即确认关闭
   *
   * 与"现在"按钮的区别：现在 = 当前时刻；快选 = 最近的半点/整点（更"整"）
   * 行为：setDraft + setHasTimeSet + 立即 onChange + 关闭弹窗（一气呵成，无二次确认）
   */
  const handleQuickPick = (opt: Date) => {
    setDraft(opt);
    setHasTimeSet(true);
    onChange(toLocalString(opt));
    setOpen(false);
  };

  /** 切换月份 */
  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else {
      setViewMonth(viewMonth - 1);
    }
  };
  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  // 计算日历网格：6 行 × 7 列 = 42 格
  // 第一格 = 当月 1 日所在周一
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  // getDay() 返回 0（周日）- 6（周六），转换为周一开头 = (getDay() + 6) % 7
  const firstDayOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const days: { day: number | null; isCurrentMonth: boolean }[] = [];
  // 上月填充
  for (let i = 0; i < firstDayOffset; i++) {
    days.push({ day: null, isCurrentMonth: false });
  }
  // 当月天数
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    days.push({ day: d, isCurrentMonth: true });
  }
  // 下月填充至 42 格
  while (days.length < 42) {
    days.push({ day: null, isCurrentMonth: false });
  }

  // 当前选中 / 今天 / 选中月份的判定
  const todayYmd = dateToYmd(new Date());
  const draftYmd = draft ? dateToYmd(draft) : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={compact ? "sm" : "default"}
          disabled={disabled}
          className={cn(
            "justify-start gap-1.5 text-left font-normal",
            !value && "text-muted-foreground",
            compact && "h-7 text-xs",
            triggerClassName,
          )}
          data-testid={testId ? `${testId}-trigger` : undefined}
          data-value={value ?? ""}
        >
          <Calendar className={cn("flex-shrink-0", compact ? "h-3 w-3" : "h-4 w-4")} />
          {value ? (
            <span className="truncate">
              {(() => {
                // 友好显示：与原 datetime-local 行为一致
                const d = parseLocal(value);
                if (!d) return value;
                return toLocalDateTimeInputValue(d.toISOString()).replace("T", " ");
              })()}
            </span>
          ) : (
            <span className="truncate">{placeholder}</span>
          )}
          {value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleClear();
              }}
              className="ml-auto flex h-4 w-4 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
              data-testid={testId ? `${testId}-clear` : undefined}
              aria-label="清除"
            >
              <X className="h-3 w-3" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      {/* v2.16.0 T-3062：测试友好 hidden input
          - 主 testid 指向此 input，与原 datetime-local 行为兼容
          - fireEvent.change(thisInput, { target: { value: "..." } }) 会直接触发 onChange
          - 真实 UI 交互走 Popover 内部日期选择 + 时分下拉 + 确定按钮 */}
      <input
        type="hidden"
        data-testid={testId}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
      />
      <PopoverContent
        className="w-72 max-h-[85vh] overflow-y-auto p-2.5"
        align="start"
        data-testid={testId ? `${testId}-popover` : undefined}
      >
        {/* ===== 顶部：月份切换 ===== */}
        <div className="mb-1.5 flex items-center justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0"
            onClick={handlePrevMonth}
            aria-label="上个月"
          >
            ‹
          </Button>
          <span className="text-sm font-medium">
            {viewYear} 年 {MONTH_LABELS[viewMonth]}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0"
            onClick={handleNextMonth}
            aria-label="下个月"
          >
            ›
          </Button>
        </div>

        {/* ===== 日历网格 ===== */}
        <div className="mb-1.5">
          {/* 星期表头 */}
          <div className="mb-0.5 grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground">
            {WEEK_LABELS.map((w) => (
              <div key={w} className="py-0.5">
                {w}
              </div>
            ))}
          </div>
          {/* 日期格子
              v2.17.1：aspect-square → h-6（每格从 ~34px 降到 24px，6 行省 ~60px，
              避免向下弹出时底部按钮被屏幕边缘遮挡） */}
          <div className="grid grid-cols-7 gap-1">
            {days.map((cell, idx) => {
              if (cell.day === null) {
                return <div key={idx} className="h-6" />;
              }
              const cellYmd = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(cell.day).padStart(2, "0")}`;
              const isToday = cellYmd === todayYmd;
              const isSelected = cellYmd === draftYmd;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectDay(cell.day!)}
                  className={cn(
                    "h-6 rounded text-[11px] leading-6 transition-colors",
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : isToday
                      ? "border border-primary/40 text-primary hover:bg-primary/10"
                      : "hover:bg-secondary",
                  )}
                  data-testid={testId ? `${testId}-day-${cell.day}` : undefined}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>

        {/* ===== 时分选择 ===== */}
        <div className="mb-1.5 flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground">时间</span>
          <select
            value={draft?.getHours() ?? ""}
            onChange={(e) => handleSetTime(Number(e.target.value), draft?.getMinutes() ?? 0)}
            className="h-6 flex-1 rounded border border-input bg-background px-1.5 text-xs"
            data-testid={testId ? `${testId}-hour` : undefined}
          >
            <option value="">时</option>
            {HOUR_OPTIONS.map((h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, "0")}
              </option>
            ))}
          </select>
          <span>:</span>
          <select
            value={draft?.getMinutes() ?? ""}
            onChange={(e) => handleSetTime(draft?.getHours() ?? 0, Number(e.target.value))}
            className="h-6 flex-1 rounded border border-input bg-background px-1.5 text-xs"
            data-testid={testId ? `${testId}-minute` : undefined}
          >
            <option value="">分</option>
            {MINUTE_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {String(m).padStart(2, "0")}
              </option>
            ))}
          </select>
        </div>

        {/* v2.17.0 / 阶段 35：滴答清单式半点/整点快选（基于"现在时间"递推 6 个） */}
        <div className="mb-1.5">
          <div className="mb-0.5 text-[10px] text-muted-foreground">快选时间</div>
          <div className="grid grid-cols-3 gap-1">
            {quickOptions.map((opt, idx) => {
              const hh = String(opt.getHours()).padStart(2, "0");
              const mm = String(opt.getMinutes()).padStart(2, "0");
              const isToday = dateToYmd(opt) === todayYmd;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleQuickPick(opt)}
                  className="h-6 rounded text-[11px] leading-6 tabular-nums hover:bg-secondary"
                  data-testid={testId ? `${testId}-quick-${idx}` : undefined}
                >
                  {isToday ? "" : "次日 "}{hh}:{mm}
                </button>
              );
            })}
          </div>
        </div>

        {/* ===== 快捷按钮（现在 / 今天 9:00 / 明天 9:00） ===== */}
        <div className="mb-1.5 flex flex-wrap gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-5 flex-1 text-[10px]"
            onClick={handleQuickNow}
          >
            现在
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-5 flex-1 text-[10px]"
            onClick={handleQuickToday}
          >
            今天 9:00
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-5 flex-1 text-[10px]"
            onClick={handleQuickTomorrow}
          >
            明天 9:00
          </Button>
        </div>

        {/* ===== 底部按钮 ===== */}
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 text-xs"
            onClick={handleClear}
          >
            清除
          </Button>
          <div className="ml-auto flex gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-6 text-xs"
              onClick={() => setOpen(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-6 text-xs"
              onClick={handleConfirm}
              disabled={!draft}
              data-testid={testId ? `${testId}-confirm` : undefined}
            >
              确定
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
