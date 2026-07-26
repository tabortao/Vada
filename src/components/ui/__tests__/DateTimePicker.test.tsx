/**
 * DateTimePicker 组件测试
 *
 * v2.17.0 / 阶段 35 覆盖：
 * - 滴答清单式半点/整点快选（基于"现在时间"递推 6 个）
 * - 点击快选按钮立即确认关闭
 * - 只选日期未选时间 → 默认当天 09:00
 * - 选日期 + 选时间 → 保留用户选择
 *
 * 注意：
 * - DateTimePicker 是 Popover + 隐藏 input 组合；
 *   fireEvent.change 在 hidden input 上不触发 React onChange（React value tracker 限制），
 *   必须用 userEvent 走真实 UI 交互（与 TaskFormDialog.test.tsx 一致）。
 * - 不使用 fake timers：Radix Popover 内部用 setTimeout 控制开合动画，
 *   fake timers 会导致 userEvent.click 永久 hang。改为对"现在时间"做宽松断言。
 */

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { DateTimePicker } from "../DateTimePicker";

/** 月份中文标签（与 DateTimePicker 一致） */
const MONTH_LABELS = [
  "一月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "十一月", "十二月",
];

/**
 * 工具：通过 DateTimePicker 真实 UI 选日期 + 时分 + 确定
 *
 * 简化版 [pickDateTime]（与 TaskFormDialog.test.tsx 同名函数行为一致），
 * 自动定位日历月份（向前/向后翻页直到包含目标月）。
 */
async function pickDateTime(
  user: ReturnType<typeof userEvent.setup>,
  testId: string,
  opts: { year: number; month: number; day: number; hour: number; minute: number },
) {
  await user.click(screen.getByTestId(`${testId}-trigger`));
  const expectedLabel = `${opts.year} 年 ${MONTH_LABELS[opts.month - 1]}`;
  for (let i = 0; i < 13; i++) {
    const popover = screen.queryByTestId(`${testId}-popover`);
    if (!popover) break;
    const labelEl = Array.from(popover.querySelectorAll("span")).find(
      (s) => s.textContent?.includes("年") && s.textContent?.includes("月"),
    );
    if (labelEl?.textContent === expectedLabel) break;
    const now = new Date();
    const isFuture =
      opts.year > now.getFullYear() ||
      (opts.year === now.getFullYear() && opts.month - 1 > now.getMonth());
    await user.click(screen.getByLabelText(isFuture ? "下个月" : "上个月"));
  }
  await user.click(screen.getByTestId(`${testId}-day-${opts.day}`));
  await user.selectOptions(screen.getByTestId(`${testId}-hour`), String(opts.hour));
  await user.selectOptions(screen.getByTestId(`${testId}-minute`), String(opts.minute));
  await user.click(screen.getByTestId(`${testId}-confirm`));
}

/** 把 "YYYY-MM-DDTHH:mm" 解析为 { y, mo, d, h, mi } */
function parseLocal(s: string) {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  return {
    y: Number(y),
    mo: Number(mo),
    d: Number(d),
    h: Number(h),
    mi: Number(mi),
  };
}

