use thiserror::Error;

/// 应用统一错误
#[derive(Debug, Error)]
pub enum AppError {
    #[error("数据库错误: {0}")]
    Sqlite(#[from] rusqlite::Error),

    #[error("连接池错误: {0}")]
    Pool(#[from] r2d2::Error),

    #[error("JSON 错误: {0}")]
    Json(#[from] serde_json::Error),

    #[error("IO 错误: {0}")]
    Io(#[from] std::io::Error),

    #[error("未找到: {0}")]
    NotFound(String),

    #[error("参数错误: {0}")]
    Invalid(String),

    /// 乐观锁版本冲突（v2.30.8 起前端通过结构化 `code = conflict` 识别）
    #[error("版本冲突: {0}")]
    Conflict(String),

    #[error("AI 调用失败: {0}")]
    Ai(String),

    #[error("其它: {0}")]
    Other(String),
}

impl From<anyhow::Error> for AppError {
    fn from(e: anyhow::Error) -> Self {
        AppError::Other(e.to_string())
    }
}

impl From<reqwest::Error> for AppError {
    fn from(e: reqwest::Error) -> Self {
        AppError::Ai(e.to_string())
    }
}

impl From<sea_orm::DbErr> for AppError {
    fn from(e: sea_orm::DbErr) -> Self {
        AppError::Other(format!("数据库错误: {e}"))
    }
}

impl From<zip::result::ZipError> for AppError {
    fn from(e: zip::result::ZipError) -> Self {
        AppError::Other(format!("ZIP 错误: {e}"))
    }
}

impl AppError {
    /// v2.30.8：稳定的错误码（供 IPC / API / MCP / CLI 共用）
    ///
    /// 约定：**只增不改**。新增变体时补一个语义化短字符串；
    /// 中文文案（`Display`）保持原样，避免破坏日志与用户可读性。
    pub fn code(&self) -> &'static str {
        match self {
            AppError::Sqlite(_) => "storage",
            AppError::Pool(_) => "pool",
            AppError::Json(_) => "invalid_argument",
            AppError::Io(_) => "io",
            AppError::NotFound(_) => "not_found",
            AppError::Invalid(_) => "invalid_argument",
            AppError::Conflict(_) => "conflict",
            AppError::Ai(_) => "ai",
            AppError::Other(_) => "internal",
        }
    }
}

/// IPC 序列化载荷：`{ "code": "...", "message": "..." }`
///
/// 保留 `message` 字段，旧客户端只读 message 时仍可正常展示。
#[derive(serde::Serialize)]
struct AppErrorPayload<'a> {
    code: &'a str,
    message: String,
}

/// Tauri 命令返回类型
pub type CmdResult<T> = Result<T, AppError>;

impl serde::Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serde::Serialize::serialize(
            &AppErrorPayload {
                code: self.code(),
                message: self.to_string(),
            },
            serializer,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn code_mapping_is_stable() {
        assert_eq!(AppError::NotFound("x".into()).code(), "not_found");
        assert_eq!(AppError::Invalid("x".into()).code(), "invalid_argument");
        assert_eq!(AppError::Conflict("x".into()).code(), "conflict");
        assert_eq!(AppError::Other("x".into()).code(), "internal");
        assert_eq!(
            AppError::Io(std::io::Error::other("x")).code(),
            "io"
        );
        assert_eq!(
            AppError::Json(serde_json::from_str::<serde_json::Value>("bad").unwrap_err()).code(),
            "invalid_argument"
        );
    }

    #[test]
    fn serializes_to_structured_object() {
        let v = serde_json::to_value(AppError::Conflict("文档已被其他端更新".into()))
            .expect("序列化应成功");
        assert_eq!(v["code"], "conflict");
        // 中文文案保持不变（旧客户端读 message 仍可用）
        assert_eq!(v["message"], "版本冲突: 文档已被其他端更新");
    }

    #[test]
    fn serializes_not_found_with_both_fields() {
        let v = serde_json::to_value(AppError::NotFound("任务不存在".into()))
            .expect("序列化应成功");
        assert!(v.get("code").is_some());
        assert!(v.get("message").is_some());
    }
}
