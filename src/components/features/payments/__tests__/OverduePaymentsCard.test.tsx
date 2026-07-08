import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { OverduePaymentsCard } from "../OverduePaymentsCard";
import type { OverduePayments } from "@/types/payment";

const mockOverdue = vi.fn();

vi.mock("@/hooks/usePayments", () => ({
  useOverduePayments: (limit: number) => ({ data: mockOverdue(limit) }),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

const sample: OverduePayments = {
  overdue_count: 2,
  overdue_amount: 15000,
  nodes: [
    {
      id: "n1",
      project_id: "p1",
      node_name: "尾款 A",
      amount: 8000,
      expected_date: "2025-12-01",
      actual_date: null,
      actual_amount: null,
      status: "overdue",
      notes: null,
      created_at: "2025-12-01T00:00:00Z",
    },
    {
      id: "n2",
      project_id: "p2",
      node_name: "阶段款 B",
      amount: 7000,
      expected_date: "2026-01-15",
      actual_date: null,
      actual_amount: null,
      status: "overdue",
      notes: null,
      created_at: "2026-01-15T00:00:00Z",
    },
  ],
};

describe("OverduePaymentsCard", () => {
  it("renders empty state when no overdue", () => {
    mockOverdue.mockReturnValue({ overdue_count: 0, overdue_amount: 0, nodes: [] });
    render(wrap(<OverduePaymentsCard />));
    expect(screen.getByTestId("overdue-payments-empty")).toBeInTheDocument();
  });

  it("renders overdue count and items", () => {
    mockOverdue.mockReturnValue(sample);
    render(wrap(<OverduePaymentsCard />));
    expect(screen.getByTestId("overdue-payments-card")).toBeInTheDocument();
    expect(screen.getByTestId("overdue-payments-list")).toBeInTheDocument();
    expect(screen.getAllByTestId("overdue-payment-item")).toHaveLength(2);
    expect(screen.getByText(/2 个节点/)).toBeInTheDocument();
  });

  it("navigates to project on click", () => {
    mockOverdue.mockReturnValue(sample);
    render(wrap(<OverduePaymentsCard />));
    const link = screen.getAllByTestId("overdue-payment-item")[0];
    expect(link.getAttribute("href")).toBe("/projects/p1");
  });

  it("falls back to undefined when data is null", () => {
    mockOverdue.mockReturnValue(undefined);
    render(wrap(<OverduePaymentsCard />));
    expect(screen.getByTestId("overdue-payments-empty")).toBeInTheDocument();
  });
});