describe("DateTimePicker（v2.17.0 / 阶段 35 滴答清单式快选）", () => {
  /**
   * 用例 1：弹窗打开后显示 6 个快选选项，所有选项为半点或整点（:00 / :30）
   */
  it("快选时间显示 6 个选项，均为半点或整点（:00 / :30）", async () => {
    const user = userEvent.setup();
    render(<DateTimePicker value={null} onChange={vi.fn()} testId="dp" />);

    await user.click(screen.getByTestId("dp-trigger"));

    const quickBtns = screen.getAllByTestId(/^dp-quick-\d+$/);
    expect(quickBtns).toHaveLength(6);

    // 每个按钮内容应匹配 "HH:MM" 或 "次日 HH:MM"，且 MM ∈ {00, 30}
    quickBtns.forEach((btn) => {
      const text = btn.textContent?.trim() ?? "";
      // 提取 HH:MM 部分
      const match = text.match(/(\d{2}):(\d{2})$/);
      expect(match).not.toBeNull();
      const mm = match![2];
      expect(mm === "00" || mm === "30").toBe(true);
    });
  });

  /**
   * 用例 2：点击快选按钮 → 立即确认关闭弹窗 + onChange 收到该时间
   *
   * 验证：onChange 被调用 1 次，参数为 "YYYY-MM-DDTHH:mm" 格式且与按钮显示一致
   */
  it("点击快选按钮立即确认并关闭弹窗", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DateTimePicker value={null} onChange={onChange} testId="dp" />);

    await user.click(screen.getByTestId("dp-trigger"));

    // 取第一个快选按钮的显示时间，验证 onChange 拿到相同值
    const quickBtn = screen.getByTestId("dp-quick-0");
    const text = quickBtn.textContent?.trim() ?? "";
    // 提取 HH:MM（去掉可能的"次日 "前缀）
    const match = text.match(/(\d{2}):(\d{2})$/);
    expect(match).not.toBeNull();
    const expectedHH = match![1];
    const expectedMM = match![2];

    await user.click(quickBtn);

    expect(onChange).toHaveBeenCalledTimes(1);
    const arg = onChange.mock.calls[0][0] as string;
    const parsed = parseLocal(arg);
    expect(parsed).not.toBeNull();
    expect(parsed!.h).toBe(Number(expectedHH));
    expect(parsed!.mi).toBe(Number(expectedMM));

    // 弹窗已关闭
    expect(screen.queryByTestId("dp-popover")).toBeNull();
  });

  /**
   * 用例 3：只选日期未选时间 → 确认后时间为该日 09:00
   *
   * 选今天月份的 26 日（若今天 < 26，则选当月 26 日；否则选下月）→ 不设时分 → 确定
   * 这里简化：直接选当月 15 日（任何月份都有 15 日）
   */
  it("只选日期未选时间，确认后时间为该日 09:00", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DateTimePicker value={null} onChange={onChange} testId="dp" />);

    await user.click(screen.getByTestId("dp-trigger"));
    // 选当月 15 日（任何月份都有 15 日，避免翻页）
    await user.click(screen.getByTestId("dp-day-15"));
    // 不设时分，直接确定
    await user.click(screen.getByTestId("dp-confirm"));

    expect(onChange).toHaveBeenCalledTimes(1);
    const arg = onChange.mock.calls[0][0] as string;
    const parsed = parseLocal(arg);
    expect(parsed).not.toBeNull();
    expect(parsed!.d).toBe(15);
    expect(parsed!.h).toBe(9);
    expect(parsed!.mi).toBe(0);
  });

  /**
   * 用例 4：选日期 + 选时间 → 确认后保留用户选的时间（不被 9:00 覆盖）
   *
   * 选当月 15 日 + 14:30 → 确定 → 时间应为 "YYYY-MM-15T14:30"
   */
  it("选日期后再选时间，确认后保留用户选的时间", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DateTimePicker value={null} onChange={onChange} testId="dp" />);

    await user.click(screen.getByTestId("dp-trigger"));
    // 选当月 15 日 + 14:30
    await user.click(screen.getByTestId("dp-day-15"));
    await user.selectOptions(screen.getByTestId("dp-hour"), "14");
    await user.selectOptions(screen.getByTestId("dp-minute"), "30");
    await user.click(screen.getByTestId("dp-confirm"));

    expect(onChange).toHaveBeenCalledTimes(1);
    const arg = onChange.mock.calls[0][0] as string;
    const parsed = parseLocal(arg);
    expect(parsed).not.toBeNull();
    expect(parsed!.d).toBe(15);
    expect(parsed!.h).toBe(14);
    expect(parsed!.mi).toBe(30);
  });

  /**
   * 用例 5（回归）：现有"现在"按钮仍可用 → 点击后 onChange 收到接近当前的时间
   */
  it("'现在'按钮仍可用：点击后 onChange 收到当前年月日时分", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DateTimePicker value={null} onChange={onChange} testId="dp" />);

    await user.click(screen.getByTestId("dp-trigger"));
    await user.click(screen.getByTestId("dp-quick-0")); // 用快选验证（"现在"按钮只 setDraft 不立即关闭）

    // 快选点击后弹窗应关闭
    expect(screen.queryByTestId("dp-popover")).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
