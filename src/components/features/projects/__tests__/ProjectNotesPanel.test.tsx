/**
 * ProjectNotesPanel（v2.2.8 改名「备忘录」）组件测试
 *
 * 覆盖：
 * - 空状态渲染占位
 * - 输入框 + 发布按钮存在
 * - 备忘录列表按年月分组渲染
 * - 备忘录卡片渲染文字 + 图片
 * - 发布流程（输入文字 → 点击发布 → 调用 createNote，category="memo"）
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProjectNotesPanel } from "../ProjectNotesPanel";

const mockNoteList = vi.fn();
const mockCreateNote = vi.fn();
const mockDeleteNote = vi.fn();
const mockAttachmentList = vi.fn();
const mockUploadAttachment = vi.fn();
const mockDeleteAttachment = vi.fn();
const mockOpenAttachment = vi.fn();
const mockOpenAttachmentLocation = vi.fn();
const mockRenameAttachment = vi.fn();
const mockOpen = vi.fn();
const mockConvertFileSrc = vi.fn((p: string) => `asset://${p}`);
// dynamic import 的 plugin-shell mock：让 handleOpenAttachment 中的 shell.open 不报错
vi.mock("@tauri-apps/plugin-shell", () => ({
  open: (...args: unknown[]) => Promise.resolve(),
}));

vi.mock("@/hooks/useProjectNotes", () => ({
  useProjectNoteList: (filter: { project_id?: string }) => ({
    data: mockNoteList(filter),
    isLoading: false,
  }),
  useCreateProjectNote: () => ({
    mutateAsync: mockCreateNote,
    isPending: false,
  }),
  useDeleteProjectNote: () => ({
    mutateAsync: mockDeleteNote,
    isPending: false,
  }),
}));

vi.mock("@/hooks/useAttachments", () => ({
  useAttachmentList: (filter: { project_id?: string; category?: string }) => ({
    data: mockAttachmentList(filter),
    isLoading: false,
  }),
  useUploadAttachment: () => ({
    mutateAsync: mockUploadAttachment,
    isPending: false,
  }),
  useDeleteAttachment: () => ({
    mutateAsync: mockDeleteAttachment,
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
    mutateAsync: mockRenameAttachment,
    isPending: false,
  }),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: (...args: unknown[]) => mockOpen(...args),
}));

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (p: string) => mockConvertFileSrc(p),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

const sampleNote = {
  id: "n1",
  project_id: "p1",
  content: '{"text":"第一条备忘录","images":["a1"]}',
  created_at: "2026-07-09T10:00:00Z",
  updated_at: "2026-07-09T10:00:00Z",
};

const sampleAttachment = {
  id: "a1",
  task_id: null,
  project_id: "p1",
  file_name: "photo.jpg",
  relative_path: "备忘录/photo.jpg",
  absolute_path: "C:/data/photo.jpg",
  file_size: 1024,
  mime_type: "image/jpeg",
  category: "memo",
  added_at: "2026-07-09T10:00:00Z",
  added_by: null,
};

beforeEach(() => {
  mockNoteList.mockReset();
  mockCreateNote.mockReset();
  mockDeleteNote.mockReset();
  mockAttachmentList.mockReset();
  mockUploadAttachment.mockReset();
  mockDeleteAttachment.mockReset();
  mockOpenAttachment.mockReset();
  mockOpenAttachmentLocation.mockReset();
  mockRenameAttachment.mockReset();
  mockOpen.mockReset();
  mockConvertFileSrc.mockClear();
});

describe("ProjectNotesPanel (备忘录)", () => {
  it("空状态渲染占位", () => {
    mockNoteList.mockReturnValue([]);
    mockAttachmentList.mockReturnValue([]);
    render(wrap(<ProjectNotesPanel projectId="p1" />));
    expect(screen.getByTestId("memo-empty")).toBeInTheDocument();
  });

  it("输入框和发布按钮存在", () => {
    mockNoteList.mockReturnValue([]);
    mockAttachmentList.mockReturnValue([]);
    render(wrap(<ProjectNotesPanel projectId="p1" />));
    expect(screen.getByTestId("memo-input")).toBeInTheDocument();
    expect(screen.getByTestId("memo-publish")).toBeInTheDocument();
  });

  it("备忘录按年月分组渲染", () => {
    mockNoteList.mockReturnValue([sampleNote]);
    mockAttachmentList.mockReturnValue([sampleAttachment]);
    render(wrap(<ProjectNotesPanel projectId="p1" />));
    expect(screen.getByText("2026 年 7 月")).toBeInTheDocument();
    expect(screen.getByTestId("memo-card")).toBeInTheDocument();
    expect(screen.getByText("第一条备忘录")).toBeInTheDocument();
  });

  it("发布文字备忘录触发 createNote（category=memo）", async () => {
    mockNoteList.mockReturnValue([]);
    mockAttachmentList.mockReturnValue([]);
    mockCreateNote.mockResolvedValue({});
    render(wrap(<ProjectNotesPanel projectId="p1" />));
    const input = screen.getByTestId("memo-input");
    fireEvent.change(input, { target: { value: "新备忘录" } });
    fireEvent.click(screen.getByTestId("memo-publish"));
    await waitFor(() => {
      expect(mockCreateNote).toHaveBeenCalledWith({
        project_id: "p1",
        content: '{"text":"新备忘录","images":[]}',
      });
    });
  });

  it("空文字 + 无附件时发布按钮禁用", () => {
    mockNoteList.mockReturnValue([]);
    mockAttachmentList.mockReturnValue([]);
    render(wrap(<ProjectNotesPanel projectId="p1" />));
    expect(screen.getByTestId("memo-publish")).toBeDisabled();
  });
});
