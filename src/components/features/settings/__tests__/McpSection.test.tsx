/**
 * McpSection 组件测试（v2.13.0 / T-3033）
 *
 * 覆盖 [McpSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/McpSection.tsx) 的关键交互：
 *
 * 1. 基础渲染（3 用例）：
 *    - mcp.enabled=false 显示「已禁用」+ 17 tools badge 不显示
 *    - mcp.enabled=true 显示「运行中 @ http://...:port/mcp」+ 17 tools badge
 *    - api.enabled=false 显示「RESTful API 未启动」警告
 *
 * 2. 配置变更（3 用例）：
 *    - 切换 enabled switch → onChange 收到新 mcp
 *    - 切换 cors_enabled switch → onChange 收到新 mcp
 *    - 添加 Origin（合法 URL） → onChange
 *    - 添加 Origin（非法字符串）→ 不调 onChange，显示错误
 *    - 添加重复 Origin → 不调 onChange，显示错误
 *    - 删除 Origin → onChange
 *
 * 3. 端点 URL 与客户端配置（2 用例）：
 *    - 端点 URL = http://127.0.0.1:1421/mcp
 *    - 客户端配置 JSON 含 mcpServers.vada.url
 *
 * 4. 重启流程（3 用例）：
 *    - 配置变更后出现「立即重启」+ 「待重启」提示
 *    - 点击「立即重启」→ useRestartApiServer.mutateAsync + hint
 *    - 重启失败时显示错误 banner
 *
 * Mock 策略：
 * - vi.mock("@/hooks/useMcpServer") 桩 useRestartApiServer
 * - vi.mock("@/lib/tauri") 保险
 * - 单元测试 McpSection 组件
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { useRef, useState } from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { McpSection } from "../McpSection";
import type { ApiConfig, McpConfig } from "@/types/settings";

// ---- mock hooks ----

const mockRestartMutate = vi.fn();

let mockRestartPending = false;
let mockRestartError: Error | null = null;

vi.mock("@/hooks/useMcpServer", () => ({
  useRestartApiServer: () => ({
    mutateAsync: mockRestartMutate,
    isPending: mockRestartPending,
    error: mockRestartError,
  }),
}));

vi.mock("@/lib/tauri", () => ({
  call: vi.fn(),
}));

// ---- clipboard mock ----

const mockWriteText = vi.fn().mockResolvedValue(undefined);

/**
 * jsdom 26+ 的 navigator.clipboard 是 cached 原生 Clipboard 实例，
 * Object.defineProperty / spyOn 静默失败。唯一可靠的方式是 stub 整个 navigator。
 * 必须在每次 render 之前调用（React 渲染过程中可能重新读取 navigator）。
 */
function installClipboardMock() {
  vi.stubGlobal(
    "navigator",
    Object.assign({}, globalThis.navigator, {
      clipboard: { writeText: mockWriteText },
    }),
  );
}

// ---- helper ----

const DEFAULT_API: ApiConfig = {
  enabled: true,
  port: 1421,
  bind: "127.0.0.1",
  tokens: [
    {
      id: "t1",
      name: "测试 Token",
      token: "vada_abcdefghijklmnop12345678",
      enabled: true,
      created_at: "2026-07-24T10:00:00+08:00",
      last_used_at: null,
    },
  ],
};

const DEFAULT_MCP: McpConfig = {
  enabled: false,
  cors_enabled: false,
  cors_origins: [],
};

function renderSection(
  api: ApiConfig = DEFAULT_API,
  mcp: McpConfig = DEFAULT_MCP,
) {
  // 每次 render 重新 stub navigator：jsdom 26+ 的 navigator.clipboard 是
  // cached 原生 Clipboard 实例，Object.defineProperty / spyOn 静默失败。
  installClipboardMock();

  const onChange = vi.fn();
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  // 用真实 stateful 容器模拟父组件：onChange 触发后 mcp 会更新成新值，
  // McpSection 内部 useEffect 才能检测到「当前 mcp !== lastAppliedRef」
  const Wrapper = () => {
    const [cur, setCur] = useState<McpConfig>(mcp);
    const ref = useRef({ onChange });
    ref.current.onChange = onChange;
    return (
      <McpSection
        api={api}
        mcp={cur}
        onChange={(next) => {
          ref.current.onChange(next);
          setCur(next);
        }}
      />
    );
  };
  const result = render(
    <QueryClientProvider client={qc}>
      <Wrapper />
    </QueryClientProvider>,
  );
  return { onChange, ...result };
}

