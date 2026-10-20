//! v2.9.0：Bearer Token 鉴权中间件
//!
//! 流程：
//! 1. 提取 `Authorization` header
//! 2. 解析 `Bearer <token>` 前缀
//! 3. 与当前 `Settings.api.tokens` 中 `enabled=true` 的逐个比较
//! 4. 命中则放行；不命中返回 401
//!
//! **注意**：每次请求都实时读 settings（不缓存），支持用户实时禁用/启用 Token。
//! 鉴权命中后**不**同步写回 `last_used_at`（避免高频写库；记录可由后续审计补齐）。

use axum::extract::{Request, State};
use axum::middleware::Next;
use axum::response::Response;

use crate::api::error::ApiError;
use crate::api::state::ApiState;

/// 鉴权中间件函数
///
/// 在 axum Router 中通过 `.layer(axum::middleware::from_fn_with_state(state, auth_middleware))` 注入。
/// `health` 端点不走该中间件（公开）。
pub async fn auth_middleware(
    State(state): State<ApiState>,
    req: Request,
    next: Next,
) -> Result<Response, ApiError> {
    // 1. 提取 Authorization header
    let header = req
        .headers()
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());

    // 2. 解析 Bearer 前缀
    let token = header
        .and_then(|h| h.strip_prefix("Bearer "))
        .ok_or_else(|| {
            ApiError::Unauthorized("缺少 Authorization: Bearer <token> 头".into())
        })?;

    // 3. 实时读 settings（支持用户运行时启用/禁用 Token）
    let cfg = state
        .settings
        .get()
        .await
        .map_err(|e| ApiError::Internal(format!("读取设置失败: {e}")))?;
    let api_cfg = &cfg.api;

    // 4. 校验 token 命中
    let matched = api_cfg
        .tokens
        .iter()
        .find(|t| t.enabled && t.token == token);

    if matched.is_none() {
        return Err(ApiError::Unauthorized("Token 无效或已禁用".into()));
    }

    // 5. 放行
    Ok(next.run(req).await)
}

#[cfg(test)]
mod tests {
    /// 单元测试只覆盖纯函数逻辑（auth_middleware 本身是 axum 中间件，
    /// 完整鉴权流由 integration test 覆盖）。
    #[test]
    fn bearer_prefix_parsing_concept() {
        // 这里仅演示解析逻辑；实际中间件直接用 strip_prefix
        let header = "Bearer abc123";
        let token = header.strip_prefix("Bearer ");
        assert_eq!(token, Some("abc123"));

        let bad = "Basic abc123";
        let none = bad.strip_prefix("Bearer ");
        assert!(none.is_none());
    }
}
