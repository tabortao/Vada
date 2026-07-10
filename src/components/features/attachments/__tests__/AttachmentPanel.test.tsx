/**
 * AttachmentPanel 组件测试
 *
 * v1.8.0 改动：
 * - 移除 Tauri 原生拖拽上传（dragDropEnabled=false 后失效），相关测试删除
 * - 新增 inline 重命名功能，新增对应测试
 *
 * v2.2.9 改动：
 * - 删除附件加确认对话框（Tauri ask 插件），更新删除按钮测试
 *
 * 覆盖：
 * - 空附件渲染占位
 * - 附件项渲染（文件名 / 缩略图）
 * - 点击上传按钮触发文件选择器
 * - 删除按钮触发 mutation（确认后）
 * - 传入 taskId 时透传给 upload
 * - 进入重命名模式 + 输入新名 + Enter 提交触发 mutation
 * - 重命名按 Esc 取消
 * - 重命名按确认按钮提交
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AttachmentPanel } from "../AttachmentPanel";

const mockList = vi.fn();
const mockUpload = vi.fn();
const mockDelete = vi.fn();
const mockOpenAttachment = vi.fn();
const mockOpenAttachmentLocation = vi.fn();
const mockRename = vi.fn();
const mockOpenDialog = vi.fn();
const mockOpenExternal = vi.fn();
const mockAsk = vi.fn();
const mockConvertFileSrc = vi.fn((p: string) => `asset://${p}`);

vi.mock("@/hooks/useAttachments", () => ({
  useAttachmentList: (filter: { project_id?: string }) => ({
    data: mockList(filter),
    isLoading: false,
  }),
  useUploadAttachment: () => ({
    mutateAsync: mockUpload,
    isPending: false,
  }),
  useDeleteAttachment: () => ({
    mutateAsync: mockDelete,
    isPending: false,
  }),
  useOpenAttachment: () => ({
    mutateAsync: mockOpenAttachment,
    isPending: false,
  }),
  useOpenAttachmentLocation: () => ({
    mutateAsync: mockOpenAttachmentLocation,
    isPending: false,
  }),
  useRenameAttachment: () => ({
    mutateAsync: mockRename,
    isPending: false,
  }),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: (...args: unknown[]) => mockOpenDialog(...args),
  ask: (...args: unknown[]) => mockAsk(...args),
}));

vi.mock("@/lib/system", () => ({
  utilOpen: (...args: unknown[]) => mockOpenExternal(...args),
}));

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (p: string) => mockConvertFileSrc(p),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

const sampleAttachment = {
  id: "a1",
  task_id: null,
  project_id: "p1",
  file_name: "report.pdf",
  relative_path: "资料/report.pdf",
  absolute_path: "C:/data/report.pdf",
  file_size: 102400,
  mime_type: "application/pdf",
  category: "reference",
  added_at: "2026-07-08T10:00:00Z",
  added_by: null,
};

beforeEach(() => {
  mockList.mockReset();
  mockUpload.mockReset();
  mockDelete.mockReset();
  mockOpenAttachment.mockReset();
  mockRename.mockReset();
  mockOpenDialog.mockReset();
  mockOpenExternal.mockReset();
  mockAsk.mockReset();
  // 默认 ask 返回 true（用户确认），保证现有"点击删除直接调用 mutation"测试不需要再改
  mockAsk.mockResolvedValue(true);
  mockConvertFileSrc.mockClear();
});

describe("AttachmentPanel", () => {
  it("renders empty state when no attachments", () => {
    mockList.mockReturnValue([]);
    render(wrap(<AttachmentPanel projectId="p1" />));
    expect(screen.getByText("项目附件")).toBeInTheDocument();
    expect(screen.getByTestId("attachment-empty")).toBeInTheDocument();
  });

  it("renders attachment items", () => {
    mockList.mockReturnValue([sampleAttachment]);
    render(wrap(<AttachmentPanel projectId="p1" />));
    expect(screen.getByTestId("attachment-item")).toBeInTheDocument();
    expect(screen.getByText("report.pdf")).toBeInTheDocument();
  });

  it("clicking upload opens dialog and uploads", async () => {
    mockList.mockReturnValue([]);
    mockOpenDialog.mockResolvedValue("C:/Users/me/file.pdf");
    mockUpload.mockResolvedValue({});
    render(wrap(<AttachmentPanel projectId="p1" />));
    fireEvent.click(screen.getByTestId("attachment-upload"));
    await waitFor(() => {
      expect(mockOpenDialog).toHaveBeenCalled();
      expect(mockUpload).toHaveBeenCalledWith({
        project_id: "p1",
        task_id: null,
        source_path: "C:/Users/me/file.pdf",
        category: "reference",
      });
    });
  });

  it("clicking delete triggers mutation (after confirm)", async () => {
    mockList.mockReturnValue([sampleAttachment]);
    mockDelete.mockResolvedValue(undefined);
    render(wrap(<AttachmentPanel projectId="p1" />));
    fireEvent.click(screen.getByTestId("attachment-delete"));
    // v2.2.9：删除前必须弹 ask 确认对话框
    await waitFor(() => {
      expect(mockAsk).toHaveBeenCalledWith(
        expect.stringContaining("report.pdf"),
        expect.objectContaining({ kind: "warning" })
      );
    });
    await waitFor(() => {
      expect(mockDelete).toHaveBeenCalledWith("a1");
    });
  });

  it("点击删除 + 用户取消时不应调用 mutation（防误删）", async () => {
    mockList.mockReturnValue([sampleAttachment]);
    mockAsk.mockResolvedValue(false); // 用户在确认框点了"取消"
    render(wrap(<AttachmentPanel projectId="p1" />));
    fireEvent.click(screen.getByTestId("attachment-delete"));
    await waitFor(() => {
      expect(mockAsk).toHaveBeenCalled();
    });
    // 等待可能的异步 mutation 调用，再断言
    await new Promise((r) => setTimeout(r, 50));
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("passes taskId to upload", async () => {
    mockList.mockReturnValue([]);
    mockOpenDialog.mockResolvedValue("C:/file.docx");
    mockUpload.mockResolvedValue({});
    render(wrap(<AttachmentPanel projectId="p1" taskId="t1" />));
    fireEvent.click(screen.getByTestId("attachment-upload"));
    await waitFor(() => {
      expect(mockUpload).toHaveBeenCalledWith(
        expect.objectContaining({ task_id: "t1" })
      );
    });
  });
});

describe("AttachmentPanel - rename (v1.8.0)", () => {
  it("点击重命名按钮进入编辑模式并填充当前文件名", () => {
    mockList.mockReturnValue([sampleAttachment]);
    render(wrap(<AttachmentPanel projectId="p1" />));
    fireEvent.click(screen.getByTestId("attachment-rename"));
    const input = screen.getByTestId("attachment-rename-input") as HTMLInputElement;
    expect(input).toBeInTheDocument();
    expect(input.value).toBe("report.pdf");
    // 确认 / 取消按钮可见
    expect(screen.getByTestId("attachment-rename-confirm")).toBeInTheDocument();
    expect(screen.getByTestId("attachment-rename-cancel")).toBeInTheDocument();
  });

  it("Enter 提交重命名触发 mutation", async () => {
    mockList.mockReturnValue([sampleAttachment]);
    mockRename.mockResolvedValue({});
    render(wrap(<AttachmentPanel projectId="p1" />));
    fireEvent.click(screen.getByTestId("attachment-rename"));
    const input = screen.getByTestId("attachment-rename-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "renamed.pdf" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockRename).toHaveBeenCalledWith({ id: "a1", newName: "renamed.pdf" });
    });
    // 成功后退出编辑模式
    await waitFor(() => {
      expect(screen.queryByTestId("attachment-rename-input")).not.toBeInTheDocument();
    });
  });

  it("Esc 取消重命名不触发 mutation", () => {
    mockList.mockReturnValue([sampleAttachment]);
    render(wrap(<AttachmentPanel projectId="p1" />));
    fireEvent.click(screen.getByTestId("attachment-rename"));
    const input = screen.getByTestId("attachment-rename-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "renamed.pdf" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(mockRename).not.toHaveBeenCalled();
    expect(screen.queryByTestId("attachment-rename-input")).not.toBeInTheDocument();
  });

  it("确认按钮提交重命名", async () => {
    mockList.mockReturnValue([sampleAttachment]);
    mockRename.mockResolvedValue({});
    render(wrap(<AttachmentPanel projectId="p1" />));
    fireEvent.click(screen.getByTestId("attachment-rename"));
    const input = screen.getByTestId("attachment-rename-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "renamed.pdf" } });
    fireEvent.click(screen.getByTestId("attachment-rename-confirm"));
    await waitFor(() => {
      expect(mockRename).toHaveBeenCalledWith({ id: "a1", newName: "renamed.pdf" });
    });
  });

  it("空名称时确认按钮禁用", () => {
    mockList.mockReturnValue([sampleAttachment]);
    render(wrap(<AttachmentPanel projectId="p1" />));
    fireEvent.click(screen.getByTestId("attachment-rename"));
    const input = screen.getByTestId("attachment-rename-input") as HTMLInputElement;
    // 清空输入
    fireEvent.change(input, { target: { value: "" } });
    expect(screen.getByTestId("attachment-rename-confirm")).toBeDisabled();
  });
});
