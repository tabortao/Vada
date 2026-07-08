import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EnergySlider } from "../EnergySlider";

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

describe("EnergySlider", () => {
  it("renders 10 buttons with labels", () => {
    render(wrap(<EnergySlider value={5} onChange={() => {}} />));
    expect(screen.getByText("能量自评")).toBeInTheDocument();
    for (let n = 1; n <= 10; n++) {
      expect(screen.getByTestId(`energy-option-${n}`)).toBeInTheDocument();
    }
  });

  it("shows current value as a large number", () => {
    render(wrap(<EnergySlider value={7} onChange={() => {}} />));
    expect(screen.getByTestId("energy-display").textContent).toContain("7");
  });

  it("clicking an option calls onChange", () => {
    const onChange = vi.fn();
    render(wrap(<EnergySlider value={5} onChange={onChange} />));
    fireEvent.click(screen.getByTestId("energy-option-3"));
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it("shows note textarea when onNoteChange provided", () => {
    render(
      wrap(
        <EnergySlider
          value={5}
          onChange={() => {}}
          note=""
          onNoteChange={() => {}}
        />
      )
    );
    expect(screen.getByTestId("energy-note")).toBeInTheDocument();
  });

  it("shows submit button when onSubmit provided and triggers it", () => {
    const onSubmit = vi.fn();
    render(
      wrap(
        <EnergySlider value={5} onChange={() => {}} onSubmit={onSubmit} />
      )
    );
    const btn = screen.getByTestId("energy-submit");
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(onSubmit).toHaveBeenCalled();
  });

  it("disables submit when isSubmitting", () => {
    render(
      wrap(
        <EnergySlider
          value={5}
          onChange={() => {}}
          onSubmit={() => {}}
          isSubmitting
        />
      )
    );
    expect(screen.getByTestId("energy-submit")).toBeDisabled();
  });
});
