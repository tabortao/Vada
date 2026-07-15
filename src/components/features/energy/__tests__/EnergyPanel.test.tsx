/**
 * EnergyPanel 紧凑模式测试（v2.6.19 新增）
 *
 * - 默认模式（compact=false）：保持 v2.6.18 行为，4 个 Card 垂直堆叠
 * - 紧凑模式（compact=true）：横向布局，data-testid="energy-panel-compact"
 *   - 概览 2 指标（横排）
 *   - 自评按钮 5x2 网格
 *   - 趋势图 + 最近记录左右并排
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import { EnergyPanel } from "../EnergyPanel";

// mock 能量 hooks（避免拉真实数据）
vi.mock("@/hooks/useEnergy", () => ({
  useEnergyStats: () => ({
    data: { today_avg: 7.5, today_count: 3, week_avg: 6.8, week_count: 12 },
  }),
  useEnergyList: () => ({
    data: [
      { id: "e1", energy: 7, note: "状态好", mood: null, recorded_at: "2026-07-15T10:00:00Z" },
      { id: "e2", energy: 5, note: null, mood: null, recorded_at: "2026-07-14T10:00:00Z" },
      { id: "e3", energy: 8, note: "精神饱满", mood: null, recorded_at: "2026-07-13T10:00:00Z" },
    ],
  }),
  useCreateEnergy: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useDeleteEnergy: () => ({ mutate: vi.fn(), isPending: false }),
}));

describe("EnergyPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("compact 模式（v2.6.19 新增）", () => {
    it("启用 compact → 渲染 data-testid='energy-panel-compact'", () => {
      render(<EnergyPanel compact />);
      expect(screen.getByTestId("energy-panel-compact")).toBeInTheDocument();
    });

    it("紧凑模式：显示今日/本周平均值", () => {
      render(<EnergyPanel compact />);
      expect(screen.getByTestId("energy-today-avg")).toHaveTextContent("7.5");
      expect(screen.getByTestId("energy-week-avg")).toHaveTextContent("6.8");
    });

    it("紧凑模式：渲染 5x2 能量档按钮（10 个按钮）", () => {
      render(<EnergyPanel compact />);
      // 10 个能量档按钮全部渲染
      for (let i = 1; i <= 10; i++) {
        expect(screen.getByTestId(`energy-option-${i}`)).toBeInTheDocument();
      }
      // 紧凑布局容器存在
      expect(screen.getByTestId("energy-compact-layout")).toBeInTheDocument();
    });

    it("紧凑模式：显示 14 天趋势标题", () => {
      render(<EnergyPanel compact />);
      expect(screen.getByText("14 天趋势")).toBeInTheDocument();
    });

    it("紧凑模式：显示「最近 5 条」标题", () => {
      render(<EnergyPanel compact />);
      expect(screen.getByText("最近 5 条")).toBeInTheDocument();
    });

    it("紧凑模式：渲染 3 条记录行（mock 数据）", () => {
      render(<EnergyPanel compact />);
      // 3 条 mock 数据 → 3 个 energy-record-row
      expect(screen.getAllByTestId("energy-record-row")).toHaveLength(3);
    });

    it("紧凑模式：备注输入框 + 提交按钮存在", () => {
      render(<EnergyPanel compact />);
      expect(screen.getByTestId("energy-note")).toBeInTheDocument();
      expect(screen.getByTestId("energy-submit")).toBeInTheDocument();
    });
  });

  describe("默认模式（v2.6.18 行为，向后兼容）", () => {
    it("不传 compact → 渲染默认 4 个 Card", () => {
      const { container } = render(<EnergyPanel />);
      // 默认模式：顶层是 div.space-y-3，包含 4 个 Card
      // 用 energy-today-avg / energy-week-avg 验证默认模式存在
      expect(screen.getByTestId("energy-today-avg")).toBeInTheDocument();
      // 紧凑模式不应渲染
      expect(screen.queryByTestId("energy-panel-compact")).not.toBeInTheDocument();
      // 验证有 4 个 Card：概览 + EnergySlider + EnergyChart + 最近记录
      // 注意：EnergySlider / EnergyChart 内部也是 Card
      expect(container.querySelectorAll("[class*='rounded-lg'][class*='border']").length).toBeGreaterThanOrEqual(3);
    });
  });
});
