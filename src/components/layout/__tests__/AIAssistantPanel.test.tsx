/**
 * AIAssistantPanel 拖拽调宽测试（v2.26.1 / T-3094-4）
 *
 * 覆盖：
 * 1. localStorage 读取：mock 380px → 初始宽度 = 380
 * 2. localStorage 解析失败 → fallback 320
 * 3. mouseDown → mouseMove 100px → 宽度 = startWidth + 100（面板在右，往左拖 = 加宽）
 * 4. width 变化 500ms 后写入 localStorage
 * 5. clamp 下限 280：拖到极小 → 实际 280
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { AIAssistantPanel } from "../AIAssistantPanel";

vi.mock("@/stores/ui", () => ({
  useUIStore: () => ({
    aiPanelOpen: true,
    setAiPanelOpen: vi.fn(),
  }),
}));

describe("AIAssistantPanel - v2.26.1 / T-3094-4 拖拽调宽", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });

  function getAside(): HTMLElement {
    return screen.getByTestId("ai-panel");
  }

  it("初始宽度从 localStorage 读取 (380px)", () => {
    window.localStorage.setItem("vada-ai-panel-width", "380");
    render(<AIAssistantPanel />);
    expect(getAside().style.width).toBe("380px");
  });

  it("localStorage 解析失败时 fallback 320", () => {
    window.localStorage.setItem("vada-ai-panel-width", "abc");
    render(<AIAssistantPanel />);
    expect(getAside().style.width).toBe("320px");
  });

  it("localStorage 越界 (1000px) → clamp 到 MAX 720", () => {
    window.localStorage.setItem("vada-ai-panel-width", "1000");
    render(<AIAssistantPanel />);
    expect(getAside().style.width).toBe("720px");
  });

  it("mouseDown + mouseMove 100px → 宽度增加 100 (320→420)", () => {
    render(<AIAssistantPanel />);
    const handle = screen.getByTestId("ai-panel-resize-handle");
    fireEvent.mouseDown(handle, { clientX: 500 });
    // 往左拖 100px（clientX 减小）→ 面板加宽
    fireEvent.mouseMove(window, { clientX: 400 });
    fireEvent.mouseUp(window);
    expect(getAside().style.width).toBe("420px");
  });

  it("width 变化 500ms 后写入 localStorage", () => {
    render(<AIAssistantPanel />);
    const handle = screen.getByTestId("ai-panel-resize-handle");
    fireEvent.mouseDown(handle, { clientX: 500 });
    fireEvent.mouseMove(window, { clientX: 300 });
    fireEvent.mouseUp(window);
    // 立即查：未到 500ms，未写入
    expect(window.localStorage.getItem("vada-ai-panel-width")).toBeNull();
    // 推进 500ms
    act(() => vi.advanceTimersByTime(500));
    expect(window.localStorage.getItem("vada-ai-panel-width")).toBe("520");
  });

  it("clamp 下限 280：往右拖动 → 实际 280", () => {
    render(<AIAssistantPanel />);
    const handle = screen.getByTestId("ai-panel-resize-handle");
    fireEvent.mouseDown(handle, { clientX: 500 });
    // 往右拖 500px（clientX 增大）→ delta = 500-500 = 0（不减）；再往右 200 → delta 变负
    // 起点 width 320，拖 200px 到右边 → 320 - 200 = 120 → clamp 到 280
    fireEvent.mouseMove(window, { clientX: 700 });
    fireEvent.mouseUp(window);
    expect(getAside().style.width).toBe("280px");
  });
});
