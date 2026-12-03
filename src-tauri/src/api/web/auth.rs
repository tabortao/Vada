//! v2.33.1：Web 端登录 / 会话 / Cookie
//!
//! 认证方式（用户已确认）：
//! - 首次进入强制设置管理口令（≥8 字符）
//! - 登录成功后发 HttpOnly + SameSite=Lax 会话 Cookie
//! - 生产（https）使用 `__Host-vada_session` + Secure；本机 http 用 `vada_session`
//! - 会话为内存态，退出登录立即失效；应用重启后需重新登录
//! - 口令哈希用 Argon2id，存 `web_auth` 单行表，不写 settings JSON
//!
//! 原有 Bearer token 仍只服务于 CLI / 脚本（1421 端口），浏览器不使用。

use std::net::SocketAddr;
use std::time::{Duration, Instant};

use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use rand_core::OsRng;
use axum::extract::{ConnectInfo, State};
use axum::http::{header, HeaderMap, HeaderValue};
use axum::response::{IntoResponse, Response};
use axum::Json;
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, Value, Values};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use super::{LoginAttempt, WebState, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW};
use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::utils::error::AppError;
use crate::utils::id::now_iso;

const SESSION_COOKIE_HTTP: &str = "vada_session";
const SESSION_COOKIE_HTTPS: &str = "__Host-vada_session";
const SESSION_TTL: Duration = Duration::from_secs(7 * 24 * 3600);
const SESSION_MAX_AGE: u32 = 7 * 24 * 3600;

#[derive(Debug, Serialize)]
pub struct AuthState {
    pub initialized: bool,
    pub authenticated: bool,
}

#[derive(Debug, Deserialize)]
pub struct PasswordBody {
    pub password: String,
}

/// 查询登录状态（公开，供前端判断显示「设置口令」还是「登录」）
pub async fn state(
    State(st): State<WebState>,
    headers: HeaderMap,
) -> Result<Json<AuthState>, ApiError> {
    let initialized = load_hash(st.api.sea.as_ref()).await?.is_some();
    let authenticated = match extract_session_token(&headers) {
        Some(raw) => session_valid(&st, &raw).await,
        None => false,
    };
    Ok(Json(AuthState {
        initialized,
        authenticated,
    }))
}

