/**
 * BackupPanel 组件测试（T-3031 / v2.12.1 重构）
 *
 * 覆盖 [BackupPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/backup/BackupPanel.tsx) 的关键交互：
 *
 * 1. 默认布局渲染：立即备份按钮 + 历史区域
 * 2. 立即备份流程：点击 → useConfirm → save dialog → backup_create_to_path
 * 3. useConfirm 取消 → 不调 save
 * 4. save dialog 取消（返回 null）→ 不调 backup_create_to_path
 * 5. 备份成功/失败 banner
 * 6. 历史列表渲染（从 settings.last_backups 读取）
 * 7. onOpenContainingDir 存在时，每行显示「打开所在目录」icon 按钮
 * 8. 清空历史按钮
 * 9. save 的 defaultPath 是 vada.YYYYMMDDHHMM.zip 格式
 *
 * Mock 策略（T-3031）：
 * - 真实 useMutation + mock `@/lib/tauri` 的 call 函数
 * - useConfirm → mockConfirm
 * - @tauri-apps/plugin-dialog → mock save/open（透传 args 以便断言 defaultPath）
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BackupPanel } from "../BackupPanel";

// ---- 受控 mock ----
const mockCall = vi.fn();
const mockConfirm = vi.fn();
const mockSave = vi.fn();
const mockOpenDialog = vi.fn();

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockConfirm,
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: (...args: unknown[]) => mockSave(...args),
  open: (...args: unknown[]) => mockOpenDialog(...args),
}));

vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

/** 设置 backup_history（query）返回值 */
function mockBackupHistory(items: unknown[]) {
  mockCall.mockImplementation((cmd: string) => {
    if (cmd === "backup_history") return Promise.resolve(items);
    if (cmd === "backup_history_clear") return Promise.resolve();
    return Promise.reject(new Error(`Unexpected call: ${cmd}`));
  });
}

/** 设置 backup_create_to_path（mutation）行为 */
function mockCreateBackup(
  handler: (args: Record<string, unknown> | undefined) => Promise<unknown>,
) {
  mockCall.mockImplementation((cmd: string, args?: Record<string, unknown>) => {
    if (cmd === "backup_create_to_path") return handler(args);
    if (cmd === "backup_history") return Promise.resolve([]);
    if (cmd === "backup_history_clear") return Promise.resolve();
    return Promise.reject(new Error(`Unexpected call: ${cmd}`));
  });
}

