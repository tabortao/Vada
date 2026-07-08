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
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("7.5")).toBeInTheDocument();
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
});
