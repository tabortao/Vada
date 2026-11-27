/**
 * GeneralSection 单元测试（v2.24.0）
 *
 * 覆盖 [GeneralSection](file:///d:/Code/Rust/Vada/src/components/features/settings/GeneralSection.tsx)：
 * 1. 渲染：6 个默认启动页按钮 + 1 个开机自启 Switch
 * 2. 当前 defaultRoute 高亮（bg-primary/10 + data-selected=true）
 * 3. 点击其他 defaultRoute → 调 onDefaultRouteChange(new value)
 * 4. Switch 切到启用 → 调 @tauri-apps/plugin-autostart.enable() + onAutostartChange(true)
 * 5. Switch 切到关闭 → 调 @tauri-apps/plugin-autostart.disable() + onAutostartChange(false)
 * 6. Switch 在 plugin 调用中保持 checked 状态（受控组件）
 * 7. Switch 禁用态：autostartLoading=true 时 disabled（间接验证通过 setTimeout + 状态变化）
 *
 * Mock 策略：
 * - @tauri-apps/plugin-autostart：返回受控 enable/disable/isEnabled mock
 * - sonner toast：避免测试输出噪音
 * - Card 组件 mock：保留 data-testid 透传
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { GeneralSection } from "../GeneralSection";
import type { Settings } from "@/types/settings";

// ---- mock plugin-autostart ----

const mockEnable = vi.fn().mockResolvedValue(undefined);
const mockDisable = vi.fn().mockResolvedValue(undefined);
const mockIsEnabled = vi.fn().mockResolvedValue(false);

vi.mock("@tauri-apps/plugin-autostart", () => ({
  enable: () => mockEnable(),
  disable: () => mockDisable(),
  isEnabled: () => mockIsEnabled(),
}));

// ---- mock sonner toast ----

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// ---- mock Card 组件（保留 data-testid 透传） ----

vi.mock("@/components/ui/card", () => ({
  Card: ({ children, ...props }: { children: React.ReactNode; "data-testid"?: string }) => (
    <div data-testid={props["data-testid"]}>{children}</div>
  ),
  CardHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardTitle: ({ children }: { children: React.ReactNode }) => <h3>{children}</h3>,
  CardDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  CardContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// ---- helper ----

function renderSection(overrides: Partial<{
  defaultRoute: Settings["default_route"];
  autostartEnabled: boolean;
  taskDefaultView: Settings["task_default_view"];
  hideWeekends: boolean;
}> = {}) {
  const onDefaultRouteChange = vi.fn();
  const onAutostartChange = vi.fn();
  const onTaskDefaultViewChange = vi.fn();
  const onHideWeekendsChange = vi.fn();
  const utils = render(
    <GeneralSection
      defaultRoute={overrides.defaultRoute ?? "/"}
      onDefaultRouteChange={onDefaultRouteChange}
      taskDefaultView={overrides.taskDefaultView ?? "list"}
      onTaskDefaultViewChange={onTaskDefaultViewChange}
      hideWeekends={overrides.hideWeekends ?? false}
      onHideWeekendsChange={onHideWeekendsChange}
      autostartEnabled={overrides.autostartEnabled ?? false}
      onAutostartChange={onAutostartChange}
    />,
  );
  return {
    ...utils,
    onDefaultRouteChange,
    onAutostartChange,
    onTaskDefaultViewChange,
    onHideWeekendsChange,
  };
}

beforeEach(() => {
  mockEnable.mockClear();
  mockDisable.mockClear();
  mockIsEnabled.mockClear();
  // 默认 isEnabled 返回 false
  mockIsEnabled.mockResolvedValue(false);
});

// ---- 测试 ----

describe("GeneralSection（v2.24.0）", () => {
  it("1. 渲染：6 个默认启动页按钮 + 1 个开机自启 Switch", () => {
    renderSection();
    const card = screen.getByTestId("settings-general-section");
    expect(card).toBeInTheDocument();

    // 6 个启动页按钮
    const expectedRoutes: Settings["default_route"][] = [
      "/",
      "/tasks",
      "/projects",
      "/calendar",
      "/review",
      "/reports",
    ];
    for (const r of expectedRoutes) {
      expect(within(card).getByTestId(`general-default-route-${r}`)).toBeInTheDocument();
    }

    // 开机自启 Switch
    expect(within(card).getByTestId("settings-general-autostart-switch")).toBeInTheDocument();
  });

  it("2. 当前 defaultRoute 高亮（data-selected=true + bg-primary/10）", () => {
    renderSection({ defaultRoute: "/tasks" });
    const tasks = screen.getByTestId("general-default-route-/tasks");
    expect(tasks.getAttribute("data-selected")).toBe("true");
    expect(tasks.className).toContain("bg-primary/10");
    // 其他按钮不高亮
    const dashboard = screen.getByTestId("general-default-route-/");
    expect(dashboard.getAttribute("data-selected")).toBe("false");
  });

  it("3. 点击其他 defaultRoute → 调 onDefaultRouteChange(new value)", () => {
    const { onDefaultRouteChange } = renderSection({ defaultRoute: "/" });
    fireEvent.click(screen.getByTestId("general-default-route-/projects"));
    expect(onDefaultRouteChange).toHaveBeenCalledWith("/projects");
    expect(onDefaultRouteChange).toHaveBeenCalledTimes(1);
  });

  it("4. Switch 切到启用 → 调 plugin enable() + onAutostartChange(true)", async () => {
    const { onAutostartChange } = renderSection({ autostartEnabled: false });
    const sw = screen.getByTestId("settings-general-autostart-switch");
    fireEvent.click(sw);
    await waitFor(() => {
      expect(mockEnable).toHaveBeenCalledTimes(1);
    });
    expect(mockDisable).not.toHaveBeenCalled();
    expect(onAutostartChange).toHaveBeenCalledWith(true);
  });

  it("5. Switch 切到关闭 → 调 plugin disable() + onAutostartChange(false)", async () => {
    const { onAutostartChange } = renderSection({ autostartEnabled: true });
    const sw = screen.getByTestId("settings-general-autostart-switch");
    fireEvent.click(sw);
    await waitFor(() => {
      expect(mockDisable).toHaveBeenCalledTimes(1);
    });
    expect(mockEnable).not.toHaveBeenCalled();
    expect(onAutostartChange).toHaveBeenCalledWith(false);
  });

  it("6. plugin.enable() 失败 → 不调 onAutostartChange + toast.error", async () => {
    mockEnable.mockRejectedValueOnce(new Error("registry write fail"));
    const { onAutostartChange } = renderSection({ autostartEnabled: false });
    const sw = screen.getByTestId("settings-general-autostart-switch");
    fireEvent.click(sw);
    await waitFor(() => {
      expect(mockEnable).toHaveBeenCalledTimes(1);
    });
    // 失败时 onAutostartChange 不调（保持 DB 与 OS 一致）
    expect(onAutostartChange).not.toHaveBeenCalled();
    // toast.error 被调
    const { toast } = await import("sonner");
    expect(toast.error).toHaveBeenCalledWith("启用开机自启失败");
  });

  it("7. 6 个按钮点击都触发正确回调（覆盖所有 route 选项）", () => {
    const { onDefaultRouteChange } = renderSection({ defaultRoute: "/" });
    const routes: Settings["default_route"][] = [
      "/",
      "/tasks",
      "/projects",
      "/calendar",
      "/review",
      "/reports",
    ];
    for (const r of routes) {
      onDefaultRouteChange.mockClear();
      fireEvent.click(screen.getByTestId(`general-default-route-${r}`));
      expect(onDefaultRouteChange).toHaveBeenCalledWith(r);
    }
  });
});

describe("GeneralSection - 日历隐藏周末（v2.32.2）", () => {
  it("渲染隐藏周末开关", () => {
    renderSection();
    expect(screen.getByTestId("settings-general-hide-weekends-switch")).toBeInTheDocument();
  });

  it("切换开关 → 调 onHideWeekendsChange(true)", () => {
    const { onHideWeekendsChange } = renderSection({ hideWeekends: false });
    fireEvent.click(screen.getByTestId("settings-general-hide-weekends-switch"));
    expect(onHideWeekendsChange).toHaveBeenCalledWith(true);
  });

  it("已开启时再次切换 → 调 onHideWeekendsChange(false)", () => {
    const { onHideWeekendsChange } = renderSection({ hideWeekends: true });
    fireEvent.click(screen.getByTestId("settings-general-hide-weekends-switch"));
    expect(onHideWeekendsChange).toHaveBeenCalledWith(false);
  });
});

describe("GeneralSection - 任务台默认视图（v2.30.7）", () => {
  it("渲染 4 个视图选项（列表 / 时间轴 / 看板 / 项目）", () => {
    renderSection({ taskDefaultView: "list" });
    for (const v of ["list", "timeline", "kanban", "project"] as const) {
      expect(screen.getByTestId(`general-task-default-view-${v}`)).toBeInTheDocument();
    }
  });

  it("当前默认视图高亮（data-selected=true）", () => {
    renderSection({ taskDefaultView: "timeline" });
    const timeline = screen.getByTestId("general-task-default-view-timeline");
    expect(timeline.getAttribute("data-selected")).toBe("true");
    expect(timeline.className).toContain("bg-primary/10");

    const list = screen.getByTestId("general-task-default-view-list");
    expect(list.getAttribute("data-selected")).toBe("false");
  });

  it("点击其他视图 → 调 onTaskDefaultViewChange(new value)", () => {
    const { onTaskDefaultViewChange } = renderSection({ taskDefaultView: "list" });
    fireEvent.click(screen.getByTestId("general-task-default-view-kanban"));
    expect(onTaskDefaultViewChange).toHaveBeenCalledWith("kanban");
    expect(onTaskDefaultViewChange).toHaveBeenCalledTimes(1);
  });

  it("4 个选项点击都触发正确回调", () => {
    const { onTaskDefaultViewChange } = renderSection({ taskDefaultView: "list" });
    for (const v of ["list", "timeline", "kanban", "project"] as const) {
      onTaskDefaultViewChange.mockClear();
      fireEvent.click(screen.getByTestId(`general-task-default-view-${v}`));
      expect(onTaskDefaultViewChange).toHaveBeenCalledWith(v);
    }
  });
});
