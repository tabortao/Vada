// useAutoGenerateReport 端到端测试（T-1030 / v2.5.0 hotfix）
//
// 验证完整流程：
// 1. `report_aggregate` IPC 被调用（拉原始数据）
// 2. `aggregateToValues` 正确扁平化（中文 key → 标量值）
// 3. `report_render` IPC 被调用，传入的 values 是 Record<string, string|number|boolean|null>，
//    而**不是**原始 ReportAggregate（避免后端 Map<key, Value> 替换时找不到占位符）
//
// 这个测试对应用户反馈"AI 自动生成失败"——根因是 v2.4.0 时直接把 ReportAggregate 当 values
// 传给后端，模板里是中文 key（{{报告周期}}），传过去的却是英文字段名（report_type /
// completed_tasks），完全匹配不上；Vec 字段还会被序列化为巨型 JSON 字符串。

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAutoGenerateReport } from "../useReports";
import type { ReportAggregate, Report } from "@/types/report";

const mockCall = vi.fn();

vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

const SAMPLE_AGGREGATE: ReportAggregate = {
  period_start: "2026-07-06",
  period_end: "2026-07-12",
  report_type: "weekly",
  report_type_label: "周报",
  report_period: "2026-W28",
  generated_at: "2026-07-12T10:00:00Z",
  author: "我",
  completed_tasks: [
    {
      id: "t1",
      title: "完成 A",
      project_id: null,
      project_name: null,
      status: "done",
      priority: "high",
      due_date: null,
      completed_at: "2026-07-08T10:00:00Z",
    },
  ],
  in_progress_tasks: [],
  new_tasks: [],
  overdue_tasks: [],
  next_plan_tasks: [],
  task_total: 1,
  task_completed: 1,
  completion_rate: 100.0,
  focus_total_minutes: 60,
  focus_session_count: 2,
  focus_avg_minutes: 30.0,
  energy_avg: 7.0,
  energy_max_day: "2026-07-08",
  energy_min_day: "2026-07-06",
  project: null,
  // v2.5.2 / T-1033：项目集（全局模式返回所有 active 项目）
  projects: [],
  contract_amount: 0.0,
  received_amount: 0.0,
  pending_amount: 0.0,
  received_rate: 0.0,
};

