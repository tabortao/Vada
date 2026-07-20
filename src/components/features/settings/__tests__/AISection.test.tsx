/**
 * AISection 组件测试（v2.8.1）
 *
 * 覆盖：
 * - 供应商列表渲染（名称、徽章、启用 Switch、设为激活、删除）
 * - 新增供应商（表单 → onChange 调用）
 * - **v2.8.1：编辑供应商**
 *   - 默认隐藏 API Key（显示圆点）
 *   - 点击「显示」按钮可看到 API Key 原文
 *   - 点击「编辑」按钮展开编辑表单
 *   - 编辑表单预填值
 *   - 编辑后保存触发 onChange（partial 合并）
 *   - 编辑时 API Key 留空 → 保留原值
 *   - 编辑时 name 字段禁用
 *   - 编辑模式点击「取消」还原
 * - **v2.8.1：API Key 可查看**
 *   - 默认显示圆点（不显示明文）
 *   - 切换可见性后显示明文
 */
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AISection, type AiProviderRow } from "../AISection";

// 避免 tauri call 报错
vi.mock("@/lib/tauri", () => ({
  call: vi.fn(),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const sampleProviders: AiProviderRow[] = [
  {
    name: "OpenAI",
    base_url: "https://api.openai.com/v1",
    api_key: "sk-openai-test-1234567890",
    model: "gpt-4o-mini",
    enabled: true,
  },
  {
    name: "DeepSeek",
    base_url: "https://api.deepseek.com/v1",
    api_key: "sk-ds-test-abcdefghij",
    model: "deepseek-chat",
    enabled: false,
  },
];

describe("AISection - 基础列表渲染", () => {
  it("空列表显示提示", () => {
    wrap(<AISection providers={[]} activeAi={null} onChange={vi.fn()} />);
    expect(screen.getByText(/尚未配置 AI 供应商/)).toBeInTheDocument();
  });

  it("渲染所有供应商行（含名称 + 激活徽章）", () => {
    wrap(
      <AISection providers={sampleProviders} activeAi="OpenAI" onChange={vi.fn()} />,
    );
    // 两个供应商行
    expect(screen.getByTestId("ai-provider-OpenAI")).toBeInTheDocument();
    expect(screen.getByTestId("ai-provider-DeepSeek")).toBeInTheDocument();
    // 激活徽章（OpenAI 是激活的）
    expect(within(screen.getByTestId("ai-provider-OpenAI")).getByText("激活")).toBeInTheDocument();
    // 设为激活按钮（仅 DeepSeek 显示，因为它非激活 + 启用...但它是 enabled=false 所以不显示）
    // 实际：enabled=false → 不显示「设为激活」
    expect(
      within(screen.getByTestId("ai-provider-DeepSeek")).queryByText("设为激活"),
    ).not.toBeInTheDocument();
  });

  it("点击 Switch 切换启用状态 → onChange 触发", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={onChange} />);
    // 找到 OpenAI 的 switch
    const openAiToggle = screen.getByTestId("ai-provider-toggle-OpenAI");
    await user.click(openAiToggle);
    // onChange 被调用，OpenAI.enabled 应变为 false
    expect(onChange).toHaveBeenCalled();
    const [newProviders, newActive] = onChange.mock.calls[0];
    expect(newActive).toBe("OpenAI");
    const openAi = newProviders.find((p: AiProviderRow) => p.name === "OpenAI");
    expect(openAi.enabled).toBe(false);
  });

  it("点击删除 → onChange 移除该供应商", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    wrap(
      <AISection providers={sampleProviders} activeAi="OpenAI" onChange={onChange} />,
    );
    await user.click(screen.getByTestId("ai-provider-remove-OpenAI"));
    expect(onChange).toHaveBeenCalled();
    const [newProviders, newActive] = onChange.mock.calls[0];
    expect(newProviders.find((p: AiProviderRow) => p.name === "OpenAI")).toBeUndefined();
    // active 从 OpenAI 切到 DeepSeek（剩下的第一个）
    expect(newActive).toBe("DeepSeek");
  });

  it("点击「设为激活」→ onChange 更新 activeAi", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    // 让 DeepSeek 启用 + 非激活
    const providers = sampleProviders.map((p) =>
      p.name === "DeepSeek" ? { ...p, enabled: true } : p,
    );
    wrap(<AISection providers={providers} activeAi="OpenAI" onChange={onChange} />);
    await user.click(screen.getByTestId("ai-provider-activate-DeepSeek"));
    expect(onChange).toHaveBeenCalled();
    const [newProviders, newActive] = onChange.mock.calls[0];
    expect(newActive).toBe("DeepSeek");
    expect(newProviders).toEqual(providers);
  });
});