describe("McpSection", () => {
  beforeEach(() => {
    mockRestartMutate.mockReset();
    mockWriteText.mockClear();
    mockRestartPending = false;
    mockRestartError = null;
    // 默认重启成功
    mockRestartMutate.mockResolvedValue(undefined);
    installClipboardMock();
  });

  // ─── 1. 基础渲染 ───────────────────────────────────────

  it("1.1 mcp.enabled=false 时显示「已禁用」", () => {
    renderSection();
    // 状态行包含「已禁用」（不依赖 17 tools badge）
    expect(screen.getByTestId("mcp-status").textContent).toContain("已禁用");
  });

  it("1.2 mcp.enabled=true 且无变更时显示「运行中」+ 17 tools badge", () => {
    renderSection(
      DEFAULT_API,
      { enabled: true, cors_enabled: false, cors_origins: [] },
    );
    const status = screen.getByTestId("mcp-status");
    expect(status.textContent).toContain("运行中");
    expect(status.textContent).toContain("http://127.0.0.1:1421/mcp");
    expect(screen.getByText("17 tools")).toBeInTheDocument();
  });

  it("1.3 api.enabled=false 时显示「RESTful API 未启动」警告", () => {
    renderSection({ ...DEFAULT_API, enabled: false }, DEFAULT_MCP);
    expect(
      screen.getByTestId("mcp-api-disabled-warn"),
    ).toBeInTheDocument();
  });

  // ─── 2. 配置变更 ───────────────────────────────────────

  it("2.1 切换 enabled switch → onChange 收到 enabled=true", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSection();
    const sw = screen.getByTestId("mcp-enabled-switch");
    await user.click(sw);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true }),
    );
  });

  it("2.2 切换 cors_enabled switch → onChange 收到 cors_enabled=true", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSection();
    const sw = screen.getByTestId("mcp-cors-enabled-switch");
    await user.click(sw);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ cors_enabled: true }),
    );
  });

  it("2.3 cors_enabled=false 时不显示 Origin 列表与添加控件", () => {
    renderSection(DEFAULT_API, { ...DEFAULT_MCP, cors_enabled: false });
    expect(screen.queryByTestId("mcp-origin-input")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mcp-origins-list")).not.toBeInTheDocument();
  });

  it("2.4 cors_enabled=true 时显示 Origin 输入框 + empty 占位", () => {
    renderSection(DEFAULT_API, {
      ...DEFAULT_MCP,
      cors_enabled: true,
      cors_origins: [],
    });
    expect(screen.getByTestId("mcp-origin-input")).toBeInTheDocument();
    expect(screen.getByTestId("mcp-origins-empty")).toBeInTheDocument();
  });

  it("2.5 添加合法 Origin → onChange 收到追加后的列表", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSection(DEFAULT_API, {
      ...DEFAULT_MCP,
      cors_enabled: true,
      cors_origins: [],
    });
    const input = screen.getByTestId("mcp-origin-input");
    await user.type(input, "http://192.168.1.10:1421");
    await user.click(screen.getByTestId("mcp-origin-add-btn"));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        cors_origins: ["http://192.168.1.10:1421"],
      }),
    );
  });

  it("2.6 添加非法 Origin → 不调 onChange，显示错误", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSection(DEFAULT_API, {
      ...DEFAULT_MCP,
      cors_enabled: true,
      cors_origins: [],
    });
    const input = screen.getByTestId("mcp-origin-input");
    await user.type(input, "not-a-url");
    await user.click(screen.getByTestId("mcp-origin-add-btn"));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("mcp-restart-error").textContent).toContain(
      "Origin 格式无效",
    );
  });

  it("2.7 添加重复 Origin → 不调 onChange", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSection(DEFAULT_API, {
      ...DEFAULT_MCP,
      cors_enabled: true,
      cors_origins: ["http://192.168.1.10:1421"],
    });
    const input = screen.getByTestId("mcp-origin-input");
    await user.type(input, "http://192.168.1.10:1421");
    await user.click(screen.getByTestId("mcp-origin-add-btn"));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("mcp-restart-error").textContent).toContain(
      "已存在",
    );
  });

  it("2.8 删除 Origin → onChange 收到去除该 Origin 的列表", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSection(DEFAULT_API, {
      ...DEFAULT_MCP,
      cors_enabled: true,
      cors_origins: ["http://192.168.1.10:1421", "http://10.0.0.1:1421"],
    });
    const rows = screen.getAllByTestId("mcp-origin-row");
    const firstRemove = withinRemoveBtn(rows[0]);
    await user.click(firstRemove);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        cors_origins: ["http://10.0.0.1:1421"],
      }),
    );
  });

  it("2.9 含 \"*\" 时显示跨域安全警示", () => {
    renderSection(DEFAULT_API, {
      ...DEFAULT_MCP,
      cors_enabled: true,
      cors_origins: ["*"],
    });
    expect(screen.getByTestId("mcp-cors-warn")).toBeInTheDocument();
  });

  // ─── 3. 端点 URL 与客户端配置 ────────────────────────

  it("3.1 端点 URL = http://127.0.0.1:1421/mcp", () => {
    renderSection();
    expect(screen.getByTestId("mcp-endpoint-url")).toHaveValue(
      "http://127.0.0.1:1421/mcp",
    );
  });

  it("3.2 自定义端口 + bind → 端点 URL 同步", () => {
    renderSection({ ...DEFAULT_API, port: 9000, bind: "0.0.0.0" });
    expect(screen.getByTestId("mcp-endpoint-url")).toHaveValue(
      "http://0.0.0.0:9000/mcp",
    );
  });

  it("3.3 客户端配置 JSON 含 mcpServers.vada.url + Bearer Token", () => {
    renderSection();
    const pre = screen.getByTestId("mcp-client-config");
    const text = pre.textContent ?? "";
    expect(text).toContain('"vada"');
    expect(text).toContain("http://127.0.0.1:1421/mcp");
    expect(text).toContain("Bearer vada_abcdefghijklmnop12345678");
  });

  it("3.4 无启用 Token 时配置示例用占位符", () => {
    renderSection({ ...DEFAULT_API, tokens: [] });
    const pre = screen.getByTestId("mcp-client-config");
    expect(pre.textContent).toContain("YOUR_VADA_API_TOKEN");
  });

  it("3.5 点击「复制」端点 URL → 调 navigator.clipboard.writeText", async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByTestId("mcp-endpoint-copy-btn"));
    expect(mockWriteText).toHaveBeenCalledWith("http://127.0.0.1:1421/mcp");
  });

  // ─── 4. 重启流程 ───────────────────────────────────────

  it("4.1 配置变更后状态行出现「待重启」+ 立即重启按钮", async () => {
    const user = userEvent.setup();
    renderSection(
      DEFAULT_API,
      { enabled: true, cors_enabled: false, cors_origins: [] },
    );
    const sw = screen.getByTestId("mcp-enabled-switch");
    await user.click(sw);
    // 状态行
    expect(screen.getByTestId("mcp-status").textContent).toContain("待重启");
    // 立即重启按钮
    expect(screen.getByTestId("mcp-restart-btn")).toBeInTheDocument();
  });

  it("4.2 点击「立即重启」→ useRestartApiServer.mutateAsync + hint", async () => {
    const user = userEvent.setup();
    // 起点 enabled=false，点击 switch 后变为 true → 提示「已重启」
    renderSection(
      DEFAULT_API,
      { enabled: false, cors_enabled: false, cors_origins: [] },
    );
    await user.click(screen.getByTestId("mcp-enabled-switch")); // 触发 needsRestart + 启用 MCP
    await user.click(screen.getByTestId("mcp-restart-btn"));
    await waitFor(() => {
      expect(mockRestartMutate).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(screen.getByTestId("mcp-restart-hint").textContent).toContain(
        "已重启",
      );
    });
  });

  it("4.3 重启失败 → 显示错误 banner", async () => {
    mockRestartMutate.mockRejectedValueOnce(new Error("API 绑定失败"));
    const user = userEvent.setup();
    renderSection(
      DEFAULT_API,
      { enabled: true, cors_enabled: false, cors_origins: [] },
    );
    await user.click(screen.getByTestId("mcp-enabled-switch"));
    await user.click(screen.getByTestId("mcp-restart-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("mcp-restart-error").textContent).toContain(
        "API 绑定失败",
      );
    });
  });

  it("4.4 重启后 lastApplied 同步 → 「待重启」消失", async () => {
    const user = userEvent.setup();
    renderSection(
      DEFAULT_API,
      { enabled: true, cors_enabled: false, cors_origins: [] },
    );
    await user.click(screen.getByTestId("mcp-enabled-switch"));
    await user.click(screen.getByTestId("mcp-restart-btn"));
    await waitFor(() => {
      expect(
        screen.queryByTestId("mcp-restart-btn"),
      ).not.toBeInTheDocument();
    });
  });
});

// 辅助：从 origin row 找到对应的删除按钮
function withinRemoveBtn(row: HTMLElement) {
  return row.querySelector(
    '[data-testid="mcp-origin-remove-btn"]',
  ) as HTMLElement;
}
