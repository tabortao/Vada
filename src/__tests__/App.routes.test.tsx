/**
 * App 路由层集成测试（v2.4.0 hotfix）
 *
 * 目的：防御 T-1027 复现的"侧栏入口存在但 App.tsx Routes 缺少对应 Route，被 * 通配符重定向到工作台"类 bug。
 * 之前 v2.4.0 上线时：`PrimaryNav.tsx` 含 `/reports` 链接，但 `App.tsx` `<Routes>` 未注册，
 * 导致 `*` 通配 fallback 触发 `<Navigate to="/" replace />` → 始终显示 Dashboard。
 * 这种 bug `pnpm tsc -b` / `pnpm test:run` 均不报（路由组件 import 在，单元测试也只测组件本身）。
 *
 * 方案：对 App.tsx Routes 中每条主导航路径 + 兜底路径，渲染一次 MemoryRouter 路由并断言
 *       期望的页面 testid 出现（或重定向到 /）。
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(() => Promise.resolve(() => {})),
}));

vi.mock("@tanstack/react-query", async () => {
  const actual = await vi.importActual<typeof import("@tanstack/react-query")>(
    "@tanstack/react-query",
  );
  return {
    ...actual,
    useQueryClient: () => ({
      invalidateQueries: vi.fn(),
    }),
  };
});

vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="app-shell">{children}</div>
  ),
}));

// Mock 所有页面组件：用可识别的 testid 替代
vi.mock("@/routes/Dashboard", () => ({
  Dashboard: () => <div data-testid="route-dashboard">Dashboard</div>,
}));
vi.mock("@/routes/Tasks", () => ({
  Tasks: () => <div data-testid="route-tasks">Tasks</div>,
}));
vi.mock("@/routes/Projects", () => ({
  Projects: () => <div data-testid="route-projects">Projects</div>,
}));
vi.mock("@/routes/ProjectDetail", () => ({
  ProjectDetail: () => <div data-testid="route-project-detail">ProjectDetail</div>,
}));
vi.mock("@/routes/Calendar", () => ({
  CalendarPage: () => <div data-testid="route-calendar">Calendar</div>,
}));
// v2.6.17：取消"资料库"路由（侧栏已移除 Library 项）
vi.mock("@/routes/Review", () => ({
  Review: () => <div data-testid="route-review">Review</div>,
}));
vi.mock("@/routes/Reports", () => ({
  Reports: () => <div data-testid="route-reports">Reports</div>,
}));
vi.mock("@/routes/Settings", () => ({
  Settings: () => <div data-testid="route-settings">Settings</div>,
}));
vi.mock("@/routes/FloatingBall", () => ({
  FloatingBall: () => <div data-testid="route-floating-ball">FloatingBall</div>,
}));
vi.mock("@/components/features/ai/AIAssistantPanelContent", () => ({
  AIAssistantPanelContent: () => null,
}));
vi.mock("@/components/features/tasks/TasksSecondaryPanel", () => ({
  TasksSecondaryPanel: () => null,
}));
vi.mock("@/components/features/projects/ProjectsSecondaryPanel", () => ({
  ProjectsSecondaryPanel: () => null,
}));
vi.mock("@/components/ui/ConfirmDialog", () => ({
  ConfirmHost: () => null,
}));

import App from "@/App";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe("App routes", () => {
  beforeEach(() => {
    // 每个用例独立
  });

  it("/ 渲染工作台（Dashboard）", async () => {
    renderAt("/");
    await waitFor(() => {
      expect(screen.getByTestId("route-dashboard")).toBeInTheDocument();
    });
  });

  it("/tasks 渲染任务台（Tasks）", async () => {
    renderAt("/tasks");
    await waitFor(() => {
      expect(screen.getByTestId("route-tasks")).toBeInTheDocument();
    });
  });

  it("/projects 渲染项目（Projects）", async () => {
    renderAt("/projects");
    await waitFor(() => {
      expect(screen.getByTestId("route-projects")).toBeInTheDocument();
    });
  });

  it("/projects/:id 渲染项目详情（ProjectDetail）", async () => {
    renderAt("/projects/p-123");
    await waitFor(() => {
      expect(screen.getByTestId("route-project-detail")).toBeInTheDocument();
    });
  });

  it("/calendar 渲染日历（Calendar）", async () => {
    renderAt("/calendar");
    await waitFor(() => {
      expect(screen.getByTestId("route-calendar")).toBeInTheDocument();
    });
  });

  // v2.6.17：取消 /library 路由
  it("v2.6.17：/library 不再渲染（被通配符重定向到工作台）", async () => {
    renderAt("/library");
    await waitFor(() => {
      // 资料库路由已被删除，访问 /library 命中 * 通配，Navigate 到 /
      expect(screen.getByTestId("route-dashboard")).toBeInTheDocument();
    });
    // 关键：route-library 不应被渲染
    expect(screen.queryByTestId("route-library")).not.toBeInTheDocument();
  });

  it("/review 渲染复盘（Review）", async () => {
    renderAt("/review");
    await waitFor(() => {
      expect(screen.getByTestId("route-review")).toBeInTheDocument();
    });
  });

  // v2.4.0 hotfix：必须存在该路由，否则 PrimaryNav「报告」链接会被 * 通配重定向到工作台
  it("/reports 渲染报告（Reports）—— 不重定向到工作台", async () => {
    renderAt("/reports");
    await waitFor(() => {
      expect(screen.getByTestId("route-reports")).toBeInTheDocument();
    });
    // 关键：不能渲染工作台
    expect(screen.queryByTestId("route-dashboard")).not.toBeInTheDocument();
  });

  it("/settings 渲染个人设置（Settings）", async () => {
    renderAt("/settings");
    await waitFor(() => {
      expect(screen.getByTestId("route-settings")).toBeInTheDocument();
    });
  });

  it("/ai 重定向到 / （Navigate to Dashboard）", async () => {
    renderAt("/ai");
    await waitFor(() => {
      expect(screen.getByTestId("route-dashboard")).toBeInTheDocument();
    });
  });

  it("/floating-ball 渲染悬浮球（FloatingBall，不走 AppShell）", async () => {
    renderAt("/floating-ball");
    await waitFor(() => {
      expect(screen.getByTestId("route-floating-ball")).toBeInTheDocument();
    });
  });

  it("未知路径 /nonexistent 重定向到 / （通配兜底）", async () => {
    renderAt("/nonexistent");
    await waitFor(() => {
      expect(screen.getByTestId("route-dashboard")).toBeInTheDocument();
    });
  });
});