/// 当前会话是否有效（公开；前端用来兜底判断）
pub async fn me(
    State(st): State<WebState>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, ApiError> {
    let authenticated = match extract_session_token(&headers) {
        Some(raw) => session_valid(&st, &raw).await,
        None => false,
    };
    Ok(Json(serde_json::json!({ "authenticated": authenticated })))
}

/// 首次设置管理口令（已设置时返回 409）
pub async fn setup(
    State(st): State<WebState>,
    headers: HeaderMap,
    ApiJson(body): ApiJson<PasswordBody>,
) -> Result<Response, ApiError> {
    if load_hash(st.api.sea.as_ref()).await?.is_some() {
        return Err(ApiError::Conflict("管理口令已设置，请直接登录".into()));
    }
    validate_password(&body.password)?;
    let hash = hash_password(&st, body.password).await?;
    save_hash(st.api.sea.as_ref(), &hash).await?;

    let raw = create_session(&st).await;
    let cookie = session_cookie(&headers, &raw);
    Ok(with_cookie(
        Json(serde_json::json!({ "ok": true })).into_response(),
        cookie,
    ))
}

/// 登录（每 IP 5 分钟最多 5 次失败）
pub async fn login(
    State(st): State<WebState>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    ApiJson(body): ApiJson<PasswordBody>,
) -> Result<Response, ApiError> {
    let ip = addr.ip().to_string();
    check_rate_limit(&st, &ip).await?;

    let hash = load_hash(st.api.sea.as_ref())
        .await?
        .ok_or_else(|| ApiError::Conflict("尚未设置管理口令".into()))?;
    let matched = verify_password(&st, body.password, hash).await?;
    if !matched {
        record_failure(&st, &ip).await;
        return Err(ApiError::Unauthorized("管理口令错误".into()));
    }
    reset_failures(&st, &ip).await;

    let raw = create_session(&st).await;
    let cookie = session_cookie(&headers, &raw);
    Ok(with_cookie(
        Json(serde_json::json!({ "ok": true })).into_response(),
        cookie,
    ))
}

/// 退出登录（会话立即失效）
pub async fn logout(
    State(st): State<WebState>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    if let Some(raw) = extract_session_token(&headers) {
        let key = sha256_hex(&raw);
        st.sessions.lock().await.remove(&key);
    }
    Ok(with_cookie(
        Json(serde_json::json!({ "ok": true })).into_response(),
        clear_cookie(&headers),
    ))
}

// ============================================================================
// 会话
// ============================================================================

/// 从 Cookie 头提取会话令牌（兼容 http / https 两种 cookie 名）
pub(crate) fn extract_session_token(headers: &HeaderMap) -> Option<String> {
    let raw = headers.get(header::COOKIE)?.to_str().ok()?;
    for part in raw.split(';') {
        let part = part.trim();
        for name in [SESSION_COOKIE_HTTPS, SESSION_COOKIE_HTTP] {
            if let Some(rest) = part.strip_prefix(name) {
                if let Some(value) = rest.strip_prefix('=') {
                    if !value.is_empty() {
                        return Some(value.to_string());
                    }
                }
            }
        }
    }
    None
}

/// 会话是否有效（顺带清理过期项）
pub(crate) async fn session_valid(st: &WebState, raw: &str) -> bool {
    let key = sha256_hex(raw);
    let mut map = st.sessions.lock().await;
    match map.get(&key) {
        Some(expiry) if *expiry > Instant::now() => true,
        Some(_) => {
            map.remove(&key);
            false
        }
        None => false,
    }
}

async fn create_session(st: &WebState) -> String {
    // 两个 UUID 拼接，避免单 UUID 熵不足
    let raw = format!("{}{}", Uuid::new_v4(), Uuid::new_v4());
    let key = sha256_hex(&raw);
    let now = Instant::now();
    let mut map = st.sessions.lock().await;
    map.retain(|_, expiry| *expiry > now);
    map.insert(key, now + SESSION_TTL);
    raw
}

fn sha256_hex(s: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(s.as_bytes());
    hex::encode(hasher.finalize())
}

// ============================================================================
// Cookie
// ============================================================================

fn is_https(headers: &HeaderMap) -> bool {
    headers
        .get("x-forwarded-proto")
        .and_then(|v| v.to_str().ok())
        .map(|v| {
            v.split(',')
                .next()
                .unwrap_or("")
                .trim()
                .eq_ignore_ascii_case("https")
        })
        .unwrap_or(false)
}

fn session_cookie(headers: &HeaderMap, raw: &str) -> String {
    if is_https(headers) {
        format!(
            "{SESSION_COOKIE_HTTPS}={raw}; Path=/; HttpOnly; SameSite=Lax; Max-Age={SESSION_MAX_AGE}; Secure"
        )
    } else {
        format!(
            "{SESSION_COOKIE_HTTP}={raw}; Path=/; HttpOnly; SameSite=Lax; Max-Age={SESSION_MAX_AGE}"
        )
    }
}

fn clear_cookie(headers: &HeaderMap) -> String {
    if is_https(headers) {
        format!("{SESSION_COOKIE_HTTPS}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure")
    } else {
        format!("{SESSION_COOKIE_HTTP}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0")
    }
}

fn with_cookie(mut res: Response, cookie: String) -> Response {
    if let Ok(value) = HeaderValue::from_str(&cookie) {
        res.headers_mut().insert(header::SET_COOKIE, value);
    }
    res
}

// ============================================================================
// 口令哈希（Argon2id，阻塞线程池执行）
// ============================================================================

fn validate_password(password: &str) -> Result<(), ApiError> {
    let len = password.chars().count();
    if len < 8 {
        return Err(ApiError::Invalid("管理口令至少 8 个字符".into()));
    }
    if len > 128 {
        return Err(ApiError::Invalid("管理口令过长（最多 128 个字符）".into()));
    }
    Ok(())
}

/// 纯哈希（不经过 WebState 并发闸门；桌面设置页重置口令复用）
async fn hash_password_raw(password: String) -> Result<String, ApiError> {
    let joined = tokio::task::spawn_blocking(move || {
        let salt = SaltString::generate(&mut OsRng);
        Argon2::default()
            .hash_password(password.as_bytes(), &salt)
            .map(|hash| hash.to_string())
    })
    .await
    .map_err(|e| ApiError::Internal(format!("口令哈希任务失败: {e}")))?;
    joined.map_err(|e| ApiError::Internal(format!("口令哈希失败: {e}")))
}

async fn hash_password(st: &WebState, password: String) -> Result<String, ApiError> {
    let _permit = st
        .hash_sem
        .acquire()
        .await
        .map_err(|_| ApiError::Internal("口令服务繁忙".into()))?;
    hash_password_raw(password).await
}

async fn verify_password(
    st: &WebState,
    password: String,
    hash: String,
) -> Result<bool, ApiError> {
    let _permit = st
        .hash_sem
        .acquire()
        .await
        .map_err(|_| ApiError::Internal("口令服务繁忙".into()))?;
    let joined = tokio::task::spawn_blocking(move || {
        let parsed = PasswordHash::new(&hash)
            .map_err(|e| format!("口令哈希格式无效: {e}"))?;
        Ok::<bool, String>(
            Argon2::default()
                .verify_password(password.as_bytes(), &parsed)
                .is_ok(),
        )
    })
    .await
    .map_err(|e| ApiError::Internal(format!("口令校验任务失败: {e}")))?;
    joined.map_err(ApiError::Internal)
}

// ============================================================================
// 存储（web_auth 单行表）
// ============================================================================

async fn load_hash(sea: &DatabaseConnection) -> Result<Option<String>, ApiError> {
    let stmt = Statement {
        sql: "SELECT password_hash FROM web_auth WHERE id = 1".to_string(),
        values: None,
        db_backend: DbBackend::Sqlite,
    };
    let row = sea
        .query_one(stmt)
        .await
        .map_err(AppError::from)?;
    Ok(match row {
        Some(row) => row
            .try_get_by::<Option<String>, _>("password_hash")
            .ok()
            .flatten(),
        None => None,
    })
}

async fn save_hash(sea: &DatabaseConnection, hash: &str) -> Result<(), ApiError> {
    let now = now_iso();
    let stmt = Statement {
        sql: "INSERT INTO web_auth (id, password_hash, created_at, updated_at) \
              VALUES (1, ?, ?, ?) \
              ON CONFLICT(id) DO UPDATE SET \
                password_hash = excluded.password_hash, \
                updated_at = excluded.updated_at"
            .to_string(),
        values: Some(Values(vec![
            Value::from(hash.to_string()),
            Value::from(now.clone()),
            Value::from(now),
        ])),
        db_backend: DbBackend::Sqlite,
    };
    sea.execute(stmt).await.map_err(AppError::from)?;
    Ok(())
}

/// v2.35.1：供桌面设置页查询「是否已设置管理口令」
pub async fn password_is_set(sea: &DatabaseConnection) -> Result<bool, ApiError> {
    Ok(load_hash(sea).await?.is_some())
}

/// v2.35.1：桌面设置页重置管理口令（Argon2id）
///
/// 调用方应在成功后重启 Web 服务，使内存中的旧会话全部失效。
pub async fn reset_password(sea: &DatabaseConnection, password: &str) -> Result<(), ApiError> {
    validate_password(password)?;
    let hash = hash_password_raw(password.to_string()).await?;
    save_hash(sea, &hash).await
}

// ============================================================================
// 登录限流
// ============================================================================

async fn check_rate_limit(st: &WebState, ip: &str) -> Result<(), ApiError> {
    let mut map = st.attempts.lock().await;
    let expired = map
        .get(ip)
        .map(|e| e.window_start.elapsed() > LOGIN_WINDOW)
        .unwrap_or(false);
    if expired {
        map.remove(ip);
        return Ok(());
    }
    if let Some(attempt) = map.get(ip) {
        if attempt.count >= LOGIN_MAX_ATTEMPTS {
            return Err(ApiError::TooManyRequests(
                "尝试次数过多，请 5 分钟后再试".into(),
            ));
        }
    }
    Ok(())
}

async fn record_failure(st: &WebState, ip: &str) {
    let mut map = st.attempts.lock().await;
    let now = Instant::now();
    match map.get_mut(ip) {
        Some(attempt) if attempt.window_start.elapsed() <= LOGIN_WINDOW => {
            attempt.count += 1;
        }
        Some(attempt) => {
            *attempt = LoginAttempt {
                count: 1,
                window_start: now,
            };
        }
        None => {
            map.insert(
                ip.to_string(),
                LoginAttempt {
                    count: 1,
                    window_start: now,
                },
            );
        }
    }
}

async fn reset_failures(st: &WebState, ip: &str) {
    st.attempts.lock().await.remove(ip);
}