describe("AISection - 新增供应商", () => {
  it("点击「新增供应商」显示表单", async () => {
    const user = userEvent.setup();
    wrap(<AISection providers={[]} activeAi={null} onChange={vi.fn()} />);
    await user.click(screen.getByText("新增供应商"));
    // 表单应出现，data-testid="ai-provider-form-add"
    expect(screen.getByTestId("ai-provider-form-add")).toBeInTheDocument();
  });

  it("提交新增表单 → onChange 添加新供应商", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    wrap(<AISection providers={[]} activeAi={null} onChange={onChange} />);
    await user.click(screen.getByText("新增供应商"));
    // 填写表单
    fireEvent.change(screen.getByTestId("ai-provider-form-name-add"), {
      target: { value: "NewProvider" },
    });
    fireEvent.change(screen.getByTestId("ai-provider-form-apikey-add"), {
      target: { value: "sk-new-1234" },
    });
    await user.click(screen.getByTestId("ai-provider-form-submit-add"));
    expect(onChange).toHaveBeenCalled();
    const [newProviders, newActive] = onChange.mock.calls[0];
    expect(newProviders).toHaveLength(1);
    expect(newProviders[0].name).toBe("NewProvider");
    expect(newActive).toBe("NewProvider");
  });
});

describe("AISection - v2.8.1 API Key 可查看", () => {
  it("默认 API Key 显示为圆点", () => {
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={vi.fn()} />);
    // API Key 单元格内容应为圆点
    const keyCell = screen.getByTestId("ai-provider-key-OpenAI");
    expect(keyCell.textContent).toBe("••••••••••••••••"); // 16 个圆点（按 Math.min(20, 16)=16）
  });

  it("点击「显示 API Key」按钮 → 看到原文", async () => {
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={vi.fn()} />);
    await user.click(screen.getByTestId("ai-provider-key-toggle-OpenAI"));
    const keyCell = screen.getByTestId("ai-provider-key-OpenAI");
    expect(keyCell.textContent).toBe("sk-openai-test-1234567890");
  });

  it("再次点击切换为隐藏", async () => {
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={vi.fn()} />);
    const toggle = screen.getByTestId("ai-provider-key-toggle-OpenAI");
    await user.click(toggle);
    expect(screen.getByTestId("ai-provider-key-OpenAI").textContent).toBe(
      "sk-openai-test-1234567890",
    );
    await user.click(toggle);
    expect(screen.getByTestId("ai-provider-key-OpenAI").textContent).toBe(
      "••••••••••••••••",
    );
  });
});

