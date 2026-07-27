/**
 * AboutSection 单元测试（v2.25.0）
 *
 * 覆盖 [AboutSection](file:///d:/Code/Rust/Vada/src/components/features/settings/AboutSection.tsx)：
 * 1. 渲染：Card 标题 + 项目名 + 标语 + 版本号 + GitHub 行 + 6 条关键特性 + 版权
 * 2. 版本号异步加载：`getVersion()` 成功后渲染 `v{version}`（去除初始 `…`）
 * 3. 版本号加载失败：回退显示 `unknown`
 * 4. 「打开」按钮点击 → 调 `@tauri-apps/plugin-shell.open()` 打开 GitHub URL
 * 5. plugin-shell 打开失败 → fallback 到 `window.open()`
 * 6. 「复制」按钮点击 → 调 `navigator.clipboard.writeText()` + 切换为 Check 图标
 * 7. 6 条关键特性都正确渲染
 * 8. 不接 props（静态展示）：由父组件 Settings.tsx 直接挂载
 *
 * Mock 策略：
 * - @tauri-apps/api/app::getVersion：返回受控 mock
 * - @tauri-apps/plugin-shell::open：返回受控 mock
 * - navigator.clipboard.writeText：返回受控 mock
 * - Card / Button / Separator 组件 mock：保留 data-testid 透传
 */

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
  cleanup,
} from "@testing-library/react";
import { AboutSection } from "../AboutSection";

// ---- mock @tauri-apps/api/app ----

const mockGetVersion = vi.fn();

vi.mock("@tauri-apps/api/app", () => ({
  getVersion: () => mockGetVersion(),
}));

// ---- mock @tauri-apps/plugin-shell ----

const mockShellOpen = vi.fn();

vi.mock("@tauri-apps/plugin-shell", () => ({
  open: (url: string) => mockShellOpen(url),
}));

// ---- mock UI 组件（保留 data-testid 透传） ----

vi.mock("@/components/ui/card", () => ({
  Card: ({ children, ...props }: { children: React.ReactNode; "data-testid"?: string }) => (
    <div data-testid={props["data-testid"]}>{children}</div>
  ),
  CardHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardTitle: ({ children }: { children: React.ReactNode }) => <h3>{children}</h3>,
  CardDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  CardContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    onClick,
    disabled,
    ...rest
  }: {
    children: React.ReactNode;
    onClick?: (e: React.MouseEvent) => void;
    disabled?: boolean;
    "data-testid"?: string;
  }) => (
    <button onClick={onClick} disabled={disabled} data-testid={rest["data-testid"]}>
      {children}
    </button>
  ),
}));

vi.mock("@/components/ui/separator", () => ({
  Separator: () => <hr data-testid="about-separator" />,
}));

// ---- 每个测试前重置 mock ----

beforeEach(() => {
  mockGetVersion.mockReset();
  mockShellOpen.mockReset();
  // 默认 getVersion 返回稳定版本号
  mockGetVersion.mockResolvedValue("2.25.0");
  // 默认 plugin-shell 打开成功
  mockShellOpen.mockResolvedValue(undefined);
  // jsdom 中可能没有 clipboard，stub 一个
  if (!navigator.clipboard) {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      writable: true,
    });
  }
});

afterEach(() => {
  cleanup();
});

// ---- 测试 ----

