// BackupPanel 组件测试（T-1004 一键备份 + v1.5.0 备份目录可改）

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BackupPanel } from "../BackupPanel";

const mockMutateAsync = vi.fn();
const mockListRefetch = vi.fn();
let mockListData: unknown = undefined;
let mockListLoading = false;

// v1.5.0：mock Tauri dialog 的 open 函数
const mockPickDirectory = vi.fn();
vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: (..._args: unknown[]) => mockPickDirectory(),
}));

vi.mock("@/hooks/useBackup", () => ({
  useBackupList: (_target: string | undefined) => ({
    data: mockListData,
    isLoading: mockListLoading,
    isFetching: false,
    refetch: mockListRefetch,
  }),
  useCreateBackup: () => ({
    mutate: vi.fn(),
    mutateAsync: mockMutateAsync,
    isPending: false,
    isError: false,
    error: null,
    data: undefined,
  }),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

describe("BackupPanel", () => {
  beforeEach(() => {
    mockMutateAsync.mockReset();
    mockListData = undefined;
    mockListLoading = false;
    mockPickDirectory.mockReset();
  });

  it("未传 dataDir 时按钮被禁用", () => {
    render(wrap(<BackupPanel />));
    const btn = screen.getByTestId("backup-create-btn");
    expect(btn).toBeDisabled();
  });

  it("渲染数据目录拼接的备份路径条", () => {
    render(wrap(<BackupPanel dataDir="D:/VadaData" />));
    expect(screen.getByTestId("backup-target-dir")).toHaveTextContent(
      "D:/VadaData/backups",
    );
  });

  it("dataDir 末尾带斜杠也能正确拼接（去尾斜杠）", () => {
    render(wrap(<BackupPanel dataDir="D:/VadaData/" />));
    expect(screen.getByTestId("backup-target-dir")).toHaveTextContent(
      "D:/VadaData/backups",
    );
    expect(screen.queryByText("//backups")).not.toBeInTheDocument();
  });

  it("backupDirOverride 覆盖默认路径", () => {
    render(
      wrap(
        <BackupPanel
          dataDir="D:/VadaData"
          backupDirOverride="E:/MyBackups"
        />,
      ),
    );
    expect(screen.getByTestId("backup-target-dir")).toHaveTextContent("E:/MyBackups");
  });

  it("点击立即备份调用 mutateAsync(targetDir)", async () => {
    mockMutateAsync.mockResolvedValue({
      zip_path: "D:/VadaData/backups/vada-backup.zip",
      total_files: 5,
      total_bytes: 1024,
      duration_ms: 12,
    });
    render(wrap(<BackupPanel dataDir="D:/VadaData" />));
    const btn = screen.getByTestId("backup-create-btn");
    fireEvent.click(btn);
    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith("D:/VadaData/backups");
    });
  });

  it("使用自定义 backupDir 时备份写入自定义目录", async () => {
    mockMutateAsync.mockResolvedValue({
      zip_path: "E:/MyBackups/vada.zip",
      total_files: 0,
      total_bytes: 0,
      duration_ms: 0,
    });
    render(
      wrap(
        <BackupPanel
          dataDir="D:/VadaData"
          backupDirOverride="E:/MyBackups"
        />,
      ),
    );
    fireEvent.click(screen.getByTestId("backup-create-btn"));
    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith("E:/MyBackups");
    });
  });

  it("历史为空时显示空态提示", () => {
    mockListData = [];
    render(wrap(<BackupPanel dataDir="D:/VadaData" />));
    expect(screen.getByTestId("backup-empty")).toBeInTheDocument();
    expect(screen.getByText(/暂无备份/)).toBeInTheDocument();
  });

  it("历史有数据时列出文件 + 字节数", () => {
    mockListData = [
      {
        path: "D:/VadaData/backups/vada-backup-20260708-143045.zip",
        file_name: "vada-backup-20260708-143045.zip",
        size_bytes: 12_345_678,
        created_at: "2026-07-08T14:30:45+08:00",
      },
      {
        path: "D:/VadaData/backups/vada-backup-20260701-100000.zip",
        file_name: "vada-backup-20260701-100000.zip",
        size_bytes: 2048,
        created_at: "2026-07-01T10:00:00+08:00",
      },
    ];
    render(wrap(<BackupPanel dataDir="D:/VadaData" />));
    const list = screen.getByTestId("backup-list");
    expect(list).toBeInTheDocument();
    const items = screen.getAllByTestId("backup-item");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("vada-backup-20260708-143045.zip");
    expect(items[0]).toHaveTextContent("11.8 MB");
    expect(items[1]).toHaveTextContent("2.0 KB");
  });

  it("isLoading 时显示加载中而非空态", () => {
    mockListLoading = true;
    render(wrap(<BackupPanel dataDir="D:/VadaData" />));
    expect(screen.getByText(/加载中/)).toBeInTheDocument();
    expect(screen.queryByTestId("backup-empty")).not.toBeInTheDocument();
  });

  it("提供 onOpenBackupsDir 时渲染「打开」按钮", () => {
    const open = vi.fn();
    render(
      wrap(<BackupPanel dataDir="D:/VadaData" onOpenBackupsDir={open} />),
    );
    const openBtn = screen.getByTestId("backup-open-dir-btn");
    fireEvent.click(openBtn);
    expect(open).toHaveBeenCalledWith("D:/VadaData/backups");
  });

  it("未提供 onOpenBackupsDir 时不渲染「打开」按钮", () => {
    render(wrap(<BackupPanel dataDir="D:/VadaData" />));
    expect(
      screen.queryByTestId("backup-open-dir-btn"),
    ).not.toBeInTheDocument();
  });

  it("v1.5.0 渲染「选择」按钮（默认布局）", () => {
    render(wrap(<BackupPanel dataDir="D:/VadaData" />));
    expect(screen.getByTestId("backup-pick-dir-btn")).toBeInTheDocument();
  });

  it("点击「选择」按钮调用 Tauri open dialog 拿到目录后回调 onBackupDirChange", async () => {
    mockPickDirectory.mockResolvedValue("E:/MyBackups");
    const onChange = vi.fn();
    render(
      wrap(
        <BackupPanel dataDir="D:/VadaData" onBackupDirChange={onChange} />,
      ),
    );
    fireEvent.click(screen.getByTestId("backup-pick-dir-btn"));
    await waitFor(() => {
      expect(mockPickDirectory).toHaveBeenCalled();
      expect(onChange).toHaveBeenCalledWith("E:/MyBackups");
    });
  });

  it("使用自定义目录时显示「恢复默认」按钮，点击后回调 null", () => {
    const onChange = vi.fn();
    render(
      wrap(
        <BackupPanel
          dataDir="D:/VadaData"
          backupDirOverride="E:/MyBackups"
          onBackupDirChange={onChange}
        />,
      ),
    );
    const resetBtn = screen.getByTestId("backup-reset-dir-btn");
    expect(resetBtn).toBeInTheDocument();
    fireEvent.click(resetBtn);
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("未使用自定义目录时隐藏「恢复默认」按钮", () => {
    render(
      wrap(
        <BackupPanel
          dataDir="D:/VadaData"
          onBackupDirChange={vi.fn()}
        />,
      ),
    );
    expect(
      screen.queryByTestId("backup-reset-dir-btn"),
    ).not.toBeInTheDocument();
  });
});