describe("AISection - v2.8.1 编辑供应商", () => {
  it("点击编辑按钮 → 展开编辑表单", async () => {
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={vi.fn()} />);
    await user.click(screen.getByTestId("ai-provider-edit-OpenAI"));
    // 编辑表单应出现
    expect(screen.getByTestId("ai-provider-form-edit")).toBeInTheDocument();
  });

  it("编辑表单预填 initial 值（base_url / model）", async () => {
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={vi.fn()} />);
    await user.click(screen.getByTestId("ai-provider-edit-OpenAI"));
    // base_url / model 预填
    expect((screen.getByTestId("ai-provider-form-baseurl-edit") as HTMLInputElement).value).toBe(
      "https://api.openai.com/v1",
    );
    expect((screen.getByTestId("ai-provider-form-model-edit") as HTMLInputElement).value).toBe(
      "gpt-4o-mini",
    );
  });

  it("编辑模式下 name 字段禁用", async () => {
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={vi.fn()} />);
    await user.click(screen.getByTestId("ai-provider-edit-OpenAI"));
    const nameInput = screen.getByTestId("ai-provider-form-name-edit") as HTMLInputElement;
    expect(nameInput.disabled).toBe(true);
    expect(nameInput.value).toBe("OpenAI");
  });

  it("修改 model + 点击保存 → onChange 触发，model 更新", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={onChange} />);
    await user.click(screen.getByTestId("ai-provider-edit-OpenAI"));
    // 修改 model
    fireEvent.change(screen.getByTestId("ai-provider-form-model-edit"), {
      target: { value: "gpt-4o" },
    });
    await user.click(screen.getByTestId("ai-provider-form-submit-edit"));
    expect(onChange).toHaveBeenCalled();
    const [newProviders] = onChange.mock.calls[0];
    const openAi = newProviders.find((p: AiProviderRow) => p.name === "OpenAI");
    expect(openAi.model).toBe("gpt-4o");
    // api_key 留空 → 保留原值
    expect(openAi.api_key).toBe("sk-openai-test-1234567890");
  });

  it("修改 API Key → 覆盖原值", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={onChange} />);
    await user.click(screen.getByTestId("ai-provider-edit-OpenAI"));
    fireEvent.change(screen.getByTestId("ai-provider-form-apikey-edit"), {
      target: { value: "sk-new-override-key" },
    });
    await user.click(screen.getByTestId("ai-provider-form-submit-edit"));
    const [newProviders] = onChange.mock.calls[0];
    const openAi = newProviders.find((p: AiProviderRow) => p.name === "OpenAI");
    expect(openAi.api_key).toBe("sk-new-override-key");
  });

  it("API Key 留空 → 保留原值（v2.8.1 关键逻辑）", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={onChange} />);
    await user.click(screen.getByTestId("ai-provider-edit-OpenAI"));
    // 不修改 API Key 直接保存
    await user.click(screen.getByTestId("ai-provider-form-submit-edit"));
    const [newProviders] = onChange.mock.calls[0];
    const openAi = newProviders.find((p: AiProviderRow) => p.name === "OpenAI");
    // API Key 留空 → 保留原值
    expect(openAi.api_key).toBe("sk-openai-test-1234567890");
  });

  it("点击「取消」→ 退出编辑模式，onChange 不触发", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={onChange} />);
    await user.click(screen.getByTestId("ai-provider-edit-OpenAI"));
    expect(screen.getByTestId("ai-provider-form-edit")).toBeInTheDocument();
    await user.click(screen.getByTestId("ai-provider-form-cancel-edit"));
    // 表单消失
    expect(screen.queryByTestId("ai-provider-form-edit")).not.toBeInTheDocument();
    // onChange 不应被调用
    expect(onChange).not.toHaveBeenCalled();
  });

  it("编辑表单的 API Key 也支持显示/隐藏", async () => {
    const user = userEvent.setup();
    wrap(<AISection providers={sampleProviders} activeAi="OpenAI" onChange={vi.fn()} />);
    await user.click(screen.getByTestId("ai-provider-edit-OpenAI"));
    // 默认是 password type
    const apiKeyInput = screen.getByTestId("ai-provider-form-apikey-edit") as HTMLInputElement;
    expect(apiKeyInput.type).toBe("password");
    // 点击切换
    await user.click(screen.getByTestId("ai-provider-form-apikey-toggle-edit"));
    expect(apiKeyInput.type).toBe("text");
  });
});
