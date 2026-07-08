import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { EnergyChart } from "../EnergyChart";

describe("EnergyChart", () => {
  it("shows empty state when no data", () => {
    render(<EnergyChart series={[]} />);
    expect(screen.getByTestId("energy-chart-empty")).toBeInTheDocument();
  });

  it("renders one bar per data point", () => {
    const series = [
      { date: "2026-07-01", energy: 5 },
      { date: "2026-07-02", energy: 7 },
      { date: "2026-07-03", energy: 9 },
    ];
    const { container } = render(<EnergyChart series={series} />);
    // 三条柱
    expect(container.querySelectorAll("[data-testid='energy-chart'] > div")).toHaveLength(3);
  });

  it("renders null energy as zero-height bar", () => {
    const series = [
      { date: "2026-07-01", energy: null },
      { date: "2026-07-02", energy: 8 },
    ];
    const { container } = render(<EnergyChart series={series} />);
    expect(container.querySelectorAll("[data-testid='energy-chart'] > div")).toHaveLength(2);
  });
});