const SAMPLE_REPORT: Report = {
  id: "r1",
  project_id: null,
  report_type: "weekly",
  period_start: "2026-07-06",
  period_end: "2026-07-12",
  file_path: "D:/VadaData/reports/r1.md",
  file_size: 256,
  title: null,
  ai_polished: 0,
  generated_at: "2026-07-12T10:00:00Z",
  updated_at: null,
  status: "draft",
};

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe("useAutoGenerateReport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("aggregate → flatten → render 三步走完成", async () => {
    mockCall.mockImplementation((cmd: string) => {
      if (cmd === "report_aggregate") return Promise.resolve(SAMPLE_AGGREGATE);
      if (cmd === "report_render") return Promise.resolve(SAMPLE_REPORT);
      return Promise.reject(new Error(`unexpected cmd: ${cmd}`));
    });

    const { result } = renderHook(() => useAutoGenerateReport(), {
      wrapper: makeWrapper(),
    });

    const template = "# 周报（{{报告周期}}）\n完成率 {{完成率}}";
    let report: Report | undefined;
    await act(async () => {
      report = await result.current.run({
        input: {
          project_id: null,
          report_type: "weekly",
          period_start: "2026-07-06",
          period_end: "2026-07-12",
        },
        template,
      });
    });

    expect(report).toEqual(SAMPLE_REPORT);

    // 验证 IPC 调用顺序
    expect(mockCall).toHaveBeenCalledTimes(2);
    expect(mockCall.mock.calls[0][0]).toBe("report_aggregate");
    expect(mockCall.mock.calls[1][0]).toBe("report_render");

    // 验证 render 入参的 values 是扁平化的中文 key
    const renderArg = mockCall.mock.calls[1][1] as { input: { values: Record<string, string | number | boolean | null> } };
    const values = renderArg.input.values;
    expect(values["报告周期"]).toBe("2026-W28");
    expect(values["报告类型"]).toBe("周报");
    expect(values["生成日期"]).toBe("2026-07-12T10:00:00Z");
    expect(values["作者"]).toBe("我");
    expect(values["总任务数"]).toBe(1);
    expect(values["完成任务数"]).toBe(1);
    expect(values["完成率"]).toBe("100.0%");
    expect(values["专注总时长"]).toBe("60 分钟");
    expect(values["能量均值"]).toBe("7.0");
    expect(values["本周完成任务列表"]).toContain("完成 A");
    // Vec 字段不能直接是 JSON 字符串
    expect(typeof values["本周完成任务列表"]).toBe("string");
  });

  it("render 入参不含原始 ReportAggregate 英文字段名", async () => {
    mockCall.mockImplementation((cmd: string) => {
      if (cmd === "report_aggregate") return Promise.resolve(SAMPLE_AGGREGATE);
      if (cmd === "report_render") return Promise.resolve(SAMPLE_REPORT);
      return Promise.reject(new Error(`unexpected cmd: ${cmd}`));
    });

    const { result } = renderHook(() => useAutoGenerateReport(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await result.current.run({
        input: {
          project_id: null,
          report_type: "weekly",
          period_start: "2026-07-06",
          period_end: "2026-07-12",
        },
        template: "# T",
      });
    });

    const renderArg = mockCall.mock.calls[1][1] as { input: { values: Record<string, unknown> } };
    const values = renderArg.input.values;
    // 关键回归断言：不能传 ReportAggregate 的英文字段名
    expect(values["report_type"]).toBeUndefined();
    expect(values["report_type_label"]).toBeUndefined();
    expect(values["completed_tasks"]).toBeUndefined();
    expect(values["in_progress_tasks"]).toBeUndefined();
    expect(values["focus_total_minutes"]).toBeUndefined();
  });

  it("aggregate 失败时把错误透传给调用方（不静默吞掉）", async () => {
    mockCall.mockImplementation((cmd: string) => {
      if (cmd === "report_aggregate") {
        return Promise.reject(new Error("数据库连接失败"));
      }
      return Promise.reject(new Error("unexpected"));
    });

    const { result } = renderHook(() => useAutoGenerateReport(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await expect(
        result.current.run({
          input: {
            project_id: null,
            report_type: "weekly",
            period_start: "2026-07-06",
            period_end: "2026-07-12",
          },
          template: "# T",
        }),
      ).rejects.toThrow("数据库连接失败");
    });
  });

  it("render 失败时同样透传错误（aggregate 成功后 render 失败）", async () => {
    mockCall.mockImplementation((cmd: string) => {
      if (cmd === "report_aggregate") return Promise.resolve(SAMPLE_AGGREGATE);
      if (cmd === "report_render") {
        return Promise.reject(new Error("磁盘写入失败"));
      }
      return Promise.reject(new Error("unexpected"));
    });

    const { result } = renderHook(() => useAutoGenerateReport(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await expect(
        result.current.run({
          input: {
            project_id: null,
            report_type: "weekly",
            period_start: "2026-07-06",
            period_end: "2026-07-12",
          },
          template: "# T",
        }),
      ).rejects.toThrow("磁盘写入失败");
    });
  });

  it("成功路径上 invalidate ['reports', 'list'] 和 ['reports', 'stats']", async () => {
    mockCall.mockImplementation((cmd: string) => {
      if (cmd === "report_aggregate") return Promise.resolve(SAMPLE_AGGREGATE);
      if (cmd === "report_render") return Promise.resolve(SAMPLE_REPORT);
      return Promise.reject(new Error("unexpected"));
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");
    const setDataSpy = vi.spyOn(qc, "setQueryData");

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useAutoGenerateReport(), { wrapper });

    await act(async () => {
      await result.current.run({
        input: {
          project_id: null,
          report_type: "weekly",
          period_start: "2026-07-06",
          period_end: "2026-07-12",
        },
        template: "# T",
      });
    });

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["reports", "list"],
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["reports", "stats"],
    });
    // 把生成的 report 缓存到 ["reports", "get", report.id]
    expect(setDataSpy).toHaveBeenCalledWith(["reports", "get", SAMPLE_REPORT.id], SAMPLE_REPORT);
  });
});
