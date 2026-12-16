import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PaymentSection } from "../PaymentSection";
import type { PaymentNode, PaymentSummary } from "@/types/payment";

const mockSummary = vi.fn();
const mockList = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockMarkReceived = vi.fn();

vi.mock("@/hooks/usePayments", () => ({
  useCreatePayment: () => ({ mutateAsync: mockCreate, isPending: false }),
  useUpdatePayment: () => ({ mutateAsync: mockUpdate, isPending: false }),
  useDeletePayment: () => ({ mutate: mockDelete, isPending: false }),
  useMarkReceived: () => ({ mutateAsync: mockMarkReceived, isPending: false }),
  usePaymentList: (filter: { project_id?: string }) => ({
    data: mockList(filter),
    isLoading: false,
  }),
  usePaymentSummary: (projectId: string) => ({
    data: mockSummary(projectId),
  }),
}));

vi.mock("@/hooks/useDialogState", () => ({
  useDialogState: () => {
    // 简易 mock：返回 isOpen=false + open/setOpen 函数
    return {
      isOpen: false,
      setOpen: vi.fn(),
      open: vi.fn(),
      close: vi.fn(),
    };
  },
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

const sampleSummary: PaymentSummary = {
  total_amount: 10000,
  received_amount: 6000,
  remaining_amount: 4000,
  received_rate: 60,
  node_count: 2,
  received_count: 1,
  overdue_count: 0,
};

const sampleNodes: PaymentNode[] = [
  {
    id: "n1",
    project_id: "p1",
    node_name: "首付款",
    amount: 6000,
    expected_date: "2026-01-01",
    actual_date: "2026-01-05",
    actual_amount: 6000,
    status: "received",
    notes: null,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "n2",
    project_id: "p1",
    node_name: "尾款",
    amount: 4000,
    expected_date: "2026-12-01",
    actual_date: null,
    actual_amount: null,
    status: "pending",
    notes: "最后一期",
    created_at: "2026-01-01T00:00:00Z",
  },
];

beforeEach(() => {
  mockSummary.mockReset();
  mockList.mockReset();
  mockCreate.mockReset();
  mockUpdate.mockReset();
  mockDelete.mockReset();
  mockMarkReceived.mockReset();
  // 默认成功
  mockCreate.mockResolvedValue({});
  mockUpdate.mockResolvedValue({});
  mockMarkReceived.mockResolvedValue({});
});

describe("PaymentSection", () => {
  it("renders summary and node list", () => {
    mockSummary.mockReturnValue(sampleSummary);
    mockList.mockReturnValue(sampleNodes);
    render(wrap(<PaymentSection projectId="p1" />));
    expect(screen.getByTestId("payment-section")).toBeInTheDocument();
    expect(screen.getByTestId("payment-summary")).toBeInTheDocument();
    expect(screen.getAllByTestId("payment-item")).toHaveLength(2);
    expect(screen.getByText("首付款")).toBeInTheDocument();
    expect(screen.getByText("尾款")).toBeInTheDocument();
    expect(screen.getByText("60.0%")).toBeInTheDocument();
  });

  it("renders empty state when no nodes", () => {
    mockSummary.mockReturnValue({ ...sampleSummary, total_amount: 0, node_count: 0 });
    mockList.mockReturnValue([]);
    render(wrap(<PaymentSection projectId="p1" />));
    expect(screen.getByTestId("payment-empty")).toBeInTheDocument();
  });

  it("shows overdue count warning", () => {
    mockSummary.mockReturnValue({ ...sampleSummary, overdue_count: 2 });
    mockList.mockReturnValue(sampleNodes);
    render(wrap(<PaymentSection projectId="p1" />));
    expect(screen.getByText(/2 个节点逾期/)).toBeInTheDocument();
  });

  it("clicking mark-received triggers mutation", () => {
    mockSummary.mockReturnValue(sampleSummary);
    mockList.mockReturnValue(sampleNodes);
    render(wrap(<PaymentSection projectId="p1" />));
    // 找到 "尾款" 行的 mark-received 按钮
    const items = screen.getAllByTestId("payment-item");
    const tailRow = items[1];
    const markBtn = tailRow.querySelector(
      '[data-testid="payment-mark-received"]'
    ) as HTMLElement;
    fireEvent.click(markBtn);
    expect(mockMarkReceived).toHaveBeenCalledWith(
      expect.objectContaining({ id: "n2", actual_amount: 4000 })
    );
  });

  it("does not show mark-received button for received nodes", () => {
    mockSummary.mockReturnValue(sampleSummary);
    mockList.mockReturnValue(sampleNodes);
    render(wrap(<PaymentSection projectId="p1" />));
    const items = screen.getAllByTestId("payment-item");
    const firstRow = items[0];
    expect(
      firstRow.querySelector('[data-testid="payment-mark-received"]')
    ).toBeNull();
  });

  it("v2.37.1：四张财务统计卡风格统一（不再有绿色/红色高亮外圈）", () => {
    mockSummary.mockReturnValue(sampleSummary);
    mockList.mockReturnValue(sampleNodes);
    render(wrap(<PaymentSection projectId="p1" />));
    const summary = screen.getByTestId("payment-summary");
    expect(summary.innerHTML).not.toContain("ring-green");
    expect(summary.innerHTML).not.toContain("ring-destructive");
    expect(summary.innerHTML).not.toContain("text-green");
  });
});
