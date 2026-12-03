//! v2.9.0：API 错误统一 JSON 响应
//!
//! 响应格式：`{ "error": { "code": "...", "message": "...", "details"?: ... } }`
//!
//! v2.30.8：`code` 收敛为与 IPC / MCP / CLI 一致的稳定枚举
//! （`unauthorized` / `not_found` / `invalid_argument` / `conflict` / `internal`），
//! `details` 为可选字段（当前保留扩展位，未填充时不输出）。
//!
//! 状态码映射：
//! - [ApiError::Unauthorized] → 401
//! - [ApiError::NotFound]     → 404
//! - [ApiError::Invalid]      → 400
//! - [ApiError::Conflict]     → 409（v2.30.8：项目文档乐观锁冲突）
//! - 其它                    → 500
//!
//! 同时实现 `From<AppError>` 以让 handler 直接 `?` 抛出。

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Serialize;
use serde_json::Value;

use crate::utils::error::AppError;

/// API 错误响应体
#[derive(Debug, Serialize)]
pub struct ApiErrorBody {
    /// 错误码（稳定枚举字符串，便于客户端 switch）
    pub code: String,
    /// 人类可读错误消息（中文文案保持原样）
    pub message: String,
    /// 可选附加信息（字段级校验明细等）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<Value>,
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
    /// 409：并发写入冲突（乐观锁）
    Conflict(String),
    /// 429：请求过于频繁（登录暴力破解防护）
    TooManyRequests(String),
    /// 500：业务错误透传（来自 service 层 / 数据库）
    Internal(String),
}

impl ApiError {
    fn status(&self) -> StatusCode {
        match self {
            ApiError::Unauthorized(_) => StatusCode::UNAUTHORIZED,
            ApiError::NotFound(_) => StatusCode::NOT_FOUND,
            ApiError::Invalid(_) => StatusCode::BAD_REQUEST,
            ApiError::Conflict(_) => StatusCode::CONFLICT,
            ApiError::TooManyRequests(_) => StatusCode::TOO_MANY_REQUESTS,
            ApiError::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    fn code(&self) -> &'static str {
        match self {
            ApiError::Unauthorized(_) => "unauthorized",
            ApiError::NotFound(_) => "not_found",
            ApiError::Invalid(_) => "invalid_argument",
            ApiError::Conflict(_) => "conflict",
            ApiError::TooManyRequests(_) => "too_many_requests",
            ApiError::Internal(_) => "internal",
        }
    }

    fn message(&self) -> &str {
        match self {
            ApiError::Unauthorized(m)
            | ApiError::NotFound(m)
            | ApiError::Invalid(m)
            | ApiError::Conflict(m)
            | ApiError::TooManyRequests(m)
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
                details: None,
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
            // v2.30.8：冲突映射 409（原实现回落 500，客户端无法区分并发冲突）
            AppError::Conflict(m) => ApiError::Conflict(m),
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
            ApiError::Conflict("x".into()).status(),
            StatusCode::CONFLICT
        );
        assert_eq!(
            ApiError::TooManyRequests("x".into()).status(),
            StatusCode::TOO_MANY_REQUESTS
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
        assert_eq!(ApiError::Invalid("x".into()).code(), "invalid_argument");
        assert_eq!(
            ApiError::TooManyRequests("x".into()).code(),
            "too_many_requests"
        );
        assert_eq!(ApiError::Internal("x".into()).code(), "internal");
    }

    #[test]
    fn error_body_serializes_code_and_message_and_skips_empty_details() {
        let body = ApiErrorEnvelope {
            error: ApiErrorBody {
                code: "conflict".into(),
                message: "版本冲突: 文档已被更新".into(),
                details: None,
            },
        };
        let v = serde_json::to_value(&body).expect("序列化应成功");
        assert_eq!(v["error"]["code"], "conflict");
        assert_eq!(v["error"]["message"], "版本冲突: 文档已被更新");
        assert!(v["error"].get("details").is_none(), "details 为空时应省略");
    }

    #[test]
    fn error_body_keeps_details_when_present() {
        let body = ApiErrorEnvelope {
            error: ApiErrorBody {
                code: "invalid_argument".into(),
                message: "参数错误".into(),
                details: Some(serde_json::json!({"field": "title"})),
            },
        };
        let v = serde_json::to_value(&body).expect("序列化应成功");
        assert_eq!(v["error"]["details"]["field"], "title");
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
    fn from_app_error_conflict_to_409() {
        let app_err = AppError::Conflict("版本冲突（可能已被其他端更新）".into());
        let api_err: ApiError = app_err.into();
        assert!(matches!(api_err, ApiError::Conflict(_)));
        assert_eq!(api_err.status(), StatusCode::CONFLICT);
        assert_eq!(api_err.code(), "conflict");
    }

    #[test]
    fn from_app_error_other_to_internal() {
        let app_err = AppError::Other("oops".into());
        let api_err: ApiError = app_err.into();
        assert!(matches!(api_err, ApiError::Internal(_)));
        assert_eq!(api_err.status(), StatusCode::INTERNAL_SERVER_ERROR);
    }
}
