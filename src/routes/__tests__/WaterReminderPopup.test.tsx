/**
 * WaterReminderPopup 组件测试（v2.32.0 / T-3126）
 *
 * 覆盖：
 * - 无数据时加载占位
 * - drink：渲染喝水吉祥物 / 「喝了 250ml」，点击后先记录再关闭
 * - stand：渲染伸展吉祥物（不同 testid），点击只关闭
 * - 点击「稍后」只关闭
 * - 5 秒自动关闭（fake timers）
 * - html class 挂载 / 卸载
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

import { WaterReminderPopup } from "../WaterReminderPopup";

const DRINK = {
  kind: "drink",
  fired_at: "2026-11-26T10:05:00+08:00",
  amount_ml: 250,
  today_total_ml: 500,
  today_cups: 2,
  stand_delay_minutes: 20,
  auto_close_seconds: 10,
};

const STAND = {
  kind: "stand",
  fired_at: "2026-11-26T10:25:00+08:00",
  amount_ml: 250,
  today_total_ml: 750,
  today_cups: 3,
  stand_delay_minutes: 20,
  auto_close_seconds: 10,
};

beforeEach(() => {
  mockCall.mockReset();
  mockCall.mockResolvedValue(null);
  listenHandler = null;
  document.documentElement.classList.remove("water-reminder-window");
});

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.classList.remove("water-reminder-window");
});

async function push(payload: unknown) {
  await waitFor(() => expect(listenHandler).not.toBeNull());
  await act(async () => {
    listenHandler!({ payload });
  });
}

describe("WaterReminderPopup", () => {
  it("无数据时显示加载占位", () => {
    render(<WaterReminderPopup />);
    expect(screen.getByTestId("water-reminder-loading")).toBeInTheDocument();
  });

  it("drink：渲染喝水吉祥物与水量文案", async () => {
    render(<WaterReminderPopup />);
    await push(DRINK);

    expect(screen.getByTestId("water-reminder-popup")).toBeInTheDocument();
    expect(screen.getByTestId("water-mascot")).toBeInTheDocument();
    expect(screen.getByTestId("water-reminder-message")).toHaveTextContent("500ml");
    expect(screen.getByTestId("water-reminder-action")).toHaveTextContent("喝了 250ml");
  });

  it("stand：渲染伸展吉祥物与站立按钮", async () => {
    render(<WaterReminderPopup />);
    await push(STAND);

    expect(screen.getByTestId("stretch-mascot")).toBeInTheDocument();
    expect(screen.queryByTestId("water-mascot")).not.toBeInTheDocument();
    expect(screen.getByTestId("water-reminder-action")).toHaveTextContent("起来活动");
    // 站立只有主按钮，没有「稍后」
    expect(screen.queryByTestId("water-reminder-later")).not.toBeInTheDocument();
  });

  it("drink：点击主按钮先记录饮水再关闭", async () => {
    render(<WaterReminderPopup />);
    await push(DRINK);

    fireEvent.click(screen.getByTestId("water-reminder-action"));

    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith("water_log_add", { amountMl: 250 }),
    );
    await waitFor(() => expect(mockCall).toHaveBeenCalledWith("water_reminder_dismiss"));
  });

  it("drink：点击「稍后」只关闭不记录", async () => {
    render(<WaterReminderPopup />);
    await push(DRINK);

    fireEvent.click(screen.getByTestId("water-reminder-later"));

    await waitFor(() => expect(mockCall).toHaveBeenCalledWith("water_reminder_dismiss"));
    expect(mockCall).not.toHaveBeenCalledWith("water_log_add", expect.anything());
  });

  it("stand：点击主按钮只关闭", async () => {
    render(<WaterReminderPopup />);
    await push(STAND);

    fireEvent.click(screen.getByTestId("water-reminder-action"));
    await waitFor(() => expect(mockCall).toHaveBeenCalledWith("water_reminder_dismiss"));
    expect(mockCall).not.toHaveBeenCalledWith("water_log_add", expect.anything());
  });

  it("按设置 10 秒后自动关闭", async () => {
    vi.useFakeTimers();
    let resolveFetch: (v: unknown) => void = () => {};
    mockCall.mockImplementation((cmd: unknown) => {
      if (cmd === "water_reminder_popup_data") {
        return new Promise((resolve) => {
          resolveFetch = resolve;
        });
      }
      return Promise.resolve(undefined);
    });
    render(<WaterReminderPopup />);

    // 手动完成主动拉取，避免 waitFor 与 fake timers 互相等待
    await act(async () => {
      resolveFetch(DRINK);
    });
    expect(screen.getByTestId("water-reminder-popup")).toBeInTheDocument();

    // 9.9 秒还没关
    await act(async () => {
      vi.advanceTimersByTime(9900);
    });
    expect(mockCall).not.toHaveBeenCalledWith("water_reminder_dismiss");

    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    // 关闭调用是异步的，再 flush 一次微任务
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockCall).toHaveBeenCalledWith("water_reminder_dismiss");
  });

  it("挂载时加 water-reminder-window，卸载后移除", () => {
    const { unmount } = render(<WaterReminderPopup />);
    expect(document.documentElement.classList.contains("water-reminder-window")).toBe(true);
    unmount();
    expect(document.documentElement.classList.contains("water-reminder-window")).toBe(false);
  });

  it("非法 payload 被忽略，保持加载中", async () => {
    render(<WaterReminderPopup />);
    await push({ amount_ml: 250 });
    expect(screen.getByTestId("water-reminder-loading")).toBeInTheDocument();
  });
});