describe("AboutSection（v2.25.0）", () => {
  it("1. 渲染：Card + 项目名 + 标语 + 版本号 + GitHub 行 + 6 条关键特性 + 版权", async () => {
    render(<AboutSection />);
    const card = screen.getByTestId("settings-about-section");
    expect(card).toBeInTheDocument();

    // 标题
    expect(within(card).getByText("关于 Vada")).toBeInTheDocument();
    expect(within(card).getByText("项目信息与版本")).toBeInTheDocument();

    // Hero 区：项目名 + 标语
    const hero = screen.getByTestId("about-hero");
    expect(hero).toBeInTheDocument();
    expect(hero.textContent).toContain("Vada");
    expect(hero.textContent).toContain("本地优先的 AI 增强项目全生命周期管理工具");

    // 版本号（异步加载完成后）
    await waitFor(() => {
      expect(screen.getByTestId("about-version").textContent).toBe("v2.25.0");
    });

    // GitHub 行
    const githubRow = screen.getByTestId("about-github-row");
    expect(githubRow).toBeInTheDocument();
    expect(githubRow.textContent).toContain("https://github.com/tabortao/Vada");
    expect(screen.getByTestId("about-open-github-btn")).toBeInTheDocument();
    expect(screen.getByTestId("about-copy-btn")).toBeInTheDocument();

    // 分隔符
    expect(screen.getByTestId("about-separator")).toBeInTheDocument();

    // 6 条关键特性
    const features = screen.getByTestId("about-features");
    expect(features).toBeInTheDocument();
    const items = features.querySelectorAll("li");
    expect(items.length).toBe(6);

    // 版权
    expect(card.textContent).toContain("© 2026 T先生");
    expect(card.textContent).toContain("MIT License");
  });

  it("2. 版本号异步加载：getVersion() 成功后渲染 v{version}", async () => {
    mockGetVersion.mockResolvedValue("3.0.0");
    render(<AboutSection />);
    // 初始为 …
    expect(screen.getByTestId("about-version").textContent).toBe("v…");
    // 加载完成后
    await waitFor(() => {
      expect(screen.getByTestId("about-version").textContent).toBe("v3.0.0");
    });
    // mock 只被调一次
    expect(mockGetVersion).toHaveBeenCalledTimes(1);
  });

  it("3. 版本号加载失败：回退显示 unknown", async () => {
    mockGetVersion.mockRejectedValue(new Error("IPC 失败"));
    render(<AboutSection />);
    await waitFor(() => {
      expect(screen.getByTestId("about-version").textContent).toBe("vunknown");
    });
  });

  it("4. 「打开」按钮点击 → 调 plugin-shell.open() 打开 GitHub URL", async () => {
    render(<AboutSection />);
    await waitFor(() => {
      expect(screen.getByTestId("about-version").textContent).toBe("v2.25.0");
    });
    fireEvent.click(screen.getByTestId("about-open-github-btn"));
    await waitFor(() => {
      expect(mockShellOpen).toHaveBeenCalledWith("https://github.com/tabortao/Vada");
    });
    expect(mockShellOpen).toHaveBeenCalledTimes(1);
  });

  it("5. plugin-shell 打开失败 → fallback 到 window.open()", async () => {
    mockShellOpen.mockRejectedValue(new Error("not in tauri"));
    const originalWindowOpen = window.open;
    const mockWindowOpen = vi.fn();
    Object.defineProperty(window, "open", {
      configurable: true,
      value: mockWindowOpen,
      writable: true,
    });

    render(<AboutSection />);
    await waitFor(() => {
      expect(screen.getByTestId("about-version").textContent).toBe("v2.25.0");
    });
    fireEvent.click(screen.getByTestId("about-open-github-btn"));
    await waitFor(() => {
      expect(mockWindowOpen).toHaveBeenCalledWith(
        "https://github.com/tabortao/Vada",
        "_blank",
        "noopener,noreferrer",
      );
    });
    // 恢复
    Object.defineProperty(window, "open", {
      configurable: true,
      value: originalWindowOpen,
      writable: true,
    });
  });

  it("6. 「复制」按钮点击 → 调 clipboard.writeText()", async () => {
    const mockWriteText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: mockWriteText },
      writable: true,
    });

    render(<AboutSection />);
    await waitFor(() => {
      expect(screen.getByTestId("about-version").textContent).toBe("v2.25.0");
    });
    fireEvent.click(screen.getByTestId("about-copy-btn"));
    await waitFor(() => {
      expect(mockWriteText).toHaveBeenCalledWith("https://github.com/tabortao/Vada");
    });
    expect(mockWriteText).toHaveBeenCalledTimes(1);
    // shell open 未触发
    expect(mockShellOpen).not.toHaveBeenCalled();
  });

  it("7. 6 条关键特性都正确渲染（覆盖硬编码列表）", async () => {
    render(<AboutSection />);
    await waitFor(() => {
      expect(screen.getByTestId("about-version").textContent).toBe("v2.25.0");
    });
    const features = screen.getByTestId("about-features");
    const expected = [
      "任务管理",
      "项目与合同",
      "AI 助理",
      "RESTful API + MCP",
      "CLI 工具",
      "本地优先",
    ];
    for (const kw of expected) {
      expect(features.textContent).toContain(kw);
    }
  });

  it("8. 静态展示：不接 props，无 onChange 回调（自包含）", () => {
    // AboutSection 接收 0 个 props，能编译能渲染即视为满足
    expect(() => render(<AboutSection />)).not.toThrow();
  });
});
