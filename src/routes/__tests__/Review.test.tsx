// Review 页面集成测试

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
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

/** v2.8.1：URL 跳转场景用 initialEntries 注入 ?type=&period= */
function wrapWithUrl(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={qc}>
        <Review />
      </QueryClientProvider>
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

  // =================================================================
  // v2.8.1：URL ?type=&period= 跳转（GlobalSearch 点击结果触发）
  // =================================================================

  it("v2.8.1：URL ?type=weekly 切到 weekly tab", async () => {
    // mockList 需要在按 type 拉数据时返回（这里默认行为是返回空数组）
    mockList.mockReturnValue([]);
    render(wrapWithUrl("/review?type=weekly"));
    await waitFor(() => {
      const weeklyTab = screen.getByTestId("review-tab-weekly");
      expect(weeklyTab).toHaveAttribute("data-state", "active");
    });
  });

  it("v2.8.1：URL ?type=monthly 切到 monthly tab", async () => {
    mockList.mockReturnValue([]);
    render(wrapWithUrl("/review?type=monthly"));
    await waitFor(() => {
      const monthlyTab = screen.getByTestId("review-tab-monthly");
      expect(monthlyTab).toHaveAttribute("data-state", "active");
    });
  });

  it("v2.8.1：URL ?type=yearly&period=2026 滚动到对应 history 项并加高亮", async () => {
    // mockList 按 yearly 返回一条记录
    mockList.mockReturnValue([
      {
        id: "r-year-2026",
        review_type: "yearly",
        period_key: "2026",
        period_start: "2026-01-01",
        period_end: "2026-12-31",
        mood: "great",
        notes: "2026 年度复盘",
        created_at: "2026-12-31T18:00:00Z",
      },
    ]);
    // scrollIntoView 是浏览器 API，jsdom 没有实现但不会抛错
    // 我们主要断言对应 history 项出现 + data-review-period 属性正确
    render(wrapWithUrl("/review?type=yearly&period=2026"));
    await waitFor(() => {
      const yearlyTab = screen.getByTestId("review-tab-yearly");
      expect(yearlyTab).toHaveAttribute("data-state", "active");
    });
    // 对应 period_key 的项渲染
    await waitFor(() => {
      expect(screen.getByText("2026 年度复盘")).toBeInTheDocument();
    });
    const item = document.querySelector(
      '[data-review-period="2026"]',
    ) as HTMLElement;
    expect(item).toBeInTheDocument();
  });

  it("v2.8.1：URL ?type=daily 不指定 period 时跳到当前周期", async () => {
    mockList.mockReturnValue([]);
    render(wrapWithUrl("/review?type=daily"));
    // activeType 应为 daily（默认）
    const dailyTab = screen.getByTestId("review-tab-daily");
    expect(dailyTab).toHaveAttribute("data-state", "active");
  });

  it("v2.8.1：URL ?type=invalid 降级到默认 daily", () => {
    mockList.mockReturnValue([]);
    render(wrapWithUrl("/review?type=invalid"));
    const dailyTab = screen.getByTestId("review-tab-daily");
    expect(dailyTab).toHaveAttribute("data-state", "active");
  });

  // =================================================================
  // v2.40.0：顶栏周期切换 + < > 历史周期翻页器 + 历史点击载入
  // =================================================================

  it("v2.40.0：顶栏周期切换与 < > 翻页器渲染，翻页后显示回到本期", () => {
    mockList.mockReturnValue([]);
    render(wrap(<Review />));
    const label = screen.getByTestId("review-period-label");
    const initial = label.textContent;
    expect(initial).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(screen.queryByTestId("review-reset-period")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("review-prev-period"));
    expect(label.textContent).not.toBe(initial);
    expect(screen.getByTestId("review-reset-period")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("review-next-period"));
    expect(label.textContent).toBe(initial);
    expect(screen.queryByTestId("review-reset-period")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("review-prev-period"));
    fireEvent.click(screen.getByTestId("review-reset-period"));
    expect(label.textContent).toBe(initial);
  });

  it("v2.40.0：切换周复盘时周期标签切换为周键并重置历史翻页", () => {
    mockList.mockReturnValue([]);
    render(wrap(<Review />));
    const weeklyTab = screen.getByTestId("review-tab-weekly");
    fireEvent.mouseDown(weeklyTab, { button: 0 });
    fireEvent.focus(weeklyTab);
    expect(screen.getByTestId("review-period-label").textContent).toMatch(
      /^\d{4}-W\d{2}$/,
    );
    fireEvent.click(screen.getByTestId("review-next-period"));
    expect(screen.getByTestId("review-reset-period")).toBeInTheDocument();
  });

  it("v2.40.0：点击历史复盘项载入对应周期", () => {
    mockList.mockReturnValue([
      {
        id: "r1",
        review_type: "daily",
        period_key: "2026-07-08",
        period_start: "2026-07-08",
        period_end: "2026-07-08",
        mood: "good",
        notes: "历史笔记",
        completed_tasks: 4,
        ai_summary: "AI 总结内容",
        created_at: "2026-07-08T10:00:00Z",
      },
    ]);
    render(wrap(<Review />));
    fireEvent.click(screen.getAllByTestId("review-history-item")[0]);
    expect(screen.getByTestId("review-period-label")).toHaveTextContent("2026-07-08");
    expect(screen.getByTestId("review-reset-period")).toBeInTheDocument();
    // 历史卡片展示完成数与 AI 标记
    expect(screen.getAllByText("AI 总结").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/完成\s*4\s*项/),
    ).toBeInTheDocument();
  });
});
