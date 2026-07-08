import { useMemo, useState } from "react";

import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ReportEditor } from "@/components/features/reports/ReportEditor";
import { ReportList } from "@/components/features/reports/ReportList";
import { ReportPreview } from "@/components/features/reports/ReportPreview";
import { FileText, Sparkles, X } from "lucide-react";
import {
  useReportList,
  useReportPlaceholders,
  useReportStats,
} from "@/hooks/useReports";
import {
  REPORT_TYPE_LABELS,
  type Report,
  type ReportType,
} from "@/types/report";
import { reportPeriodRange } from "@/lib/report";

const REPORT_TYPES: ReportType[] = ["weekly", "monthly", "yearly", "adhoc"];

/** 报告中心：周 / 月 / 年 / 临时 四档切换 + 历史列表 */
export function Reports() {
  const [activeType, setActiveType] = useState<ReportType>("weekly");
  const [previewReport, setPreviewReport] = useState<Report | null>(null);
  const { data: list = [] } = useReportList({ report_type: activeType, limit: 20 });
  const { data: stats } = useReportStats();
  const { data: placeholders = [] } = useReportPlaceholders();

  const periodRange = useMemo(() => reportPeriodRange(activeType), [activeType]);

  return (
    <>
      <TopBar
        title="报告中心"
        subtitle="周 / 月 / 年 / 临时报告 + AI 润色"
        right={
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <FileText className="h-3 w-3" />
            {stats ? (
              <>
                <Badge variant="secondary" className="text-[10px]">
                  共 {stats.total} 份
                </Badge>
                {Object.entries(stats.by_type).map(([t, n]) => (
                  <Badge key={t} variant="outline" className="text-[10px]">
                    {REPORT_TYPE_LABELS[t] ?? t}: {n}
                  </Badge>
                ))}
              </>
            ) : null}
          </div>
        }
      />
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-7xl space-y-4 p-6">
          <Tabs
            value={activeType}
            onValueChange={(v) => {
              setActiveType(v as ReportType);
              setPreviewReport(null);
            }}
          >
            <TabsList>
              {REPORT_TYPES.map((t) => (
                <TabsTrigger key={t} value={t} data-testid={`report-tab-${t}`}>
                  {REPORT_TYPE_LABELS[t]}
                </TabsTrigger>
              ))}
            </TabsList>
            {REPORT_TYPES.map((t) => (
              <TabsContent key={t} value={t} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="lg:col-span-2">
                    <ReportEditor
                      reportType={t}
                      periodStart={periodRange.start}
                      periodEnd={periodRange.end}
                      placeholders={placeholders}
                      defaultTemplate={defaultTemplateFor(t)}
                      title={`${REPORT_TYPE_LABELS[t]}（${periodRange.start} ~ ${periodRange.end}）`}
                    />
                  </div>
                  <div className="space-y-2">
                    <h3 className="flex items-center gap-1.5 px-1 text-xs font-medium">
                      <Sparkles className="h-3 w-3" />
                      历史{REPORT_TYPE_LABELS[t]}
                    </h3>
                    <ReportList reports={list} onSelect={setPreviewReport} />
                  </div>
                </div>
                {previewReport && (
                  <Card data-testid="preview-modal">
                    <CardContent className="space-y-2 p-4">
                      <div className="flex items-center justify-between">
                        <h3 className="flex items-center gap-1.5 text-sm font-medium">
                          <FileText className="h-4 w-4" />
                          预览：{REPORT_TYPE_LABELS[previewReport.report_type] ?? previewReport.report_type}{" "}
                          <span className="text-xs text-muted-foreground">
                            （{previewReport.period_start} ~ {previewReport.period_end}）
                          </span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => setPreviewReport(null)}
                          className="rounded-md p-1 hover:bg-accent"
                          aria-label="关闭预览"
                          data-testid="close-preview"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <ReportPreview content={previewReport.content_md ?? ""} />
                    </CardContent>
                  </Card>
                )}
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </ScrollArea>
    </>
  );
}

/** 报告类型的默认模板 */
function defaultTemplateFor(type: ReportType): string {
  switch (type) {
    case "weekly":
      return `# 周报（{{报告周期}}）

> 生成日期：{{生成日期}}
> 作者：{{作者}}

## 本周完成

{{本周完成任务列表}}

## 进行中

{{进行中任务列表}}

## 数据

- 完成任务：{{完成任务数}} / {{总任务数}}（{{完成率}}）
- 专注总时长：{{专注总时长}}
- 平均能量：{{能量均值}}

## 下周计划

{{下周计划列表}}

## 需协调

{{需协调事项}}
`;
    case "monthly":
      return `# 月报（{{报告周期}}）

> 生成日期：{{生成日期}}

## 本月完成

{{本周完成任务列表}}

## 数据

- 完成任务：{{完成任务数}} / {{总任务数}}（{{完成率}}）
- 专注总时长：{{专注总时长}}
- 平均能量：{{能量均值}}

## 项目状态

{{项目名称}} · {{项目阶段}} · 完成率 {{项目完成率}}%

## 收款

合同金额 {{合同金额}} · 已收款 {{已收款}} · 待收款 {{待收款}}（收款率 {{收款率}}）

## 下月计划

{{下周计划列表}}
`;
    case "yearly":
      return `# 年报（{{报告周期}}）

> 生成日期：{{生成日期}}

## 全年数据

- 总任务：{{总任务数}}
- 完成：{{完成任务数}}（{{完成率}}）
- 专注总时长：{{专注总时长}}
- 平均能量：{{能量均值}}

## 项目集

{{项目名称}} · 完成率 {{项目完成率}}%

## 亮点

{{本周亮点}}

## 不足

{{遇到的问题}}

## 明年重点

{{下周重点}}
`;
    default:
      return `# 报告（{{报告周期}}）

> 生成日期：{{生成日期}}

## 内容

{{本周完成任务列表}}

## 数据

- 完成任务：{{完成任务数}} / {{总任务数}}
- 专注总时长：{{专注总时长}}
`;
  }
}
