import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AttachmentPanel } from "../AttachmentPanel";

const mockList = vi.fn();
const mockUpload = vi.fn();
const mockDelete = vi.fn();
const mockOpenAttachment = vi.fn();
const mockOpenDialog = vi.fn();
const mockOpenExternal = vi.fn();
const mockConvertFileSrc = vi.fn((p: string) => `asset://${p}`);
/** 由测试主动调用的 drag-drop 触发器（模拟 getCurrentWebview().onDragDropEvent 的回调） */
const dragDropHandler: { current: ((event: { payload: unknown }) => void) | null } = { current: null };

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
    mutate: mockDelete,
    isPending: false,
  }),
  useOpenAttachment: () => ({
    mutateAsync: mockOpenAttachment,
    isPending: false,
  }),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: (...args: unknown[]) => mockOpenDialog(...args),
}));

vi.mock("@tauri-apps/plugin-shell", () => ({
  open: (...args: unknown[]) => mockOpenExternal(...args),
}));

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (p: string) => mockConvertFileSrc(p),
}));

vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({
    onDragDropEvent: (handler: (event: { payload: unknown }) => void) => {
      dragDropHandler.current = handler;
      return Promise.resolve(() => {
        dragDropHandler.current = null;
      });
    },
  }),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

beforeEach(() => {
  mockList.mockReset();
  mockUpload.mockReset();
  mockDelete.mockReset();
  mockOpenAttachment.mockReset();
  mockOpenDialog.mockReset();
  mockOpenExternal.mockReset();
  mockConvertFileSrc.mockClear();
  dragDropHandler.current = null;
});

describe("AttachmentPanel", () => {
  it("renders empty state when no attachments", () => {
    mockList.mockReturnValue([]);
    render(wrap(<AttachmentPanel projectId="p1" />));
    expect(screen.getByText("项目附件")).toBeInTheDocument();
    expect(screen.getByTestId("attachment-empty")).toBeInTheDocument();
  });

  it("renders attachment items", () => {
    mockList.mockReturnValue([
      {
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
      },
    ]);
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

  it("clicking delete triggers mutation", () => {
    mockList.mockReturnValue([
      {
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
      },
    ]);
    render(wrap(<AttachmentPanel projectId="p1" />));
    fireEvent.click(screen.getByTestId("attachment-delete"));
    expect(mockDelete).toHaveBeenCalledWith("a1");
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

  it("shows drag-over overlay on enter", async () => {
    mockList.mockReturnValue([]);
    render(wrap(<AttachmentPanel projectId="p1" />));
    // 等待 onDragDropEvent 注册完成
    await waitFor(() => expect(dragDropHandler.current).not.toBeNull());
    act(() => {
      dragDropHandler.current!({ payload: { type: "enter", paths: [], position: null } });
    });
    expect(screen.getByTestId("attachment-drag-overlay")).toBeInTheDocument();
  });

  it("hides drag-over overlay on leave", async () => {
    mockList.mockReturnValue([]);
    render(wrap(<AttachmentPanel projectId="p1" />));
    await waitFor(() => expect(dragDropHandler.current).not.toBeNull());
    act(() => {
      dragDropHandler.current!({ payload: { type: "enter", paths: [], position: null } });
    });
    expect(screen.getByTestId("attachment-drag-overlay")).toBeInTheDocument();
    act(() => {
      dragDropHandler.current!({ payload: { type: "leave" } });
    });
    expect(screen.queryByTestId("attachment-drag-overlay")).not.toBeInTheDocument();
  });

  it("drop event uploads all paths", async () => {
    mockList.mockReturnValue([]);
    mockUpload.mockResolvedValue({});
    render(wrap(<AttachmentPanel projectId="p1" taskId="t1" />));
    await waitFor(() => expect(dragDropHandler.current).not.toBeNull());
    act(() => {
      dragDropHandler.current!({
        payload: {
          type: "drop",
          paths: ["C:/a.pdf", "C:/b.docx"],
          position: null,
        },
      });
    });
    await waitFor(() => {
      expect(mockUpload).toHaveBeenCalledTimes(2);
      expect(mockUpload).toHaveBeenNthCalledWith(1, {
        project_id: "p1",
        task_id: "t1",
        source_path: "C:/a.pdf",
        category: "reference",
      });
      expect(mockUpload).toHaveBeenNthCalledWith(2, {
        project_id: "p1",
        task_id: "t1",
        source_path: "C:/b.docx",
        category: "reference",
      });
    });
  });

  it("drop event with empty paths does nothing", async () => {
    mockList.mockReturnValue([]);
    render(wrap(<AttachmentPanel projectId="p1" />));
    await waitFor(() => expect(dragDropHandler.current).not.toBeNull());
    act(() => {
      dragDropHandler.current!({ payload: { type: "drop", paths: [], position: null } });
    });
    expect(mockUpload).not.toHaveBeenCalled();
  });
});
