/**
 * 系统工具（前端）
 *
 * 封装打开本地文件 / 目录的 IPC 命令。
 *
 * 为什么不走 `@tauri-apps/plugin-shell` 的 `open()`：
 * Tauri 2.x 的 plugin-shell 默认 scope 仅允许 http/https/mailto 等 URL 协议，
 * 本地路径（如 `D:\Projects\...` 或 `/home/...`）会被静默拒绝，不抛错也不执行。
 * 因此改用后端 `util_open` 命令原生进程（Windows: cmd start / macOS: open / Linux: xg-open）打开。
 */
import { call } from "@/lib/tauri";

/**
 * 用系统默认程序打开一个本地文件或目录。
 *
 * - 文件 → 系统默认应用（图片查看器 / Word / PDF 等）
 * - 目录 → 文件管理器
 *
 * @param path 本地绝对路径
 */
export async function utilOpen(path: string): Promise<void> {
  if (!path) return;
  try {
    await call<void>("util_open", { path });
  } catch {
    // 非 Tauri 环境 / 打开失败时忽略（避免 UI 卡死）
  }
}
