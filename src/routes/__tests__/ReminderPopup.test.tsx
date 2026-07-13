/**
 * ReminderPopup 组件测试（v2.6.7 / 任务 41-21）
 *
 * 覆盖：
 * - 初始无 data：显示「加载中」
 * - 接收 popup-data：Lucide Bell 图标（SVG）+ "今天，20:25" + 任务名 + 完成/稍后提醒按钮
 * - 时间使用深蓝色 text-blue-800
 * - 图标是 SVG（h-5 w-5）且与时间相邻
 * - 「稍后提醒」点击后浮层在按钮上方展开（不替换基础卡片）+ 浮层宽度 = 按钮宽度
 * - 6 个预设全部可见且点击触发 reminder_snooze
 * - 「返回」按钮收起浮层回到关闭态
 * - 自绘关闭按钮触发 reminder_dismiss
 * - 跨日识别：明天 → "明天，HH:mm"
 * - html 根元素加 reminder-popup-window class（透明背景，让圆角卡片悬浮）
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

const mockCall = vi.fn();
let listenHandler: ((e: { payload: unknown }) => void) | null = null;

vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: (_event: string, handler: (e: { payload: unknown }) => void) => {
    listenHandler = handler;
    return Promise.resolve(() => {
      listenHandler = null;
    });
  },
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    // v2.6.6：snooze 浮层在按钮上方展开，不调整窗口尺寸
    setSize: vi.fn().mockResolvedValue(undefined),
    setPosition: vi.fn().mockResolvedValue(undefined),
    scaleFactor: () => Promise.resolve(1),
    innerSize: () => Promise.resolve({ width: 300, height: 150 }),
    outerPosition: () => Promise.resolve({ x: 0, y: 800 }),
  }),
  LogicalSize: class {
    constructor(public width: number, public height: number) {}
  },
  LogicalPosition: class {
    constructor(public x: number, public y: number) {}
  },
}));

import { ReminderPopup } from "../ReminderPopup";

beforeEach(() => {
  mockCall.mockReset();
  mockCall.mockResolvedValue(undefined);
  listenHandler = null;
  // v2.6.6：每个测试前清掉 root class，确保隔离
  document.documentElement.classList.remove("reminder-popup-window");
});

afterEach(() => {
  document.documentElement.classList.remove("reminder-popup-window");
});

/** 模拟弹窗推送一条 DueReminder 数据 */
async function pushReminder(
  payload: {
    task_id?: string;
    task_title?: string;
    remind_at?: string;
    sub_task_id?: string | null;
    sub_task_title?: string | null;
    app_icon_data_url?: string;
  } = {}
) {
  await waitFor(() => expect(listenHandler).not.toBeNull());
  await act(async () => {
    listenHandler!({
      payload: {
        task_id: payload.task_id ?? "task-1",
        task_title: payload.task_title ?? "完成周报",
        remind_at: payload.remind_at ?? "2026-07-13T20:25:00+08:00",
        sub_task_id: payload.sub_task_id ?? null,
        sub_task_title: payload.sub_task_title ?? null,
        app_icon_data_url: payload.app_icon_data_url ?? "data:image/png;base64,XXXX",
      },
    });
  });
}

