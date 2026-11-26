/**
 * v2.30.8：统一错误解析（IPC / HTTP / 本地异常）
 *
 * 背景：v2.30.8 起 Tauri IPC 命令的错误对象从裸字符串改为
 * `{ code, message }`（HTTP 为 `{ error: { code, message, details? } }`）。
 * 前端**不应**再用中文文案（`includes("版本冲突")`）判断错误类型，
 * 统一通过本模块读取 `code` / `message`。
 *
 * 向后兼容：
 * - 旧版裸字符串错误 → `{ code: "unknown", message: <原字符串> }`
 * - 标准 `Error` 实例 → `{ code: "unknown", message: err.message }`
 * - 只读 `message` 的旧调用方行为不变
 */

/** 归一化后的错误载荷 */
export interface AppErrorPayload {
  /** 稳定错误码（conflict / not_found / invalid_argument / internal …） */
  code: string;
  /** 人类可读消息（中文文案，直接展示） */
  message: string;
  /** 可选附加信息（字段级校验明细等） */
  details?: unknown;
}

/** 无法识别 code 时使用的兜底值 */
export const UNKNOWN_ERROR_CODE = "unknown";

/** 是否为普通对象（排除 null / 数组） */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 把任意抛出值归一化为 [AppErrorPayload]
 *
 * 解析优先级：
 * 1. `Error` 实例（本地异常）
 * 2. `{ code, message }`（v2.30.8 IPC / MCP）
 * 3. `{ error: { code, message } }`（HTTP API 信封）
 * 4. 裸字符串（旧版 IPC 错误，向后兼容）
 * 5. 其它 → `String(value)`
 */
export function parseAppError(err: unknown): AppErrorPayload {
  if (err instanceof Error) {
    const payload = err as Error & { code?: unknown; details?: unknown };
    return {
      code: typeof payload.code === "string" ? payload.code : UNKNOWN_ERROR_CODE,
      message: err.message,
      details: payload.details,
    };
  }

  if (isRecord(err)) {
    const nested = err.error;
    if (isRecord(nested) && typeof nested.message === "string") {
      return {
        code: typeof nested.code === "string" ? nested.code : UNKNOWN_ERROR_CODE,
        message: nested.message,
        details: nested.details,
      };
    }
    if (typeof err.message === "string") {
      return {
        code: typeof err.code === "string" ? err.code : UNKNOWN_ERROR_CODE,
        message: err.message,
        details: err.details,
      };
    }
  }

  if (typeof err === "string") {
    return { code: UNKNOWN_ERROR_CODE, message: err };
  }

  try {
    return { code: UNKNOWN_ERROR_CODE, message: String(err) };
  } catch {
    return { code: UNKNOWN_ERROR_CODE, message: "未知错误" };
  }
}

/** 取错误消息（等价的旧写法：`e instanceof Error ? e.message : String(e)`） */
export function errorMessage(err: unknown): string {
  return parseAppError(err).message;
}

/** 取稳定错误码 */
export function errorCode(err: unknown): string {
  return parseAppError(err).code;
}

/** 判断错误是否为指定 code */
export function isErrorCode(err: unknown, code: string): boolean {
  return errorCode(err) === code;
}

/** 文档自动保存的错误分类（v2.30.8：用 code 替代中文文案判定） */
export interface DocSaveErrorClassification {
  /** conflict = 乐观锁版本冲突，应弹「冲突处理」；error = 普通保存失败 */
  status: "conflict" | "error";
  /** 展示给用户的消息 */
  message: string;
}

/** 文档保存错误分类（供 useDocAutosave 使用） */
export function classifyDocSaveError(err: unknown): DocSaveErrorClassification {
  const payload = parseAppError(err);
  return {
    status: payload.code === "conflict" ? "conflict" : "error",
    message: payload.message,
  };
}
