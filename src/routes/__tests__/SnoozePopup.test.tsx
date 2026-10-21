/**
 * SnoozePopup 组件测试（v2.6.8 / 任务 41-22）
 *
 * 覆盖：
 * - 初始无 data：显示「加载中」
 * - 接收 snooze:popup-data：显示 6 个 snooze 选项 + 右上角 X 关闭按钮
 * - **6 个预设全部完整可见**（15 分钟、30 分钟、1 小时、3 小时、明天上午、明天）
 * - **没有「返回」按钮**（v2.6.7 浮层菜单有「返回」，v2.6.8 独立窗口不需要）
 * - 右上角 X 关闭按钮触发 reminder_dismiss_snooze_only（**只关闭 snooze 弹窗，不关闭主弹窗**）
 * - 点击 15 分钟选项触发 reminder_snooze(input.delay_minutes=15)
 * - 点击 1 小时选项触发 reminder_snooze(input.delay_minutes=60)
 * - 点击 3 小时选项触发 reminder_snooze(input.delay_minutes=180)
 * - 点击「明天上午」选项触发 reminder_snooze（合理 delay_minutes）
 * - 点击「明天」选项触发 reminder_snooze（20-26 小时 delay）
 * - 传递 sub_task_id 到 reminder_snooze
 * - html 根元素加 snooze-popup-window class（透明背景）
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

import { SnoozePopup } from "../SnoozePopup";
import { SNOOZE_PRESETS } from "@/types/reminder";

beforeEach(() => {
  mockCall.mockReset();
  mockCall.mockResolvedValue(undefined);
  listenHandler = null;
  document.documentElement.classList.remove("snooze-popup-window");
});

afterEach(() => {
  document.documentElement.classList.remove("snooze-popup-window");
});

/** 模拟 snooze 弹窗推送一条 SnoozeInput 数据 */
async function pushSnoozeData(
  payload: { task_id?: string; sub_task_id?: string | null } = {}
) {
  await waitFor(() => expect(listenHandler).not.toBeNull());
  await act(async () => {
    listenHandler!({
      payload: {
        task_id: payload.task_id ?? "task-1",
        sub_task_id: payload.sub_task_id ?? null,
      },
    });
  });
}

