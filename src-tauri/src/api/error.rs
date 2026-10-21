//! v2.9.0：API 错误统一 JSON 响应
//!
//! 响应格式：`{ "error": { "code": "...", "message": "..." } }`
//!
//! 状态码映射：
//! - [ApiError::Unauthorized] → 401
//! - [ApiError::NotFound]     → 404
//! - [ApiError::Invalid]      → 400
//! - 其它                    → 500
//!
//! 同时实现 `From<AppError>` 以让 handler 直接 `?` 抛出。

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Serialize;

use crate::utils::error::AppError;

/// API 错误响应体
#[derive(Debug, Serialize)]
pub struct ApiErrorBody {
    /// 错误码（短字符串，便于客户端 switch）
    pub code: String,
    /// 人类可读错误消息
    pub message: String,
}

/// API 错误响应信封
#[derive(Debug, Serialize)]
pub struct ApiErrorEnvelope {
    pub error: ApiErrorBody,
}

/// API 层统一错误
#[derive(Debug)]
pub enum ApiError {
    /// 401：未鉴权 / Token 无效
    Unauthorized(String),
    /// 404：资源不存在
    NotFound(String),
    /// 400：参数错误
    Invalid(String),
    /// 500：业务错误透传（来自 service 层 / 数据库）
    Internal(String),
}

impl ApiError {
    fn status(&self) -> StatusCode {
        match self {
            ApiError::Unauthorized(_) => StatusCode::UNAUTHORIZED,
            ApiError::NotFound(_) => StatusCode::NOT_FOUND,
            ApiError::Invalid(_) => StatusCode::BAD_REQUEST,
            ApiError::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    fn code(&self) -> &'static str {
        match self {
            ApiError::Unauthorized(_) => "unauthorized",
            ApiError::NotFound(_) => "not_found",
            ApiError::Invalid(_) => "invalid",
            ApiError::Internal(_) => "internal",
        }
    }

    fn message(&self) -> &str {
        match self {
            ApiError::Unauthorized(m)
            | ApiError::NotFound(m)
            | ApiError::Invalid(m)
            | ApiError::Internal(m) => m,
        }
    }

    /// 公开的 message 访问器（用于测试和外部代码）
    #[allow(dead_code)]
    pub fn message_str(&self) -> &str {
        self.message()
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let status = self.status();
        let body = ApiErrorEnvelope {
            error: ApiErrorBody {
                code: self.code().to_string(),
                message: self.message().to_string(),
            },
        };
        (status, Json(body)).into_response()
    }
}

/// 把现有 [AppError] 映射为 [ApiError]
///
/// 保留原始错误消息便于排查；状态码由 [ApiError::status] 统一决定。
impl From<AppError> for ApiError {
    fn from(e: AppError) -> Self {
        match e {
            AppError::NotFound(m) => ApiError::NotFound(m),
            AppError::Invalid(m) => ApiError::Invalid(m),
            AppError::Sqlite(e) => ApiError::Internal(format!("数据库错误: {e}")),
            AppError::Pool(e) => ApiError::Internal(format!("连接池错误: {e}")),
            AppError::Json(e) => ApiError::Internal(format!("JSON 错误: {e}")),
            AppError::Io(e) => ApiError::Internal(format!("IO 错误: {e}")),
            AppError::Ai(m) => ApiError::Internal(format!("AI 调用失败: {m}")),
            // 项目文档为桌面端 IPC 独有能力，REST 层暂不暴露冲突语义
            AppError::Conflict(m) => ApiError::Internal(m),
            AppError::Other(m) => ApiError::Internal(m),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::StatusCode;

    #[test]
    fn status_code_mapping() {
        assert_eq!(
            ApiError::Unauthorized("x".into()).status(),
            StatusCode::UNAUTHORIZED
        );
        assert_eq!(
            ApiError::NotFound("x".into()).status(),
            StatusCode::NOT_FOUND
        );
        assert_eq!(
            ApiError::Invalid("x".into()).status(),
            StatusCode::BAD_REQUEST
        );
        assert_eq!(
            ApiError::Internal("x".into()).status(),
            StatusCode::INTERNAL_SERVER_ERROR
        );
    }

    #[test]
    fn code_mapping() {
        assert_eq!(ApiError::Unauthorized("x".into()).code(), "unauthorized");
        assert_eq!(ApiError::NotFound("x".into()).code(), "not_found");
        assert_eq!(ApiError::Invalid("x".into()).code(), "invalid");
        assert_eq!(ApiError::Internal("x".into()).code(), "internal");
    }

    #[test]
    fn from_app_error_not_found() {
        let app_err = AppError::NotFound("task".into());
        let api_err: ApiError = app_err.into();
        assert!(matches!(api_err, ApiError::NotFound(_)));
        assert_eq!(api_err.status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn from_app_error_invalid() {
        let app_err = AppError::Invalid("bad".into());
        let api_err: ApiError = app_err.into();
        assert!(matches!(api_err, ApiError::Invalid(_)));
    }

    #[test]
    fn from_app_error_other_to_internal() {
        let app_err = AppError::Other("oops".into());
        let api_err: ApiError = app_err.into();
        assert!(matches!(api_err, ApiError::Internal(_)));
        assert_eq!(api_err.status(), StatusCode::INTERNAL_SERVER_ERROR);
    }
}
