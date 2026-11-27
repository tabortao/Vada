/**
 * WorkReminderPopup 组件测试（v2.31.0 / T-3125）
 *
 * 覆盖：
 * - 无数据时显示「加载中」
 * - 事件推送后渲染早/晚文案（标题 / 副文案 / 主按钮）
 * - mount 后主动拉取兜底（事件丢失场景）
 * - X 与主按钮都调用 work_reminder_dismiss
 * - html 根元素加 `work-reminder-window` class 并在卸载时清理
 * - 非法 payload 被忽略（保持加载中，不渲染错乱）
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

import { WorkReminderPopup } from "../WorkReminderPopup";

/** 早间 payload 样例 */
const MORNING = {
  kind: "morning",
  fired_at: "2026-11-26T09:00:00+08:00",
  stats: { today_todo: 3, today_done: 0, active_projects: 2, overdue_tasks: 1 },
  auto_close_seconds: 5,
};

/** 晚间 payload 样例 */
const EVENING = {
  kind: "evening",
  fired_at: "2026-11-26T18:00:00+08:00",
  stats: { today_todo: 2, today_done: 5, active_projects: 2, overdue_tasks: 0 },
  auto_close_seconds: 5,
};

beforeEach(() => {
  mockCall.mockReset();
  // 默认：拉取返回 null（无待取数据）
  mockCall.mockResolvedValue(null);
  listenHandler = null;
  document.documentElement.classList.remove("work-reminder-window");
});

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.classList.remove("work-reminder-window");
});

/** 通过事件通道推送一条 payload */
async function push(payload: unknown) {
  await waitFor(() => expect(listenHandler).not.toBeNull());
  await act(async () => {
    listenHandler!({ payload });
  });
}

describe("WorkReminderPopup", () => {
  it("无数据时显示加载中占位", () => {
    render(<WorkReminderPopup />);
    expect(screen.getByTestId("work-reminder-loading")).toBeInTheDocument();
  });

  it("收到早间数据：渲染鼓励文案与「开工啦」按钮", async () => {
    render(<WorkReminderPopup />);
    await push(MORNING);

    expect(screen.getByTestId("work-reminder-popup")).toBeInTheDocument();
    expect(screen.getByTestId("work-reminder-title")).not.toBeEmptyDOMElement();
    expect(screen.getByTestId("work-reminder-message")).toHaveTextContent("3 件待办");
    expect(screen.getByTestId("work-reminder-action")).toHaveTextContent("开工啦");
    expect(screen.getByTestId("work-reminder-mascot")).toBeInTheDocument();
  });

  it("收到晚间数据：渲染完成统计与「收工」按钮", async () => {
    render(<WorkReminderPopup />);
    await push(EVENING);

    expect(screen.getByTestId("work-reminder-message")).toHaveTextContent("已完成 5 件");
    expect(screen.getByTestId("work-reminder-action")).toHaveTextContent("收工");
  });

  it("事件丢失时通过 work_reminder_popup_data 主动拉取兜底", async () => {
    mockCall.mockImplementation((cmd: unknown) =>
      cmd === "work_reminder_popup_data" ? Promise.resolve(EVENING) : Promise.resolve(undefined),
    );
    render(<WorkReminderPopup />);

    await waitFor(() =>
      expect(screen.getByTestId("work-reminder-action")).toHaveTextContent("收工"),
    );
  });

  it("点击右上角 X 调用 work_reminder_dismiss", async () => {
    render(<WorkReminderPopup />);
    await push(MORNING);

    fireEvent.click(screen.getByTestId("work-reminder-close"));
    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith("work_reminder_dismiss"),
    );
  });

  it("点击主按钮同样只关闭弹窗", async () => {
    render(<WorkReminderPopup />);
    await push(EVENING);

    fireEvent.click(screen.getByTestId("work-reminder-action"));
    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith("work_reminder_dismiss"),
    );
  });

  it("挂载时给 html 加 work-reminder-window，卸载后移除", () => {
    const { unmount } = render(<WorkReminderPopup />);
    expect(document.documentElement.classList.contains("work-reminder-window")).toBe(true);
    unmount();
    expect(document.documentElement.classList.contains("work-reminder-window")).toBe(false);
  });

  it("非法 payload（kind 缺失）被忽略，保持加载中", async () => {
    render(<WorkReminderPopup />);
    await push({ stats: { today_todo: 1 } });
    expect(screen.getByTestId("work-reminder-loading")).toBeInTheDocument();
  });

  it("v2.32.1：按设置 5 秒后自动关闭", async () => {
    vi.useFakeTimers();
    let resolveFetch: (v: unknown) => void = () => {};
    mockCall.mockImplementation((cmd: unknown) => {
      if (cmd === "work_reminder_popup_data") {
        return new Promise((resolve) => {
          resolveFetch = resolve;
        });
      }
      return Promise.resolve(undefined);
    });
    render(<WorkReminderPopup />);

    await act(async () => {
      resolveFetch(MORNING);
    });
    expect(screen.getByTestId("work-reminder-popup")).toBeInTheDocument();

    // 4.9 秒还没关
    await act(async () => {
      vi.advanceTimersByTime(4900);
    });
    expect(mockCall).not.toHaveBeenCalledWith("work_reminder_dismiss");

    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockCall).toHaveBeenCalledWith("work_reminder_dismiss");
  });
});
