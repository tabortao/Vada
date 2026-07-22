/**
 * CLISection 组件测试（v2.10.1）
 *
 * 覆盖：
 * - 渲染：标题、说明、状态指示、路径展示、3 种启用方式
 * - CLI 存在时显示「CLI 已就绪」
 * - CLI 不存在时显示「CLI 二进制未找到」+ 警告
 * - 点击「复制」按钮调用 navigator.clipboard.writeText
 * - 点击「在文件管理器中打开」调 util_open
 * - 加载中状态显示「检测中…」
 * - 错误状态显示「无法获取 CLI 路径」
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { CLISection } from "../CLISection";

// ---- Mock 数据 ----
const mockCall = vi.fn();
let mockCliInfo: {
  cli_dir: string;
  cli_path: string;
  exists: boolean;
  main_path: string;
} | null = null;
let mockQueryError: Error | null = null;
let mockQueryLoading = false;

const mockWriteText = vi.fn();
const mockExecCommand = vi.fn();

vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

// 用一个简化的 useQuery mock：直接返回受控状态
vi.mock("@tanstack/react-query", async () => {
  const actual = await vi.importActual<typeof import("@tanstack/react-query")>(
    "@tanstack/react-query"
  );
  return {
    ...actual,
    useQuery: () => ({
      data: mockCliInfo,
      isLoading: mockQueryLoading,
      isError: mockQueryError !== null,
      error: mockQueryError,
    }),
  };
});

// vi.mock 的 factory 会被 hoisted 到文件顶部，factory 内不能引用模块顶层
// 尚未初始化的 const；用 vi.hoisted 把可变对象提前到 mock 之前定义。
const { mockToast } = vi.hoisted(() => ({
  mockToast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: mockToast,
}));

// Mock Card / Button / Separator 简化测试
vi.mock("@/components/ui/card", () => ({
  Card: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => (
    <div data-testid={props["data-testid"] as string} {...props}>
      {children}
    </div>
  ),
  CardHeader: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  CardTitle: ({ children }: React.PropsWithChildren) => <h3>{children}</h3>,
  CardDescription: ({ children }: React.PropsWithChildren) => <p>{children}</p>,
  CardContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    onClick,
    disabled,
    ...rest
  }: React.PropsWithChildren<
    { onClick?: () => void; disabled?: boolean } & Record<string, unknown>
  >) => (
    <button onClick={onClick} disabled={disabled} {...rest}>
      {children}
    </button>
  ),
}));

vi.mock("@/components/ui/separator", () => ({
  Separator: () => <hr data-testid="separator" />,
}));

vi.mock("@/lib/cn", () => ({
  cn: (...args: Array<string | false | null | undefined>) => args.filter(Boolean).join(" "),
}));

// ---- Helpers ----
function renderSection() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  // 每次 render 重新 stub navigator：jsdom 26+ 的 navigator.clipboard 是
  // cached 原生 Clipboard 实例，Object.defineProperty/spyOn 静默失败，
  // 唯一可靠方式是 stub 整个 navigator。React 渲染可能在 render 过程中触发
  // navigator 重新求值，所以必须在 render 前 + render 函数内重设。
  vi.stubGlobal(
    "navigator",
    Object.assign({}, globalThis.navigator, {
      clipboard: { writeText: mockWriteText },
    }),
  );
  return render(
    <QueryClientProvider client={client}>
      <CLISection />
    </QueryClientProvider>
  );
}

// ---- 用例 ----
describe("CLISection", () => {
  beforeEach(() => {
    mockCall.mockReset();
    mockWriteText.mockReset();
    mockExecCommand.mockReset();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
    mockCliInfo = {
      cli_dir: "C:\\Program Files\\Vada\\cli",
      cli_path: "C:\\Program Files\\Vada\\cli\\vada.exe",
      exists: true,
      main_path: "C:\\Program Files\\Vada\\Vada.exe",
    };
    mockQueryError = null;
    mockQueryLoading = false;
    // jsdom 26+ 原生实现 Clipboard 类，navigator.clipboard.writeText 是 native 函数
    // vi.spyOn / Object.defineProperty 对 native non-configurable 静默失败
    // 实际 mock 在 renderSection() 内通过 vi.stubGlobal 完成
    document.execCommand = mockExecCommand.mockReturnValue(true);
  });

  it("渲染卡片标题 + 描述 + 测试标识", () => {
    renderSection();
    expect(screen.getByText("CLI 工具")).toBeInTheDocument();
    // 用 data-testid 精确匹配：CLISection 卡片容器
    expect(screen.getByTestId("settings-cli-section")).toBeInTheDocument();
    // CardDescription 内部含 strong 元素，function matcher 在嵌套子元素多次匹配
    // 改用 queryByText + 全文档级别断言
    expect(
      screen.getByTestId("settings-cli-section").textContent,
    ).toContain("v2.10.1 起");
    expect(
      screen.getByTestId("settings-cli-section").textContent,
    ).toContain("自动加入 PATH");
  });

  it("CLI 存在时显示「CLI 已就绪」", () => {
    renderSection();
    expect(screen.getByText("CLI 已就绪")).toBeInTheDocument();
  });

  it("CLI 不存在时显示「CLI 二进制未找到」+ 警告条", () => {
    mockCliInfo = { ...mockCliInfo!, exists: false };
    renderSection();
    expect(screen.getByText("CLI 二进制未找到")).toBeInTheDocument();
    // 警告条提示用户重新安装
    expect(screen.getByText(/重新运行安装包/)).toBeInTheDocument();
  });

  it("加载中显示「检测中…」", () => {
    mockQueryLoading = true;
    mockCliInfo = null;
    renderSection();
    expect(screen.getByText("检测中…")).toBeInTheDocument();
  });

  it("IPC 失败时显示「无法获取 CLI 路径」", () => {
    mockCliInfo = null;
    mockQueryError = new Error("IPC 失败");
    renderSection();
    expect(screen.getByText("无法获取 CLI 路径")).toBeInTheDocument();
  });

  it("展示 CLI 目录与完整路径", () => {
    renderSection();
    const dirEl = screen.getByTestId("settings-cli-dir");
    expect(dirEl.textContent).toBe("C:\\Program Files\\Vada\\cli");
    const pathEl = screen.getByTestId("settings-cli-path");
    expect(pathEl.textContent).toBe("C:\\Program Files\\Vada\\cli\\vada.exe");
  });

  it("点击「复制 CLI 目录」按钮调 clipboard.writeText 并 toast 成功", async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByTestId("settings-cli-dir-copy"));
    await waitFor(() => {
      expect(mockWriteText).toHaveBeenCalledWith("C:\\Program Files\\Vada\\cli");
    });
    expect(mockToast.success).toHaveBeenCalledWith("已复制到剪贴板");
  });

  it("点击「复制 CLI 完整路径」按钮调 clipboard.writeText", async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByTestId("settings-cli-path-copy"));
    await waitFor(() => {
      expect(mockWriteText).toHaveBeenCalledWith(
        "C:\\Program Files\\Vada\\cli\\vada.exe",
      );
    });
  });

  it("clipboard 失败时回退到 execCommand + 仍 toast 成功", async () => {
    mockWriteText.mockRejectedValueOnce(new Error("clipboard blocked"));
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByTestId("settings-cli-dir-copy"));
    await waitFor(() => {
      expect(mockExecCommand).toHaveBeenCalledWith("copy");
    });
    expect(mockToast.success).toHaveBeenCalledWith("已复制到剪贴板");
  });

  it("clipboard + execCommand 都失败时 toast error", async () => {
    mockWriteText.mockRejectedValueOnce(new Error("clipboard blocked"));
    mockExecCommand.mockReturnValue(false);
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByTestId("settings-cli-dir-copy"));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith("复制失败，请手动选取");
    });
  });

  it("点击「在文件管理器中打开」调 util_open", async () => {
    mockCall.mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByTestId("settings-cli-open-dir"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("util_open", {
        path: "C:\\Program Files\\Vada\\cli",
      });
    });
  });

  it("util_open 失败时 toast 错误", async () => {
    mockCall.mockRejectedValueOnce(new Error("文件管理器启动失败"));
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByTestId("settings-cli-open-dir"));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith(
        expect.stringContaining("打开目录失败"),
      );
    });
  });

  it("3 种手动启用方式都存在", () => {
    renderSection();
    expect(screen.getByText(/添加到当前用户的 PATH/)).toBeInTheDocument();
    expect(screen.getByText(/添加到机器级 PATH/)).toBeInTheDocument();
    expect(screen.getByText(/不改 PATH · 直接用绝对路径调用/)).toBeInTheDocument();
  });

  it("绝对路径示例包含 CLI 完整路径", () => {
    renderSection();
    // 第三个 pre 块里有绝对路径示例
    const pre = screen.getAllByText(/C:\\Program Files\\Vada\\cli\\vada.exe/);
    expect(pre.length).toBeGreaterThanOrEqual(1);
  });
});
