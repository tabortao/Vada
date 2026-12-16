import { useMemo } from "react";

import { Calendar, ChevronDown } from "lucide-react";

import {
  adhocRange,
  monthOptions,
  weekOptions,
  yearOptions,
} from "@/lib/report";
import type { PeriodRangeOption, ReportType } from "@/types/report";

interface PeriodRangePickerProps {
  /** 报告类型（决定 UI） */
  reportType: ReportType;
  /** 当前选中的范围 */
  value: { start: string; end: string } | null;
  /** 选中变化时回调 */
  onChange: (range: { start: string; end: string; key?: string } | null) => void;
  /** 报告类型切换时（外部会主动传） */
  onTypeChange?: () => void;
}

/**
 * 时间范围选择器（v2.4.0 / T-1027）
 *
 * - weekly：下拉选 ISO 周（最近 12 周）
 * - monthly：下拉选月份（最近 12 月）
 * - yearly：下拉选年份（当前年 ±3）
 * - adhoc：两个 `<input type="date">` + 校验 start <= end
 *
 * 数据来自 `lib/report.ts` 的 `weekOptions/monthOptions/yearOptions/adhocRange`。
 */
export function PeriodRangePicker({
  reportType,
  value,
  onChange,
}: PeriodRangePickerProps) {
  if (reportType === "adhoc") {
    return <AdhocPicker value={value} onChange={onChange} />;
  }
  return (
    <SelectPicker
      reportType={reportType}
      options={
        reportType === "weekly"
          ? weekOptions()
          : reportType === "monthly"
            ? monthOptions()
            : yearOptions()
      }
      value={value}
      onChange={onChange}
    />
  );
}

/** 通用下拉选择（weekly / monthly / yearly） */
function SelectPicker({
  reportType,
  options,
  value,
  onChange,
}: {
  reportType: ReportType;
  options: PeriodRangeOption[];
  value: { start: string; end: string } | null;
  onChange: (range: { start: string; end: string; key?: string } | null) => void;
}) {
  // 默认选第一个（最近的）
  const selectedKey = useMemo(() => {
    if (value) {
      const match = options.find(
        (o) => o.start === value.start && o.end === value.end,
      );
      if (match) return match.key;
    }
    return options[0]?.key ?? "";
  }, [value, options]);

  return (
    <div
      className="flex items-center gap-1.5 tabular-nums"
      data-testid="period-range-picker"
      data-report-type={reportType}
    >
      <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
      <div className="relative">
        <select
          className="h-7 appearance-none rounded-md border bg-background pl-2 pr-7 text-[11px] focus:outline-none focus:ring-1 focus:ring-primary"
          value={selectedKey}
          onChange={(e) => {
            const opt = options.find((o) => o.key === e.target.value);
            if (opt) onChange({ start: opt.start, end: opt.end, key: opt.key });
          }}
          data-testid={`period-select-${reportType}`}
          aria-label="选择时间范围"
        >
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
      </div>
    </div>
  );
}

/** 临时报告：起止日期 */
function AdhocPicker({
  value,
  onChange,
}: {
  value: { start: string; end: string } | null;
  onChange: (range: { start: string; end: string; key?: string } | null) => void;
}) {
  return (
    <div
      className="flex items-center gap-1.5 tabular-nums"
      data-testid="period-range-picker"
      data-report-type="adhoc"
    >
      <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
      <input
        type="date"
        className="h-7 rounded-md border bg-background px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-primary"
        value={value?.start ?? ""}
        onChange={(e) => {
          const next = adhocRange(e.target.value, value?.end);
          onChange(next);
        }}
        data-testid="adhoc-start"
        aria-label="起始日期"
      />
      <span className="text-[10px] text-muted-foreground">至</span>
      <input
        type="date"
        className="h-7 rounded-md border bg-background px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-primary"
        value={value?.end ?? ""}
        min={value?.start ?? undefined}
        onChange={(e) => {
          const next = adhocRange(value?.start, e.target.value);
          onChange(next);
        }}
        data-testid="adhoc-end"
        aria-label="结束日期"
      />
    </div>
  );
}