describe("BackupPanel", () => {
  beforeEach(() => {
    mockCall.mockReset();
    mockConfirm.mockReset();
    mockSave.mockReset();
    mockOpenDialog.mockReset();
  });

  // ─── 1. 渲染 ───────────────────────────────────────

  it("渲染立即备份按钮 + 历史区域", async () => {
    mockBackupHistory([]);
    render(wrap(<BackupPanel />));
    expect(screen.getByTestId("backup-create-btn")).toBeInTheDocument();
    expect(await screen.findByTestId("backup-empty")).toBeInTheDocument();
  });

  it("提供 onOpenContainingDir 时每行显示「打开所在目录」icon 按钮", async () => {
    mockBackupHistory([
      {
        path: "D:/Backups/vada.202607081430.zip",
        file_name: "vada.202607081430.zip",
        size_bytes: 12_345_678,
        created_at: "2026-07-08T14:30:00+08:00",
        total_files: 5,
      },
    ]);
    const open = vi.fn();
    render(wrap(<BackupPanel onOpenContainingDir={open} />));
    const btn = await screen.findByTestId("backup-item-open-dir-btn");
    fireEvent.click(btn);
    // 父目录应为 D:/Backups（不是 D:/Backups/vada...zip）
    expect(open).toHaveBeenCalledWith("D:/Backups");
  });

  it("未提供 onOpenContainingDir 时不显示「打开所在目录」按钮", async () => {
    mockBackupHistory([
      {
        path: "D:/Backups/vada.202607081430.zip",
        file_name: "vada.202607081430.zip",
        size_bytes: 1024,
        created_at: "2026-07-08T14:30:00+08:00",
        total_files: 1,
      },
    ]);
    render(wrap(<BackupPanel />));
    await screen.findByTestId("backup-list");
    expect(
      screen.queryByTestId("backup-item-open-dir-btn"),
    ).not.toBeInTheDocument();
  });

  // ─── 2. 备份流程 ─────────────────────────────────────

  it("点击立即备份 → 弹 useConfirm（包含用户原话文案）", async () => {
    mockBackupHistory([]);
    mockConfirm.mockResolvedValue(false);
    render(wrap(<BackupPanel />));
    fireEvent.click(screen.getByTestId("backup-create-btn"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalledTimes(1);
      const opts = mockConfirm.mock.calls[0][0];
      expect(opts.title).toBe("备份全部数据？");
      expect(opts.description).toContain("聊天记录");
      expect(opts.description).toContain("感谢您的耐心等待");
      expect(opts.confirmText).toBe("选择备份位置");
    });
  });

  it("useConfirm 取消 → 不调 save", async () => {
    mockBackupHistory([]);
    mockConfirm.mockResolvedValue(false);
    render(wrap(<BackupPanel />));
    fireEvent.click(screen.getByTestId("backup-create-btn"));
    await waitFor(() => expect(mockConfirm).toHaveBeenCalled());
    expect(mockSave).not.toHaveBeenCalled();
    expect(
      mockCall,
    ).not.toHaveBeenCalledWith("backup_create_to_path", expect.anything());
  });

  it("useConfirm 确认 → 调 save dialog → 调 backup_create_to_path(filePath)", async () => {
    mockBackupHistory([]);
    mockConfirm.mockResolvedValue(true);
    mockSave.mockResolvedValue("D:/Backups/vada.202607231416.zip");
    mockCreateBackup(async () => ({
      zip_path: "D:/Backups/vada.202607231416.zip",
      total_files: 5,
      total_bytes: 2048,
      duration_ms: 12,
    }));
    render(wrap(<BackupPanel />));
    fireEvent.click(screen.getByTestId("backup-create-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("backup_create_to_path", {
        zipPath: "D:/Backups/vada.202607231416.zip",
      });
    });
  });

  it("save dialog 返回 null → 不调 backup_create_to_path", async () => {
    mockBackupHistory([]);
    mockConfirm.mockResolvedValue(true);
    mockSave.mockResolvedValue(null);
    render(wrap(<BackupPanel />));
    fireEvent.click(screen.getByTestId("backup-create-btn"));
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(
      mockCall,
    ).not.toHaveBeenCalledWith("backup_create_to_path", expect.anything());
  });

  it("save dialog 的 defaultPath 是 vada.YYYYMMDDHHMM.zip 格式", async () => {
    mockBackupHistory([]);
    mockConfirm.mockResolvedValue(true);
    mockSave.mockResolvedValue(null);
    render(wrap(<BackupPanel />));
    fireEvent.click(screen.getByTestId("backup-create-btn"));
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    const opts = mockSave.mock.calls[0][0];
    expect(opts.defaultPath).toMatch(/^vada\.\d{12}\.zip$/);
    expect(opts.filters).toEqual([{ name: "Vada 备份", extensions: ["zip"] }]);
  });

  it("backup_create_to_path 失败时显示错误 banner", async () => {
    mockBackupHistory([]);
    mockConfirm.mockResolvedValue(true);
    mockSave.mockResolvedValue("D:/Backups/vada.zip");
    mockCreateBackup(async () => {
      throw new Error("磁盘已满");
    });
    render(wrap(<BackupPanel />));
    fireEvent.click(screen.getByTestId("backup-create-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("backup-error")).toHaveTextContent("磁盘已满");
    });
  });

  // ─── 3. 历史列表 ─────────────────────────────────────

  it("历史为空时显示空态提示", async () => {
    mockBackupHistory([]);
    render(wrap(<BackupPanel />));
    expect(await screen.findByTestId("backup-empty")).toBeInTheDocument();
    expect(screen.getByText(/暂无备份/)).toBeInTheDocument();
  });

  it("历史有数据时列出文件 + 字节数 + 文件数", async () => {
    mockBackupHistory([
      {
        path: "D:/Backups/vada.202607081430.zip",
        file_name: "vada.202607081430.zip",
        size_bytes: 12_345_678,
        created_at: "2026-07-08T14:30:00+08:00",
        total_files: 42,
      },
      {
        path: "D:/Backups/vada.202607011000.zip",
        file_name: "vada.202607011000.zip",
        size_bytes: 2048,
        created_at: "2026-07-01T10:00:00+08:00",
        total_files: 3,
      },
    ]);
    render(wrap(<BackupPanel />));
    const list = await screen.findByTestId("backup-list");
    expect(list).toBeInTheDocument();
    const items = screen.getAllByTestId("backup-item");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("vada.202607081430.zip");
    expect(items[0]).toHaveTextContent("11.8 MB");
    expect(items[0]).toHaveTextContent("42 个文件");
    expect(items[1]).toHaveTextContent("2.0 KB");
  });

  it("isLoading 时显示加载中而非空态", () => {
    // 不提供 mock → useQuery 会处于 isLoading 状态
    render(wrap(<BackupPanel />));
    expect(screen.getByText(/加载中/)).toBeInTheDocument();
    expect(screen.queryByTestId("backup-empty")).not.toBeInTheDocument();
  });

  // ─── 4. 清空历史 ─────────────────────────────────────

  it("历史为空时不显示清空按钮", () => {
    mockBackupHistory([]);
    render(wrap(<BackupPanel />));
    expect(
      screen.queryByTestId("backup-history-clear-btn"),
    ).not.toBeInTheDocument();
  });

  it("历史非空时显示清空按钮 + 二次确认后调 backup_history_clear", async () => {
    mockBackupHistory([
      {
        path: "D:/Backups/vada.202607081430.zip",
        file_name: "vada.202607081430.zip",
        size_bytes: 1024,
        created_at: "2026-07-08T14:30:00+08:00",
        total_files: 1,
      },
    ]);
    mockConfirm.mockResolvedValue(true);
    render(wrap(<BackupPanel />));
    const btn = await screen.findByTestId("backup-history-clear-btn");
    fireEvent.click(btn);
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalledWith(
        expect.objectContaining({ title: "清空备份历史？" }),
      );
    });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("backup_history_clear", {});
    });
  });

  it("清空历史 → useConfirm 取消 → 不调 IPC", async () => {
    mockBackupHistory([
      {
        path: "D:/Backups/vada.202607081430.zip",
        file_name: "vada.202607081430.zip",
        size_bytes: 1024,
        created_at: "2026-07-08T14:30:00+08:00",
        total_files: 1,
      },
    ]);
    mockConfirm.mockResolvedValue(false);
    render(wrap(<BackupPanel />));
    const btn = await screen.findByTestId("backup-history-clear-btn");
    fireEvent.click(btn);
    await waitFor(() => expect(mockConfirm).toHaveBeenCalled());
    expect(
      mockCall,
    ).not.toHaveBeenCalledWith("backup_history_clear", expect.anything());
  });
});