describe("SnoozePopup (v2.6.8)", () => {
  it("shows loading state before receiving popup data", () => {
    render(<SnoozePopup />);
    expect(screen.getByTestId("snooze-loading")).toBeInTheDocument();
    expect(screen.getByText("加载中…")).toBeInTheDocument();
  });

  // v2.28.6：后端事件早于 listen 注册丢失时，通过 snooze_popup_data 主动拉取兜底
  it("pulls pending data via snooze_popup_data when event is missed (v2.28.6)", async () => {
    mockCall.mockImplementation((cmd: unknown) =>
      Promise.resolve(
        cmd === "snooze_popup_data"
          ? { task_id: "task-pull", sub_task_id: null }
          : undefined,
      ),
    );
    render(<SnoozePopup />);
    expect(await screen.findByTestId("snooze-popup")).toBeInTheDocument();
    expect(screen.getByTestId("snooze-option-15min")).toBeInTheDocument();
    expect(mockCall).toHaveBeenCalledWith("snooze_popup_data");
  });

  it("adds snooze-popup-window class to <html> on mount and removes on unmount", () => {
    expect(document.documentElement.classList.contains("snooze-popup-window")).toBe(false);
    const { unmount } = render(<SnoozePopup />);
    expect(document.documentElement.classList.contains("snooze-popup-window")).toBe(true);
    unmount();
    expect(document.documentElement.classList.contains("snooze-popup-window")).toBe(false);
  });

  it("renders all 6 snooze presets (v2.6.8 完整显示)", async () => {
    render(<SnoozePopup />);
    await pushSnoozeData();
    expect(screen.getByTestId("snooze-popup")).toBeInTheDocument();
    // v2.6.8 关键：6 个预设全部可见
    for (const preset of SNOOZE_PRESETS) {
      const opt = screen.getByTestId(`snooze-option-${preset.id}`);
      expect(opt).toBeInTheDocument();
      expect(opt).toHaveTextContent(preset.label);
    }
  });

  it("renders top-right X close button (v2.6.8 右上角关闭)", async () => {
    render(<SnoozePopup />);
    await pushSnoozeData();
    const closeBtn = screen.getByTestId("snooze-close-btn");
    expect(closeBtn).toBeInTheDocument();
  });

  // v2.6.8 关键：没有「返回」按钮（v2.6.7 浮层菜单有「返回」）
  it("does NOT have a '返回' back button (v2.6.8 独立窗口不需要返回)", async () => {
    render(<SnoozePopup />);
    await pushSnoozeData();
    expect(screen.queryByTestId("snooze-back-btn")).toBeNull();
  });

  // v2.6.9 / 任务 41-23：X 按钮只关闭 snooze 弹窗（不影响主弹窗）
  it("'X' close button triggers reminder_dismiss_snooze_only (v2.6.9 只关闭 snooze 弹窗)", async () => {
    render(<SnoozePopup />);
    await pushSnoozeData();
    fireEvent.click(screen.getByTestId("snooze-close-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("reminder_dismiss_snooze_only");
    });
    // v2.6.9：X 按钮**不应该**调用 reminder_dismiss_snooze（那是关闭两个窗口的命令）
    expect(mockCall).not.toHaveBeenCalledWith("reminder_dismiss_snooze");
  });

  it("snoozes 15 minutes when clicking 15 分钟", async () => {
    render(<SnoozePopup />);
    await pushSnoozeData({ task_id: "task-1" });
    fireEvent.click(screen.getByTestId("snooze-option-15min"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { task_id: string; delay_minutes: number } }).input;
      expect(input.task_id).toBe("task-1");
      expect(input.delay_minutes).toBe(15);
    });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("reminder_dismiss_snooze");
    });
  });

  it("snoozes 30 minutes when clicking 30 分钟", async () => {
    render(<SnoozePopup />);
    await pushSnoozeData({ task_id: "task-1" });
    fireEvent.click(screen.getByTestId("snooze-option-30min"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { delay_minutes: number } }).input;
      expect(input.delay_minutes).toBe(30);
    });
  });

  it("snoozes 1 hour when clicking 1 小时", async () => {
    render(<SnoozePopup />);
    await pushSnoozeData({ task_id: "task-2" });
    fireEvent.click(screen.getByTestId("snooze-option-1h"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { delay_minutes: number } }).input;
      expect(input.delay_minutes).toBe(60);
    });
  });

  it("snoozes 3 hours when clicking 3 小时", async () => {
    render(<SnoozePopup />);
    await pushSnoozeData({ task_id: "task-3" });
    fireEvent.click(screen.getByTestId("snooze-option-3h"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { delay_minutes: number } }).input;
      expect(input.delay_minutes).toBe(180);
    });
  });

  it("snoozes to tomorrow 9am when clicking 明天上午", async () => {
    render(<SnoozePopup />);
    await pushSnoozeData({ task_id: "task-4" });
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
    render(<SnoozePopup />);
    await pushSnoozeData({ task_id: "task-5" });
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
    render(<SnoozePopup />);
    await pushSnoozeData({ task_id: "task-6", sub_task_id: "sub-6" });
    fireEvent.click(screen.getByTestId("snooze-option-30min"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { sub_task_id: string | null } }).input;
      expect(input.sub_task_id).toBe("sub-6");
    });
  });

  it("passes null sub_task_id when no sub task reminder", async () => {
    render(<SnoozePopup />);
    await pushSnoozeData({ task_id: "task-7", sub_task_id: null });
    fireEvent.click(screen.getByTestId("snooze-option-15min"));
    await waitFor(() => {
      const calls = mockCall.mock.calls.filter((c) => c[0] === "reminder_snooze");
      expect(calls.length).toBe(1);
      const input = (calls[0][1] as { input: { sub_task_id: string | null } }).input;
      expect(input.sub_task_id).toBeNull();
    });
  });
});
