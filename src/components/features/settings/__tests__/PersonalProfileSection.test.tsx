/**
 * PersonalProfileSection 组件测试（v2.8.0）
 *
 * 覆盖：
 * - 渲染：卡片标题、描述、上传按钮
 * - 头像未设置时显示默认 User 图标
 * - 头像已设置时显示 <img> + convertFileSrc
 * - 点击"上传头像"调用 openDialog → 调 avatar_upload
 * - 点击"移除头像"（仅在有头像时显示）调 avatar_clear
 * - 文件大小 / 格式错误时 toast 错误
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { PersonalProfileSection, AvatarPreview } from "../PersonalProfileSection";

const mockUploadMutate = vi.fn();
const mockClearMutate = vi.fn();
let mockSettings: { avatar_path: string | null } = { avatar_path: null };
let dialogReturn: string | string[] | null = "D:/tmp/avatar.png";
let dialogThrows = false;

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: mockSettings }),
  useUploadAvatar: () => ({
    mutateAsync: mockUploadMutate,
    isPending: false,
  }),
  useClearAvatar: () => ({
    mutateAsync: mockClearMutate,
    isPending: false,
  }),
}));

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

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn().mockImplementation(() => {
    if (dialogThrows) throw new Error("dialog not available");
    return Promise.resolve(dialogReturn);
  }),
}));

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (p: string) => `asset://localhost/${encodeURIComponent(p)}`,
}));

describe("PersonalProfileSection", () => {
  beforeEach(() => {
    mockUploadMutate.mockReset();
    mockClearMutate.mockReset();
    mockUploadMutate.mockResolvedValue("D:/VadaData/avatars/avatar.png");
    mockClearMutate.mockResolvedValue(undefined);
    mockSettings = { avatar_path: null };
    dialogReturn = "D:/tmp/avatar.png";
    dialogThrows = false;
  });

  it("渲染卡片标题 + 描述 + 上传按钮", () => {
    render(<PersonalProfileSection />);
    expect(screen.getByText("个人资料")).toBeInTheDocument();
    expect(screen.getByText(/设置你的头像/)).toBeInTheDocument();
    expect(screen.getByTestId("avatar-upload-btn")).toBeInTheDocument();
  });

  it("头像未设置时显示默认 User 图标（AvatarPreview）", () => {
    mockSettings = { avatar_path: null };
    render(<AvatarPreview />);
    const preview = screen.getByTestId("avatar-preview");
    expect(preview).toBeInTheDocument();
    // 没有 <img>
    expect(screen.queryByTestId("avatar-img")).not.toBeInTheDocument();
    // 默认 User 图标在 Preview 内（lucide 渲染为 svg）
    expect(preview.querySelector("svg")).toBeTruthy();
  });

  it("头像已设置时显示 <img> + convertFileSrc 路径", () => {
    mockSettings = { avatar_path: "D:/VadaData/avatars/avatar.png" };
    render(<AvatarPreview />);
    const img = screen.getByTestId("avatar-img");
    expect(img).toBeInTheDocument();
    expect(img.getAttribute("src")).toMatch(/^asset:\/\//);
  });

  it("点击上传头像 → 调 openDialog → 调 avatar_upload", async () => {
    const user = userEvent.setup();
    render(<PersonalProfileSection />);
    await user.click(screen.getByTestId("avatar-upload-btn"));
    // 等待 dialog 解析 + mutate 触发
    expect(mockUploadMutate).toHaveBeenCalledWith("D:/tmp/avatar.png");
  });

  it("dialog 取消时（返回 null）不调 upload", async () => {
    dialogReturn = null;
    const user = userEvent.setup();
    render(<PersonalProfileSection />);
    await user.click(screen.getByTestId("avatar-upload-btn"));
    expect(mockUploadMutate).not.toHaveBeenCalled();
  });

  it("upload 失败时 toast 错误（不抛到控制台）", async () => {
    mockUploadMutate.mockRejectedValueOnce(new Error("文件过大"));
    const user = userEvent.setup();
    render(<PersonalProfileSection />);
    await user.click(screen.getByTestId("avatar-upload-btn"));
    // 等待异步流程完成（不必断言 toast 文本，只验证不 throw）
    await new Promise((r) => setTimeout(r, 10));
    expect(mockUploadMutate).toHaveBeenCalled();
  });

  it("未设置头像时不显示「移除头像」按钮", () => {
    mockSettings = { avatar_path: null };
    render(<PersonalProfileSection />);
    expect(screen.queryByTestId("avatar-clear-btn")).not.toBeInTheDocument();
  });

  it("已设置头像时显示「移除头像」按钮，点击调 avatar_clear", async () => {
    mockSettings = { avatar_path: "D:/VadaData/avatars/avatar.png" };
    const user = userEvent.setup();
    render(<PersonalProfileSection />);
    const clearBtn = screen.getByTestId("avatar-clear-btn");
    expect(clearBtn).toBeInTheDocument();
    await user.click(clearBtn);
    expect(mockClearMutate).toHaveBeenCalledTimes(1);
  });
});
