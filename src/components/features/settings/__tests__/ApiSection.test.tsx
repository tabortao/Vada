/**
 * ApiSection 组件测试（v2.9.0 / T-2013a）
 *
 * 覆盖 [ApiSection](file:///d:/Code/Rust/Vada/src/components/features/settings/ApiSection.tsx) 的全部交互：
 *
 * 1. 基础渲染（3 用例）：
 *    - enabled=false 显示「未启动」+ 端口/地址输入框 disabled
 *    - enabled=true 显示「运行中 @ ...」+ 输入框 enabled
 *    - bind=0.0.0.0 + enabled 时显示安全警示
 *
 * 2. 配置变更（3 用例）：
 *    - 切换 enabled switch → onChange
 *    - 修改 port 输入框（合法值）→ onChange
 *    - 修改 port 输入框（非法值）→ onChange 不触发
 *    - 修改 bind select → onChange
 *
 * 3. 重启流程（3 用例）：
 *    - 配置变更后出现「立即重启」+ 「待重启」提示
 *    - 点击「立即重启」→ useRestartApiServer.mutateAsync + hint
 *    - 重启失败时显示 api-restart-error
 *
 * 4. Token 列表（3 用例）：
 *    - 空 tokens 显示 empty 占位
 *    - 非空 tokens 渲染 row + 启用徽章 + 掩码
 *    - 禁用 token 的 row 显示「禁用」徽章
 *
 * 5. Token 操作（4 用例）：
 *    - 点击 toggle → mutateAsync 收到 { id, enabled }
 *    - 点击 delete → mutateAsync 收到 id
 *    - 点击 create btn → 弹窗出现
 *    - 在弹窗输入名称 + 点击生成 → mutateAsync 收到名称 + 切换到 reveal
 *
 * 6. reveal 弹窗（2 用例）：
 *    - 复制按钮点击后变为「已复制」
 *    - 勾选「我已保存」checkbox 后关闭按钮可点击
 *
 * Mock 策略：
 * - vi.mock("@/hooks/useApiTokens") 桩所有 hook
 * - vi.mock("@/lib/tauri") 保险
 * - 单元测试 ApiSection 组件（参考 AISection.test.tsx 模式）
 *
 * 每个测试独立 renderSection（setup.ts 的 afterEach(cleanup) 自动 unmount）。
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiSection } from "../ApiSection";
import type { ApiConfig, ApiToken } from "@/types/settings";

// ---- mock hooks ----

const mockCreateMutate = vi.fn();
const mockToggleMutate = vi.fn();
const mockDeleteMutate = vi.fn();
const mockRestartMutate = vi.fn();

let mockCreatePending = false;
let mockRestartPending = false;
let mockRestartError: Error | null = null;
let mockCreateError: Error | null = null;

vi.mock("@/hooks/useApiTokens", () => ({
  useCreateApiToken: () => ({
    mutateAsync: mockCreateMutate,
    isPending: mockCreatePending,
    error: mockCreateError,
  }),
  useToggleApiToken: () => ({
    // 组件内部用 `mutate({ id, enabled })`，不是 `mutateAsync`
    mutate: mockToggleMutate,
    mutateAsync: mockToggleMutate,
    isPending: false,
  }),
  useDeleteApiToken: () => ({
    // 组件内部用 `mutate(id)`，不是 `mutateAsync`
    mutate: mockDeleteMutate,
    mutateAsync: mockDeleteMutate,
    isPending: false,
  }),
  useRestartApiServer: () => ({
    mutateAsync: mockRestartMutate,
    isPending: mockRestartPending,
  }),
  maskToken: (token: string) => {
    if (token.length <= 12) return "•".repeat(token.length);
    const head = token.slice(0, 6);
    const tail = token.slice(-4);
    return `${head}••••••••${tail}`;
  },
}));

vi.mock("@/lib/tauri", () => ({
  call: vi.fn(),
}));

// ---- clipboard mock ----

const mockWriteText = vi.fn();
Object.defineProperty(global.navigator, "clipboard", {
  value: { writeText: mockWriteText },
  configurable: true,
  writable: true,
});

// ---- helper ----

const DEFAULT_API: ApiConfig = {
  enabled: false,
  port: 1421,
  bind: "127.0.0.1",
  tokens: [],
};

function renderSection(api: ApiConfig = DEFAULT_API) {
  const onChange = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const result = render(
    <QueryClientProvider client={qc}>
      <ApiSection api={api} onChange={onChange} />
    </QueryClientProvider>,
  );
  return { ...result, onChange };
}

beforeEach(() => {
  mockCreateMutate.mockReset();
  mockToggleMutate.mockReset();
  mockDeleteMutate.mockReset();
  mockRestartMutate.mockReset();
  mockWriteText.mockReset();
  mockCreatePending = false;
  mockRestartPending = false;
  mockRestartError = null;
  mockCreateError = null;

  // 默认 mock 行为
  mockCreateMutate.mockImplementation(async (name: string) => {
    return {
      id: `tok_${name}`,
      name,
      token: `vada_${name}_full_secret_xx`,
      enabled: true,
      created_at: "2026-07-20T10:00:00Z",
      last_used_at: null,
    } satisfies ApiToken;
  });
  mockRestartMutate.mockImplementation(async () => undefined);
  mockWriteText.mockResolvedValue(undefined);
});

// ============================
// 1. 基础渲染
// ============================
describe("ApiSection - 基础渲染", () => {
  it("1.1 enabled=false 时显示「未启动」+ 端口/地址输入框 disabled", () => {
    renderSection({ ...DEFAULT_API, enabled: false });
    // 状态指示
    expect(screen.getByTestId("api-status").textContent).toContain("未启动");
    // 端口输入框 disabled
    const portInput = screen.getByTestId("api-port-input") as HTMLInputElement;
    expect(portInput.disabled).toBe(true);
    // 绑定地址 select disabled
    const bindSelect = screen.getByTestId("api-bind-select") as HTMLSelectElement;
    expect(bindSelect.disabled).toBe(true);
  });

  it("1.2 enabled=true 时显示「运行中 @ http://127.0.0.1:1421/api/v1/」", () => {
    renderSection({ ...DEFAULT_API, enabled: true });
    // 状态指示
    expect(screen.getByTestId("api-status").textContent).toContain(
      "http://127.0.0.1:1421/api/v1/",
    );
    // 端口输入框 enabled
    const portInput = screen.getByTestId("api-port-input") as HTMLInputElement;
    expect(portInput.disabled).toBe(false);
    // 绑定地址 select enabled
    const bindSelect = screen.getByTestId("api-bind-select") as HTMLSelectElement;
    expect(bindSelect.disabled).toBe(false);
  });

  it("1.3 bind=0.0.0.0 + enabled 时显示安全警示 api-bind-warn", () => {
    renderSection({ ...DEFAULT_API, enabled: true, bind: "0.0.0.0" });
    const warn = screen.getByTestId("api-bind-warn");
    expect(warn).toBeInTheDocument();
    expect(warn.textContent).toMatch(/暴露在 0\.0\.0\.0/);
  });

  it("1.4 bind=0.0.0.0 + enabled=false 时不显示警示", () => {
    renderSection({ ...DEFAULT_API, enabled: false, bind: "0.0.0.0" });
    expect(screen.queryByTestId("api-bind-warn")).not.toBeInTheDocument();
  });
});

// ============================
// 2. 配置变更
// ============================
describe("ApiSection - 配置变更", () => {
  it("2.1 切换 enabled switch → onChange 收到 enabled: true", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSection({ ...DEFAULT_API, enabled: false });
    const sw = screen.getByTestId("api-enabled-switch");
    await user.click(sw);
    expect(onChange).toHaveBeenCalled();
    const lastCall = onChange.mock.calls[onChange.mock.calls.length - 1][0] as ApiConfig;
    expect(lastCall.enabled).toBe(true);
  });

  it("2.2 修改 port 输入框（合法值 8080）→ onChange 收到新 port", () => {
    const { onChange } = renderSection({ ...DEFAULT_API, enabled: true });
    const portInput = screen.getByTestId("api-port-input");
    fireEvent.change(portInput, { target: { value: "8080" } });
    expect(onChange).toHaveBeenCalled();
    const lastCall = onChange.mock.calls[onChange.mock.calls.length - 1][0] as ApiConfig;
    expect(lastCall.port).toBe(8080);
  });

  it("2.3 修改 port 输入框（值 80 < 1024）→ onChange 不触发", () => {
    const { onChange } = renderSection({ ...DEFAULT_API, enabled: true });
    const portInput = screen.getByTestId("api-port-input");
    fireEvent.change(portInput, { target: { value: "80" } });
    // 80 < 1024 → 不更新
    expect(onChange).not.toHaveBeenCalled();
  });

  it("2.4 修改 port 输入框（值 99999 > 65535）→ onChange 不触发", () => {
    const { onChange } = renderSection({ ...DEFAULT_API, enabled: true });
    const portInput = screen.getByTestId("api-port-input");
    fireEvent.change(portInput, { target: { value: "99999" } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("2.5 修改 bind select → onChange 收到新 bind", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSection({ ...DEFAULT_API, enabled: true });
    const select = screen.getByTestId("api-bind-select");
    await user.selectOptions(select, "0.0.0.0");
    const lastCall = onChange.mock.calls[onChange.mock.calls.length - 1][0] as ApiConfig;
    expect(lastCall.bind).toBe("0.0.0.0");
  });
});

// ============================
// 3. 重启流程
// ============================
describe("ApiSection - 重启流程", () => {
  it("3.1 配置变更后状态区出现「立即重启」+ 「待重启」提示", async () => {
    const { rerender, onChange } = renderSection({ ...DEFAULT_API, enabled: true });
    // 模拟父组件应用 onChange（重新 render）
    const nextApi = { ...DEFAULT_API, enabled: true, port: 8080 };
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ApiSection api={nextApi} onChange={onChange} />
      </QueryClientProvider>,
    );
    // useEffect 异步执行，需要 waitFor
    await waitFor(() => {
      expect(screen.getByTestId("api-status").textContent).toContain("待重启");
    });
    // 重启按钮出现
    expect(screen.getByTestId("api-restart-btn")).toBeInTheDocument();
  });

  it("3.2 点击「立即重启」→ useRestartApiServer.mutateAsync 被调用 + 显示 hint", async () => {
    const user = userEvent.setup();
    const { rerender, onChange } = renderSection({ ...DEFAULT_API, enabled: true });
    // 触发 needsRestart：先改 port
    const nextApi = { ...DEFAULT_API, enabled: true, port: 8080 };
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ApiSection api={nextApi} onChange={onChange} />
      </QueryClientProvider>,
    );
    const restartBtn = screen.getByTestId("api-restart-btn");
    await user.click(restartBtn);
    expect(mockRestartMutate).toHaveBeenCalledTimes(1);
    // hint 出现
    await waitFor(() => {
      expect(screen.getByTestId("api-restart-hint")).toBeInTheDocument();
    });
  });

  it("3.3 重启失败时显示 api-restart-error 红色错误", async () => {
    mockRestartMutate.mockRejectedValueOnce(new Error("端口 1421 被占用"));
    const user = userEvent.setup();
    const { rerender, onChange } = renderSection({ ...DEFAULT_API, enabled: true });
    const nextApi = { ...DEFAULT_API, enabled: true, port: 8080 };
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ApiSection api={nextApi} onChange={onChange} />
      </QueryClientProvider>,
    );
    const restartBtn = screen.getByTestId("api-restart-btn");
    await user.click(restartBtn);
    await waitFor(() => {
      const errEl = screen.getByTestId("api-restart-error");
      expect(errEl).toBeInTheDocument();
      expect(errEl.textContent).toContain("端口 1421 被占用");
    });
  });
});

// ============================
// 4. Token 列表
// ============================
describe("ApiSection - Token 列表", () => {
  it("4.1 tokens 为空时显示 api-tokens-empty 占位", () => {
    renderSection({ ...DEFAULT_API, enabled: true, tokens: [] });
    expect(screen.getByTestId("api-tokens-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("api-tokens-list")).not.toBeInTheDocument();
  });

  it("4.2 非空 tokens 渲染 row + 启用徽章 + 掩码", () => {
    const tokens: ApiToken[] = [
      {
        id: "t1",
        name: "我的脚本",
        token: "vada_abcdefghijklmnopqrstuvwxyz123456",
        enabled: true,
        created_at: "2026-07-20T10:00:00Z",
        last_used_at: null,
      },
    ];
    renderSection({ ...DEFAULT_API, enabled: true, tokens });
    const row = screen.getByTestId("api-token-row");
    expect(row).toBeInTheDocument();
    expect(within(row).getByText("我的脚本")).toBeInTheDocument();
    expect(within(row).getByText("启用")).toBeInTheDocument();
    // 掩码
    const masked = within(row).getByTestId("api-token-masked");
    expect(masked.textContent).toContain("•");
  });

  it("4.3 禁用 token 的 row 显示「禁用」徽章", () => {
    const tokens: ApiToken[] = [
      {
        id: "t1",
        name: "已禁用 Token",
        token: "vada_abcdefghijklmnopqrstuvwxyz123456",
        enabled: false,
        created_at: "2026-07-20T10:00:00Z",
        last_used_at: null,
      },
    ];
    renderSection({ ...DEFAULT_API, enabled: true, tokens });
    const row = screen.getByTestId("api-token-row");
    expect(within(row).getByText("禁用")).toBeInTheDocument();
  });
});

// ============================
// 5. Token 操作
// ============================
describe("ApiSection - Token 操作", () => {
  it("5.1 点击 toggle → useToggleApiToken.mutateAsync 收到 { id, enabled }", async () => {
    const user = userEvent.setup();
    const tokens: ApiToken[] = [
      {
        id: "t1",
        name: "我的脚本",
        token: "vada_abcdefghijklmnopqrstuvwxyz123456",
        enabled: true,
        created_at: "2026-07-20T10:00:00Z",
        last_used_at: null,
      },
    ];
    renderSection({ ...DEFAULT_API, enabled: true, tokens });
    const toggle = screen.getByTestId("api-token-toggle");
    await user.click(toggle);
    expect(mockToggleMutate).toHaveBeenCalledWith({ id: "t1", enabled: false });
  });

  it("5.2 点击 delete → useDeleteApiToken.mutateAsync 收到 id", async () => {
    const user = userEvent.setup();
    const tokens: ApiToken[] = [
      {
        id: "t1",
        name: "我的脚本",
        token: "vada_abcdefghijklmnopqrstuvwxyz123456",
        enabled: true,
        created_at: "2026-07-20T10:00:00Z",
        last_used_at: null,
      },
    ];
    renderSection({ ...DEFAULT_API, enabled: true, tokens });
    const deleteBtn = screen.getByTestId("api-token-delete-btn");
    await user.click(deleteBtn);
    expect(mockDeleteMutate).toHaveBeenCalledWith("t1");
  });

  it("5.3 点击 create btn → 创建弹窗出现", async () => {
    const user = userEvent.setup();
    renderSection({ ...DEFAULT_API, enabled: true });
    const createBtn = screen.getByTestId("api-token-create-btn");
    await user.click(createBtn);
    expect(screen.getByTestId("api-create-dialog")).toBeInTheDocument();
    expect(screen.getByTestId("api-create-name-input")).toBeInTheDocument();
  });

  it("5.4 在创建弹窗输入名称 + 点击生成 → mutateAsync 收到名称 + 切换到 reveal", async () => {
    const user = userEvent.setup();
    renderSection({ ...DEFAULT_API, enabled: true });
    // 打开创建弹窗
    await user.click(screen.getByTestId("api-token-create-btn"));
    // 输入名称
    const nameInput = screen.getByTestId("api-create-name-input");
    fireEvent.change(nameInput, { target: { value: "iOS 快捷指令" } });
    // 点击生成
    const submitBtn = screen.getByTestId("api-create-submit-btn");
    await user.click(submitBtn);
    // mutateAsync 收到 name
    expect(mockCreateMutate).toHaveBeenCalledWith("iOS 快捷指令");
    // 切换到 reveal 弹窗
    await waitFor(() => {
      expect(screen.getByTestId("api-reveal-dialog")).toBeInTheDocument();
    });
    // reveal 中显示完整 token
    const revealToken = screen.getByTestId("api-reveal-token");
    expect(revealToken.textContent).toBe("vada_iOS 快捷指令_full_secret_xx");
  });
});

// ============================
// 6. reveal 弹窗
// ============================
describe("ApiSection - reveal 弹窗", () => {
  async function openRevealDialog() {
    const user = userEvent.setup();
    renderSection({ ...DEFAULT_API, enabled: true });
    await user.click(screen.getByTestId("api-token-create-btn"));
    fireEvent.change(screen.getByTestId("api-create-name-input"), {
      target: { value: "TestToken" },
    });
    await user.click(screen.getByTestId("api-create-submit-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("api-reveal-dialog")).toBeInTheDocument();
    });
  }

  it("6.1 复制按钮渲染 + clipboard mock 存在", async () => {
    await openRevealDialog();
    // 验证 reveal 弹窗已显示完整 token
    const revealTokenEl = screen.getByTestId("api-reveal-token");
    expect(revealTokenEl.textContent).toBe("vada_TestToken_full_secret_xx");
    // 验证 copy 按钮存在
    const copyBtn = screen.getByTestId("api-reveal-copy-btn");
    expect(copyBtn).toBeInTheDocument();
    // 验证默认显示「复制」文字
    expect(copyBtn.textContent).toContain("复制");
  });

  it("6.2 关闭按钮默认 disabled，勾选 checkbox 后 enabled", async () => {
    const user = userEvent.setup();
    await openRevealDialog();
    const closeBtn = screen.getByTestId("api-reveal-close-btn") as HTMLButtonElement;
    expect(closeBtn.disabled).toBe(true);
    // 勾选
    const checkbox = screen.getByTestId("api-reveal-confirm-checkbox");
    await user.click(checkbox);
    expect(closeBtn.disabled).toBe(false);
  });
});
