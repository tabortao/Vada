//! v2.9.0：API 层 JSON 提取器
//!
//! 包装 `axum::Json`，把 `JsonRejection` 转换为 `ApiError::Invalid`，
//! 让所有错误都走标准 JSON 格式 `{ "error": { "code", "message" } }`。
//!
//! 默认 `axum::Json` 在解析失败时返回 **纯文本** 400 响应（如
//! `Failed to parse the request body as JSON: ...`），与本 API
//! 的统一错误格式不一致。本提取器解决该问题。
//!
//! ## 实现
//!
//! 手动读取 `Request::into_body()` 字节，再用 `serde_json::from_slice`
//! 解析。这样可以完全控制错误消息，并且兼容 UTF-8 验证。

use axum::body::{to_bytes, Bytes};
use axum::extract::Request;
use axum::http::header;
use serde::de::DeserializeOwned;

use crate::api::error::ApiError;

/// 限制请求体最大 5MB（防止恶意大文件 DoS）
const MAX_BODY_SIZE: usize = 5 * 1024 * 1024;

/// API 统一 JSON 提取器
///
/// 用法：把 `Json<T>` 替换为 `ApiJson<T>`：
/// ```ignore
/// pub async fn create(
///     State(state): State<ApiState>,
///     ApiJson(input): ApiJson<TaskInput>,
/// ) -> Result<(StatusCode, Json<Task>), ApiError> { ... }
/// ```
#[derive(Debug)]
pub struct ApiJson<T>(pub T);

impl<T> ApiJson<T>
where
    T: DeserializeOwned,
{
    /// 实现 `FromRequest` 等价的提取逻辑（async fn）
    pub async fn extract_from_request(req: Request) -> Result<Self, ApiError> {
        // 1. 提取 Content-Type（仅用于提示，axum 不强制要求）
        let content_type = req
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_string();

        // 2. 读取 body 字节（限制 5MB）
        let bytes: Bytes = to_bytes(req.into_body(), MAX_BODY_SIZE)
            .await
            .map_err(|e| {
                ApiError::Invalid(format!(
                    "读取请求体失败（可能超过 5MB 上限）: {e}"
                ))
            })?;

        // 3. 检查是否为空 body
        if bytes.is_empty() {
            return Err(ApiError::Invalid(
                "请求体为空，请提供 JSON 数据".into(),
            ));
        }

        // 4. 验证 UTF-8（serde_json 要求严格的 UTF-8 输入）
        let text = std::str::from_utf8(&bytes).map_err(|e| {
            // 提取错误位置（index N 字节处有非法序列）
            let pos_hint = format!("{e}");
            ApiError::Invalid(format!(
                "请求体不是有效的 UTF-8 编码（{pos_hint}）。\
                 常见原因（按概率排序）：\
                 1) 【Windows 用户高频】Git Bash / PowerShell 把多字节字符经 cmd 重编码为 CP936/GBK：\
                    → 把 JSON 写入 UTF-8 文件（无 BOM），用 curl --data-binary @file.json；\
                    → 或用 Python / Node 脚本发送；\
                 2) PowerShell 字符串内部为 UTF-16，curl.exe 收到时已被转码：\
                    → [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 不够，\
                    → 必须用 [System.IO.File]::WriteAllText 写文件 + --data-binary；\
                 3) Content-Type 头缺少 charset=utf-8；\
                 4) 客户端代码页是 GBK/Shift_JIS 等。"
            ))
        })?;

        // 5. 解析 JSON
        let value: T = serde_json::from_str(text).map_err(|e| {
            // 兼容 Content-Type 头不存在或不是 application/json
            let ct_hint = if !content_type.contains("json") && !content_type.is_empty() {
                format!(
                    "（注意：Content-Type 头是 \"{content_type}\" 而非 application/json）"
                )
            } else {
                String::new()
            };
            // 区分"语法错误"和"字段缺失"两类，给出针对性提示
            let extra = if e.is_syntax() || e.is_data() {
                // 语法错（如 "key must be a string" / "expected value"）常见于：
                // - body 实际是多行 JSON（含换行/缩进，CLI heredoc 场景）
                // - 字符串里包含了未转义的引号或反斜杠
                "（如果是 CLI 场景，最常见原因是 JSON 字符串里带了换行/未转义引号，\
                  或 heredoc 多行格式——把 JSON 写成单行或写入 UTF-8 文件用 --data-binary @file 即可）"
            } else {
                ""
            };
            ApiError::Invalid(format!(
                "请求体 JSON 解析失败: {}{ct_hint}{extra}",
                e
            ))
        })?;

        Ok(ApiJson(value))
    }
}

