import { invoke } from "@tauri-apps/api/core";

/**
 * 类型安全的 invoke 包装
 */
export async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(cmd, args);
}