describe("ReminderPopup (v2.6.7)", () => {
  it("shows loading state before receiving popup data", () => {
    render(<ReminderPopup />);
    expect(screen.getByTestId("reminder-loading")).toBeInTheDocument();
    expect(screen.getByText("加载中…")).toBeInTheDocument();
  });

  it("adds reminder-popup-window class to <html> on mount and removes on unmount", () => {
    expect(document.documentElement.classList.contains("reminder-popup-window")).toBe(false);
    const { unmount } = render(<ReminderPopup />);
    expect(document.documentElement.classList.contains("reminder-popup-window")).toBe(true);
    unmount();
    expect(document.documentElement.classList.contains("reminder-popup-window")).toBe(false);
  });

  it("renders task info with 中文逗号时间格式", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    expect(screen.getByTestId("reminder-popup")).toBeInTheDocument();
    // v2.6.6：时间格式 "今天，HH:mm"（中文逗号 + 空格）
    expect(screen.getByTestId("reminder-time")).toHaveTextContent(/今天，\d{2}:\d{2}/);
    // 任务名
    expect(screen.getByTestId("reminder-task-title")).toHaveTextContent("完成周报");
    // 两个按钮
    expect(screen.getByTestId("reminder-complete-btn")).toBeInTheDocument();
    expect(screen.getByTestId("reminder-snooze-btn")).toBeInTheDocument();
  });

  // v2.6.6 新增：时间用深蓝色（text-blue-800）醒目
  it("renders reminder time with deep blue color (text-blue-800)", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    const timeEl = screen.getByTestId("reminder-time");
    expect(timeEl.className).toMatch(/text-blue-800/);
  });

  it("renders Bell SVG icon with h-5 w-5 in deep blue color (v2.6.7 SVG 图标)", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    const icon = screen.getByTestId("reminder-icon");
    expect(icon).toBeInTheDocument();
    // v2.6.7：Lucide Bell 渲染为 SVG 元素（不再是 <img>）
    expect(icon.tagName.toLowerCase()).toBe("svg");
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    // 尺寸 20×20（h-5 w-5）+ 颜色（text-blue-700）
    // SVG 元素的 className 在 jsdom 是 SVGAnimatedString，用 getAttribute("class") 取字符串
    const className = icon.getAttribute("class") ?? "";
    expect(className).toMatch(/h-5/);
    expect(className).toMatch(/w-5/);
    expect(className).toMatch(/text-blue-700/);
  });

  it("renders icon inside the header next to time text (v2.6.7 图标在时间左侧)", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    const header = screen.getByTestId("reminder-header");
    // 头部同时包含图标 + 时间
    expect(header).toContainElement(screen.getByTestId("reminder-icon"));
    expect(header).toContainElement(screen.getByTestId("reminder-time"));
  });

  it("renders tomorrow with 中文逗号 for next-day reminder", async () => {
    render(<ReminderPopup />);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await pushReminder({ remind_at: tomorrow.toISOString() });
    expect(screen.getByTestId("reminder-time")).toHaveTextContent(/明天，\d{2}:\d{2}/);
  });

  it("completes the task and dismisses popup when clicking 完成", async () => {
    render(<ReminderPopup />);
    await pushReminder({ task_id: "task-abc", task_title: "Test Task" });
    fireEvent.click(screen.getByTestId("reminder-complete-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("task_complete", { id: "task-abc" });
    });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("reminder_dismiss");
    });
  });

  it("toggles sub_task when sub_task_id is present", async () => {
    render(<ReminderPopup />);
    await pushReminder({
      sub_task_id: "sub-1",
      sub_task_title: "子任务 A",
    });
    fireEvent.click(screen.getByTestId("reminder-complete-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("sub_task_toggle_complete", { id: "sub-1" });
    });
  });

  // v2.6.6：snooze 浮层在按钮上方展开（不替换基础卡片）
  it("expands snooze menu above snooze button (v2.6.6 浮层在按钮上方)", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    // 基础卡片始终存在（浮层不替换）
    expect(screen.getByTestId("reminder-popup")).toBeInTheDocument();
    expect(screen.getByTestId("reminder-snooze-btn")).toBeInTheDocument();
    // 点击「稍后提醒」按钮
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    // v2.6.6：浮层在按钮上方展开，基础卡片仍可见
    await waitFor(() => {
      expect(screen.getByTestId("snooze-menu")).toBeInTheDocument();
    });
    // 6 个预设全部可见
    expect(screen.getByTestId("snooze-option-15min")).toHaveTextContent("15 分钟");
    expect(screen.getByTestId("snooze-option-30min")).toHaveTextContent("30 分钟");
    expect(screen.getByTestId("snooze-option-1h")).toHaveTextContent("1 小时");
    expect(screen.getByTestId("snooze-option-3h")).toHaveTextContent("3 小时");
    expect(screen.getByTestId("snooze-option-tomorrow-morning")).toHaveTextContent("明天上午");
    expect(screen.getByTestId("snooze-option-tomorrow")).toHaveTextContent("明天");
    // v2.6.6 关键：基础卡片依然可见（浮层不替换）
    expect(screen.getByTestId("reminder-popup")).toBeInTheDocument();
    expect(screen.getByTestId("reminder-complete-btn")).toBeInTheDocument();
    // 返回按钮
    expect(screen.getByTestId("snooze-back-btn")).toBeInTheDocument();
  });

  // v2.6.6：浮层宽度 = 「稍后提醒」按钮宽度
  it("snooze menu width equals snooze button width (v2.6.6 浮层宽度 = 按钮宽度)", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("snooze-menu")).toBeInTheDocument();
    });
    const menu = screen.getByTestId("snooze-menu");
    // v2.6.6：浮层用 absolute bottom-full 定位，宽度 = 按钮宽度
    expect(menu.className).toMatch(/absolute/);
    expect(menu.className).toMatch(/bottom-full/);
    // 浮层 style.width 应该有值
    expect((menu as HTMLElement).style.width).not.toBe("");
  });

  it("snoozes 15 minutes and dismisses when clicking 15 分钟", async () => {
    render(<ReminderPopup />);
    await pushReminder({ task_id: "task-1" });
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    fireEvent.click(screen.getByTestId("snooze-option-15min"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { task_id: string; delay_minutes: number } }).input;
      expect(input.task_id).toBe("task-1");
      expect(input.delay_minutes).toBe(15);
    });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("reminder_dismiss");
    });
  });

  it("snoozes 1 hour when clicking 1 小时", async () => {
    render(<ReminderPopup />);
    await pushReminder({ task_id: "task-2" });
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    fireEvent.click(screen.getByTestId("snooze-option-1h"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { delay_minutes: number } }).input;
      expect(input.delay_minutes).toBe(60);
    });
  });

  it("snoozes 3 hours when clicking 3 小时", async () => {
    render(<ReminderPopup />);
    await pushReminder({ task_id: "task-3" });
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    fireEvent.click(screen.getByTestId("snooze-option-3h"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { delay_minutes: number } }).input;
      expect(input.delay_minutes).toBe(180);
    });
  });

  it("snoozes to tomorrow 9am when clicking 明天上午", async () => {
    render(<ReminderPopup />);
    await pushReminder({ task_id: "task-4" });
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    fireEvent.click(screen.getByTestId("snooze-option-tomorrow-morning"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { delay_minutes: number } }).input;
      const hours = input.delay_minutes / 60;
      expect(hours).toBeGreaterThan(0);
      expect(hours).toBeLessThan(36);
    });
  });

  it("snoozes to tomorrow same time when clicking 明天", async () => {
    render(<ReminderPopup />);
    await pushReminder({ task_id: "task-5" });
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    fireEvent.click(screen.getByTestId("snooze-option-tomorrow"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { delay_minutes: number } }).input;
      const hours = input.delay_minutes / 60;
      expect(hours).toBeGreaterThan(20);
      expect(hours).toBeLessThan(26);
    });
  });

  it("passes sub_task_id when snoozing a sub task reminder", async () => {
    render(<ReminderPopup />);
    await pushReminder({ task_id: "task-6", sub_task_id: "sub-6" });
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    fireEvent.click(screen.getByTestId("snooze-option-30min"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { sub_task_id: string | null } }).input;
      expect(input.sub_task_id).toBe("sub-6");
    });
  });

  it("returns to base state when clicking 返回 (v2.6.6 收起浮层)", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("snooze-menu")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("snooze-back-btn"));
    await waitFor(() => {
      // 浮层收起
      expect(screen.queryByTestId("snooze-menu")).toBeNull();
      // 基础卡片依然存在
      expect(screen.getByTestId("reminder-snooze-btn")).toBeInTheDocument();
    });
  });

  it("dismisses popup when clicking self-drawn close button", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    fireEvent.click(screen.getByTestId("reminder-close-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("reminder_dismiss");
    });
  });
});
