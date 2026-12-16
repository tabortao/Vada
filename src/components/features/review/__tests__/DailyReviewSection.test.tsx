// DailyReviewSection 组件测试

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DailyReviewSection } from "@/components/features/review/DailyReviewSection";

// Mock hooks
const mockByPeriod = vi.fn();
const mockAggregate = vi.fn();
const mockUpsert = vi.fn();
const mockDelete = vi.fn();

vi.mock("@/hooks/useReviews", () => ({
  useReviewByPeriod: () => ({ data: mockByPeriod() }),
  useReviewAggregate: () => ({ data: mockAggregate() }),
  useUpsertReview: () => ({ mutate: mockUpsert, isPending: false }),
  useDeleteReview: () => ({ mutate: mockDelete, isPending: false }),
}));

// Mock lib/tauri
vi.mock("@/lib/tauri", () => ({
  call: vi.fn(),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

describe("DailyReviewSection", () => {
  beforeEach(() => {
    mockByPeriod.mockReturnValue(null);
    mockAggregate.mockReturnValue({
      completed_tasks: 3,
      total_minutes: 120,
      energy_avg: 7.5,
    });
    mockUpsert.mockClear();
    mockDelete.mockClear();
  });

  it("renders section title and stats", () => {
    render(wrap(<DailyReviewSection />));
    expect(screen.getByTestId("daily-review-section")).toBeInTheDocument();
    expect(screen.getByTestId("review-stats")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    // v2.40.0：>= 60 分钟智能格式化为小时
    expect(screen.getByText("2 小时")).toBeInTheDocument();
    expect(screen.getByText("7.5")).toBeInTheDocument();
  });

  it("v2.40.0：长周期专注分钟格式化为小时，Tooltip/title 保留精确分钟", () => {
    mockAggregate.mockReturnValue({
      completed_tasks: 12,
      total_minutes: 7049,
      energy_avg: 6.2,
    });
    render(wrap(<DailyReviewSection reviewType="yearly" periodKey="2026" />));
    const value = screen.getByTestId("review-focus-value");
    expect(value).toHaveTextContent("117.5 小时");
    const tip = value.closest("[title]");
    expect(tip?.getAttribute("title")).toContain("共 7,049 分钟");
  });

  it("v2.40.0：按日 / 周 / 月 / 年动态切换复盘笔记占位引导文案", () => {
    const { unmount: u1 } = render(wrap(<DailyReviewSection reviewType="daily" />));
    expect(screen.getByTestId("review-notes")).toHaveAttribute(
      "placeholder",
      expect.stringContaining("今天完成了哪些核心事项"),
    );
    u1();
    const { unmount: u2 } = render(wrap(<DailyReviewSection reviewType="weekly" />));
    expect(screen.getByTestId("review-notes")).toHaveAttribute(
      "placeholder",
      expect.stringContaining("本周推进了哪些关键成果"),
    );
    u2();
    const { unmount: u3 } = render(wrap(<DailyReviewSection reviewType="monthly" />));
    expect(screen.getByTestId("review-notes")).toHaveAttribute(
      "placeholder",
      expect.stringContaining("本月最重要的里程碑与收获"),
    );
    u3();
    render(wrap(<DailyReviewSection reviewType="yearly" />));
    expect(screen.getByTestId("review-notes")).toHaveAttribute(
      "placeholder",
      expect.stringContaining("这一年的高光时刻与关键成长"),
    );
  });

  it("v2.40.0：套用结构模板填入 Markdown 小标题骨架", () => {
    render(wrap(<DailyReviewSection reviewType="weekly" />));
    fireEvent.click(screen.getByTestId("review-use-template"));
    const ta = screen.getByTestId("review-notes") as HTMLTextAreaElement;
    expect(ta.value).toContain("## 本周关键成果");
    expect(ta.value).toContain("## 下周核心目标");
  });

  it("v2.40.0：AI 润色按钮无笔记时禁用，AI 总结占位文案产品化", () => {
    render(wrap(<DailyReviewSection />));
    expect(screen.getByTestId("review-ai-generate")).toBeDisabled();
    expect(screen.getByTestId("review-ai-summary")).toHaveAttribute(
      "placeholder",
      expect.not.stringContaining("手动或调用 AI 后端"),
    );
    fireEvent.change(screen.getByTestId("review-notes"), {
      target: { value: "今天完成了核心任务" },
    });
    expect(screen.getByTestId("review-ai-generate")).not.toBeDisabled();
  });

  it("v2.40.0：底部保存状态随编辑变化", () => {
    render(wrap(<DailyReviewSection />));
    expect(screen.getByTestId("review-save-status")).toHaveTextContent("尚未保存");
    fireEvent.change(screen.getByTestId("review-notes"), {
      target: { value: "修改内容" },
    });
    expect(screen.getByTestId("review-save-status")).toHaveTextContent("有尚未保存的更改");
    fireEvent.click(screen.getByTestId("review-save"));
    expect(screen.getByTestId("review-save-status")).toHaveTextContent("尚未保存");
  });

  it("renders mood options", () => {
    render(wrap(<DailyReviewSection />));
    expect(screen.getByTestId("mood-options")).toBeInTheDocument();
    expect(screen.getByTestId("mood-great")).toBeInTheDocument();
    expect(screen.getByTestId("mood-low")).toBeInTheDocument();
  });

  it("allows editing notes", () => {
    render(wrap(<DailyReviewSection />));
    const ta = screen.getByTestId("review-notes") as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: "今天很充实" } });
    expect(ta.value).toBe("今天很充实");
  });

  it("selects mood on click", () => {
    render(wrap(<DailyReviewSection />));
    fireEvent.click(screen.getByTestId("mood-good"));
    // 二态切换：再点一次取消
    fireEvent.click(screen.getByTestId("mood-good"));
  });

  it("calls upsert with current state on save", () => {
    render(wrap(<DailyReviewSection />));
    fireEvent.change(screen.getByTestId("review-notes"), {
      target: { value: "完成 3 任务" },
    });
    fireEvent.click(screen.getByTestId("review-save"));
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    const arg = mockUpsert.mock.calls[0][0];
    expect(arg.notes).toBe("完成 3 任务");
    expect(arg.review_type).toBe("daily");
  });

  it("pre-fills from existing record", async () => {
    mockByPeriod.mockReturnValue({
      id: "r1",
      review_type: "daily",
      period_key: "2026-07-08",
      period_start: "2026-07-08",
      period_end: "2026-07-08",
      notes: "已有笔记",
      mood: "good",
      ai_summary: "AI 总结",
      completed_tasks: 5,
      total_minutes: 200,
      energy_avg: 8.0,
      created_at: "2026-07-08T10:00:00Z",
    });
    render(wrap(<DailyReviewSection periodKey="2026-07-08" />));
    await waitFor(() => {
      const ta = screen.getByTestId("review-notes") as HTMLTextAreaElement;
      expect(ta.value).toBe("已有笔记");
    });
    expect(screen.getByTestId("review-delete")).toBeInTheDocument();
  });

  it("hides delete when no existing record", () => {
    mockByPeriod.mockReturnValue(null);
    render(wrap(<DailyReviewSection />));
    expect(screen.queryByTestId("review-delete")).not.toBeInTheDocument();
  });

  // ---- T-3021 / v2.11.11：进入复盘页面时自动聚焦笔记输入框 ----

  it("T-3021：mount 后「复盘笔记」输入框自动获得焦点", async () => {
    render(wrap(<DailyReviewSection />));
    const ta = screen.getByTestId("review-notes") as HTMLTextAreaElement;
    await waitFor(() => {
      expect(document.activeElement).toBe(ta);
    });
  });

  it("T-3021：mount 时已有内容（pre-fill）→ 光标停在末尾（便于续写）", async () => {
    mockByPeriod.mockReturnValue({
      id: "r1",
      review_type: "daily",
      period_key: "2026-07-08",
      period_start: "2026-07-08",
      period_end: "2026-07-08",
      notes: "昨日已写了一半的笔记",
      mood: "good",
      ai_summary: "",
      completed_tasks: 5,
      total_minutes: 200,
      energy_avg: 8.0,
      created_at: "2026-07-08T10:00:00Z",
    });
    render(wrap(<DailyReviewSection periodKey="2026-07-08" />));
    // 等服务端数据同步进 state + setTimeout 0 触发 focus
    await waitFor(() => {
      const ta = screen.getByTestId("review-notes") as HTMLTextAreaElement;
      expect(document.activeElement).toBe(ta);
      // 光标在 value.length（即末尾）
      expect(ta.selectionStart).toBe(ta.value.length);
      expect(ta.selectionEnd).toBe(ta.value.length);
    });
  });
});
