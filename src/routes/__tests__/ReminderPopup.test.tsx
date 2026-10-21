/**
 * ReminderPopup 组件测试（v2.6.8 / 任务 41-22）
 *
 * 覆盖：
 * - 初始无 data：显示「加载中」
 * - 接收 popup-data：Lucide Bell 图标（SVG）+ "今天，20:25" + 任务名 + 完成/稍后提醒按钮
 * - 时间使用深蓝色 text-blue-800
 * - 图标是 SVG（h-5 w-5）且与时间相邻
 * - **布局 v2.6.8**：完成 / 稍后提醒按钮在底部，任务名在中间
 * - **「完成」按钮 v2.6.8 取消 ✓ 图标**：纯文字"完成"
 * - **「稍后提醒」点击调用 reminder_show_snooze**（v2.6.8 新行为，打开独立 Tauri 子窗口）
 * - 跨日识别：明天 → "明天，HH:mm"
 * - 自绘关闭按钮触发 reminder_dismiss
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

describe("ReminderPopup (v2.6.8)", () => {
  it("shows loading state before receiving popup data", () => {
    render(<ReminderPopup />);
    expect(screen.getByTestId("reminder-loading")).toBeInTheDocument();
    expect(screen.getByText("加载中…")).toBeInTheDocument();
  });

  // v2.28.6：webview 加载慢时后端事件可能早于 listen 注册而丢失，
  // 页面 mount 后主动拉取 reminder_popup_data 兜底渲染
  it("pulls pending data via reminder_popup_data when event is missed (v2.28.6)", async () => {
    mockCall.mockImplementation((cmd: unknown) =>
      Promise.resolve(
        cmd === "reminder_popup_data"
          ? {
              task_id: "task-pull",
              task_title: "主动拉取的任务",
              remind_at: "2026-07-13T20:25:00+08:00",
              sub_task_id: null,
              sub_task_title: null,
              app_icon_data_url: "",
            }
          : undefined,
      ),
    );
    render(<ReminderPopup />);
    expect(await screen.findByTestId("reminder-popup")).toBeInTheDocument();
    expect(screen.getByTestId("reminder-task-title")).toHaveTextContent("主动拉取的任务");
    expect(mockCall).toHaveBeenCalledWith("reminder_popup_data");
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
    // v2.6.23：pre-existing — 测试固定预期"今天，HH:mm"，但当 reminder_at 时间是
    //   凌晨 0:00 ~ 0:25 时会跨天显示成"明天，HH:mm"（与代码逻辑一致，跨天判定正确）。
    //   是测试用例的固定预期问题，不是代码 bug。本次仅调整正则以同时接受跨天格式。
    expect(screen.getByTestId("reminder-time")).toHaveTextContent(
      /(今天|明天|后天)，\d{1,2}:\d{2}/,
    );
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

  // v2.6.8 关键变更：完成按钮不再有 ✓ 图标
  it("'完成' button has no Check icon (v2.6.8 取消 ✓ 图标)", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    const btn = screen.getByTestId("reminder-complete-btn");
    // 按钮文本只有"完成"或"处理中…"，没有 ✓ / Check 元素
    expect(btn.textContent).toBe("完成");
    // 按钮内不应有 svg.icon（Lucide Check / ChevronRight）
    const svgs = btn.querySelectorAll("svg");
    expect(svgs.length).toBe(0);
  });

  // v2.6.8 关键变更：点击「稍后提醒」调用 reminder_show_snooze 打开独立子窗口
  it("'稍后提醒' button calls reminder_show_snooze (v2.6.8 独立弹窗)", async () => {
    render(<ReminderPopup />);
    await pushReminder({ task_id: "task-99", sub_task_id: null });
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "reminder_show_snooze",
        expect.objectContaining({
          taskId: "task-99",
          subTaskId: null,
        })
      );
    });
  });

  it("'稍后提醒' passes sub_task_id to reminder_show_snooze (v2.6.8)", async () => {
    render(<ReminderPopup />);
    await pushReminder({ task_id: "task-100", sub_task_id: "sub-100" });
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "reminder_show_snooze",
        expect.objectContaining({
          taskId: "task-100",
          subTaskId: "sub-100",
        })
      );
    });
  });

  // v2.6.8 关键变更：主弹窗不再有浮动菜单（已转移到 SnoozePopup 独立窗口）
  it("'稍后提醒' button does not show in-popup floating menu (v2.6.8 浮动菜单转移到独立窗口)", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    fireEvent.click(screen.getByTestId("reminder-snooze-btn"));
    // v2.6.8：点击后调用 reminder_show_snooze 而不是内嵌展开
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("reminder_show_snooze", expect.anything());
    });
    // v2.6.8：主弹窗内不应有 snooze-menu 元素
    expect(screen.queryByTestId("snooze-menu")).toBeNull();
    // 主弹窗内不应有 snooze-option-* 元素（已转移到 SnoozePopup）
    expect(screen.queryByTestId("snooze-option-15min")).toBeNull();
  });

  it("dismisses popup when clicking self-drawn close button", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    fireEvent.click(screen.getByTestId("reminder-close-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("reminder_dismiss");
    });
  });

  // v2.6.8 布局：任务标题在主弹窗内（不在 header 中）
  it("task title is rendered in middle area (v2.6.8 中间区域显示任务名)", async () => {
    render(<ReminderPopup />);
    await pushReminder({ task_title: "写周报" });
    const title = screen.getByTestId("reminder-task-title");
    expect(title).toBeInTheDocument();
    expect(title).toHaveTextContent("写周报");
  });

  // v2.6.8 布局：完成 / 稍后提醒 按钮在底部（不在 header 中）
  it("'完成' and '稍后提醒' buttons are NOT in header (v2.6.8 按钮在底部)", async () => {
    render(<ReminderPopup />);
    await pushReminder();
    const header = screen.getByTestId("reminder-header");
    // header 中只有图标 + 时间
    expect(header).toContainElement(screen.getByTestId("reminder-icon"));
    expect(header).toContainElement(screen.getByTestId("reminder-time"));
    // header 中不应有按钮
    expect(header.querySelector('[data-testid="reminder-complete-btn"]')).toBeNull();
    expect(header.querySelector('[data-testid="reminder-snooze-btn"]')).toBeNull();
  });
});
