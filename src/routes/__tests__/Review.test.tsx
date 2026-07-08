// Review 页面集成测试

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Review } from "@/routes/Review";

const mockList = vi.fn();
const mockByPeriod = vi.fn();
const mockAggregate = vi.fn();
const mockUpsert = vi.fn();
const mockDelete = vi.fn();

vi.mock("@/hooks/useReviews", () => ({
  useReviewList: (filter: unknown) => ({ data: mockList(filter) ?? [] }),
  useReviewByPeriod: () => ({ data: mockByPeriod() }),
  useReviewAggregate: () => ({ data: mockAggregate() }),
  useUpsertReview: () => ({ mutate: mockUpsert, isPending: false }),
  useDeleteReview: () => ({ mutate: mockDelete, isPending: false }),
}));

vi.mock("@/lib/tauri", () => ({
  call: vi.fn(),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <MemoryRouter>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </MemoryRouter>
  );
}

describe("Review page", () => {
  beforeEach(() => {
    mockList.mockReturnValue([]);
    mockByPeriod.mockReturnValue(null);
    mockAggregate.mockReturnValue({
      completed_tasks: 0,
      total_minutes: 0,
      energy_avg: 0,
    });
    mockUpsert.mockClear();
    mockDelete.mockClear();
  });

  it("renders title and all 4 review-type tabs", () => {
    render(wrap(<Review />));
    expect(screen.getByText("复盘中心")).toBeInTheDocument();
    expect(screen.getByTestId("review-tab-daily")).toBeInTheDocument();
    expect(screen.getByTestId("review-tab-weekly")).toBeInTheDocument();
    expect(screen.getByTestId("review-tab-monthly")).toBeInTheDocument();
    expect(screen.getByTestId("review-tab-yearly")).toBeInTheDocument();
  });

  it("switches to weekly tab and shows weekly review section", () => {
    render(wrap(<Review />));
    fireEvent.click(screen.getByTestId("review-tab-weekly"));
    expect(screen.getByTestId("daily-review-section")).toBeInTheDocument();
  });

  it("renders empty history when no records", () => {
    render(wrap(<Review />));
    expect(screen.getByTestId("review-history")).toBeInTheDocument();
    expect(screen.getByText("尚无复盘记录")).toBeInTheDocument();
  });

  it("renders history items when records exist", () => {
    mockList.mockReturnValue([
      {
        id: "r1",
        review_type: "daily",
        period_key: "2026-07-08",
        period_start: "2026-07-08",
        period_end: "2026-07-08",
        mood: "good",
        notes: "今天完成了核心任务",
        created_at: "2026-07-08T10:00:00Z",
      },
    ]);
    render(wrap(<Review />));
    expect(screen.getAllByTestId("review-history-item")).toHaveLength(1);
    expect(screen.getByText("今天完成了核心任务")).toBeInTheDocument();
  });

  it("highlights current period in history", () => {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const d = String(today.getDate()).padStart(2, "0");
    const todayKey = `${y}-${m}-${d}`;
    mockList.mockReturnValue([
      {
        id: "r1",
        review_type: "daily",
        period_key: todayKey,
        period_start: todayKey,
        period_end: todayKey,
        mood: null,
        notes: null,
        created_at: todayKey + "T08:00:00Z",
      },
    ]);
    render(wrap(<Review />));
    const items = screen.getAllByTestId("review-history-item");
    expect(items[0].className).toMatch(/border-primary\/50/);
  });
});