/// axum 0.7 提取器 trait 实现
///
/// 把 [ApiJson::extract_from_request] 适配为 axum 的 [FromRequest]。
/// 错误类型为 [ApiError]（实现 [IntoResponse]），保证所有错误走统一 JSON 格式。
#[axum::async_trait]
impl<S, T> axum::extract::FromRequest<S> for ApiJson<T>
where
    S: Send + Sync,
    T: DeserializeOwned,
{
    type Rejection = ApiError;

    async fn from_request(req: Request, _state: &S) -> Result<Self, Self::Rejection> {
        Self::extract_from_request(req).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::Request;
    use serde::{Deserialize, Serialize};

    #[derive(Debug, Serialize, Deserialize, PartialEq)]
    struct TestInput {
        name: String,
        #[serde(default)]
        age: Option<i32>,
    }

    fn make_request(body: &'static str, content_type: Option<&'static str>) -> Request<Body> {
        let mut req = Request::builder()
            .method("POST")
            .uri("/test")
            .body(Body::from(body))
            .unwrap();
        if let Some(ct) = content_type {
            req.headers_mut()
                .insert(header::CONTENT_TYPE, ct.parse().unwrap());
        }
        req
    }

    #[tokio::test]
    async fn parses_valid_json() {
        let req = make_request(
            r#"{"name":"alice","age":30}"#,
            Some("application/json"),
        );
        let ApiJson(parsed) = ApiJson::<TestInput>::extract_from_request(req)
            .await
            .expect("should parse");
        assert_eq!(parsed.name, "alice");
        assert_eq!(parsed.age, Some(30));
    }

    #[tokio::test]
    async fn parses_chinese_json() {
        let req = make_request(
            r#"{"name":"张三","age":25}"#,
            Some("application/json; charset=utf-8"),
        );
        let ApiJson(parsed) = ApiJson::<TestInput>::extract_from_request(req)
            .await
            .expect("should parse Chinese");
        assert_eq!(parsed.name, "张三");
        assert_eq!(parsed.age, Some(25));
    }

    #[tokio::test]
    async fn rejects_non_utf8_bytes() {
        // GBK 编码的 "完" (0xCD, 0xEA)，不是合法 UTF-8
        let bytes = b"{\"name\":\"\xCD\xEA\",}";
        let mut req = Request::builder()
            .method("POST")
            .uri("/test")
            .body(Body::from(bytes.to_vec()))
            .unwrap();
        req.headers_mut()
            .insert(header::CONTENT_TYPE, "application/json".parse().unwrap());
        let err = ApiJson::<TestInput>::extract_from_request(req)
            .await
            .expect_err("should reject non-UTF-8");
        let msg = err.message_str();
        assert!(
            msg.contains("UTF-8") || msg.contains("utf-8"),
            "expected UTF-8 hint, got: {msg}"
        );
        // v2.9.1：必须明确告诉 Windows 用户下一步用文件
        assert!(
            msg.contains("Windows") || msg.contains("GBK") || msg.contains("CP936"),
            "expected Windows / GBK / CP936 hint, got: {msg}"
        );
    }

    #[tokio::test]
    async fn rejects_multiline_json_with_hints() {
        // 真实 PowerShell Here-String / Git Bash 多行 JSON 场景：
        // 客户端把多行带换行符的字符串塞给 curl.exe，body 第一行常常是 `{ ` 后接换行
        // 但因为很多 shell 拼接会"吃掉"反引号行续，body 实际可能是：
        //   { title: "x" }  ← 注意 title 没加引号（shell 变量展开或拼接错位）
        // serde_json 在 `{` 后期待 `"`，看到 `t`，报 "key must be a string"
        let body = "{ title: \"x\" }";
        let req = make_request(body, Some("application/json"));
        let err = ApiJson::<TestInput>::extract_from_request(req)
            .await
            .expect_err("should reject unquoted key");
        let msg = err.message_str();
        assert!(
            msg.contains("JSON 解析失败"),
            "expected JSON parse fail, got: {msg}"
        );
        // v2.9.1：语法错误必须提示"单行 / 文件"建议
        assert!(
            msg.contains("单行") || msg.contains("--data-binary") || msg.contains("heredoc"),
            "expected single-line / file hint, got: {msg}"
        );
    }

    #[tokio::test]
    async fn rejects_empty_body() {
        let req = make_request("", Some("application/json"));
        let err = ApiJson::<TestInput>::extract_from_request(req)
            .await
            .expect_err("should reject empty");
        assert!(err.message_str().contains("请求体为空"), "got: {}", err.message_str());
    }

    #[tokio::test]
    async fn rejects_invalid_json() {
        let req = make_request("{bad json", Some("application/json"));
        let err = ApiJson::<TestInput>::extract_from_request(req)
            .await
            .expect_err("should reject invalid JSON");
        assert!(
            err.message_str().contains("JSON 解析失败"),
            "got: {}",
            err.message_str()
        );
    }

    #[tokio::test]
    async fn missing_content_type_hints() {
        // 没 Content-Type 头也应该能解析（只 warning）
        let req = make_request(r#"{"name":"bob"}"#, None);
        let ApiJson(parsed) = ApiJson::<TestInput>::extract_from_request(req)
            .await
            .expect("should parse without Content-Type");
        assert_eq!(parsed.name, "bob");
    }
}
