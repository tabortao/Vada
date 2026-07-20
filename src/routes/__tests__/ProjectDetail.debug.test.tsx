/**
 * Debug 测试：检查 wrap 后 DOM 状态
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { ProjectDetail } from "../ProjectDetail";

vi.mock("@/hooks/useProjects", () => ({
  useProject: () => ({ data: { id: "p1", name: "Vada", type: "dev", phase: "doing", status: "active", notes: null, folder_path: "D:/VadaData/Vada", created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-07-01T00:00:00.000Z" }, isLoading: false }),
  useProjectProgress: () => ({ data: { total: 0, completed: 0, in_progress: 0, overdue: 0, completion_rate: 0 } }),
  useArchiveProject: () => ({ mutateAsync: vi.fn() }),
  useDeleteProject: () => ({ mutateAsync: vi.fn() }),
  useUpdateProject: () => ({ mutateAsync: vi.fn() }),
  useProjects: () => ({ data: [] }),
}));

vi.mock("@/hooks/useTasks", () => ({
  useTasks: () => ({ data: [], isLoading: false }),
  useCreateTask: () => ({ mutateAsync: vi.fn() }),
  useUpdateTask: () => ({ mutateAsync: vi.fn() }),
  useCompleteTask: () => ({ mutate: vi.fn() }),
  useDeleteTask: () => ({ mutate: vi.fn() }),
  useSetTaskStatus: () => ({ mutate: vi.fn() }),
}));

vi.mock("@/hooks/useTaskStatuses", () => ({
  useTaskStatusMap: () => new Map(),
  useTaskStatusOptions: () => [],
  useTaskStatuses: () => ({ data: [] }),
}));

describe("ProjectDetail debug", () => {
  it("renders with tab=notes", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter initialEntries={["/projects/p1?tab=notes"]}>
        <QueryClientProvider client={qc}>
          <Routes>
            <Route path="/projects/:id" element={<ProjectDetail />} />
          </Routes>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    // dump body html
    document.body.innerHTML.split("><").forEach((s) => {
      if (s.includes("备忘录") || s.includes("tab") || s.includes("Tab")) {
        // eslint-disable-next-line no-console
        console.log("FOUND:", s.slice(0, 200));
      }
    });
    // eslint-disable-next-line no-console
    console.log("ROLE TAB:", document.querySelectorAll('[role="tab"]').length);
    // eslint-disable-next-line no-console
    console.log("TRIGGERS:", document.querySelectorAll('button[role="tab"]').length);
    // eslint-disable-next-line no-console
    console.log("ALL ROLE:", Array.from(document.querySelectorAll("[role]")).map((e) => e.getAttribute("role")));
    expect(document.body).toBeTruthy();
  });
});
