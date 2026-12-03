//! v2.35.0：Web 端静态资源内嵌与查找
//!
//! 设计目标：
//! - 前端拆分为多个 ES Module / CSS 文件，编译期用 `include_str!` / `include_bytes!`
//!   内嵌进二进制，运行时不依赖外部文件，避免打包漏文件；
//! - 只暴露 `/assets/*`、`/icons/*`、`/manifest.webmanifest`、`/sw.js` 四个前缀，
//!   其余路径仍走 SPA 或 404；
//! - 纯函数 [`asset_for`] 返回 `(字节, Content-Type, Cache-Control)`，便于单测。
//!
//! 调用入口：
//! - [`index_html`] 由 `mod.rs` 的 `/` 与 SPA fallback 使用；
//! - [`serve`] 由 `mod.rs` 的静态路由处理函数使用。

use axum::http::{header, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};

use crate::api::error::ApiError;

/// 单页入口（仅壳，脚本全部外置以满足 `script-src 'self'`）
pub const INDEX_HTML: &str = include_str!("app.html");

/// 静态资源缓存策略：升级后立即生效（文件体积小，无需强缓存）
const CACHE_ASSET: &str = "no-cache";
/// 图标缓存 7 天（内容随版本变化时文件名不变，但图标很少改动）
const CACHE_ICON: &str = "public, max-age=604800";

macro_rules! text_assets {
    ($(($path:literal, $file:literal, $mime:expr, $cache:expr)),* $(,)?) => {
        pub fn asset_for(path: &str) -> Option<(&'static [u8], &'static str, &'static str)> {
            match path {
                $( $path => Some((include_bytes!($file), $mime, $cache)), )*
                _ => None,
            }
        }
    };
}

// 注意：`include_bytes!` 的相对路径以本文件所在目录为基准。
text_assets! {
    ("/assets/app.js", "assets/app.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/api.js", "assets/api.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/store.js", "assets/store.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/router.js", "assets/router.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/ui.js", "assets/ui.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/icons.js", "assets/icons.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/utils/date.js", "assets/utils/date.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/utils/task.js", "assets/utils/task.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/components/task-row.js", "assets/components/task-row.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/components/task-detail.js", "assets/components/task-detail.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/components/quick-add.js", "assets/components/quick-add.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/components/filter-sheet.js", "assets/components/filter-sheet.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/views/auth.js", "assets/views/auth.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/views/today.js", "assets/views/today.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/views/tasks.js", "assets/views/tasks.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/views/projects.js", "assets/views/projects.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/views/me.js", "assets/views/me.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/views/search.js", "assets/views/search.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/assets/styles/tokens.css", "assets/styles/tokens.css", "text/css; charset=utf-8", CACHE_ASSET),
    ("/assets/styles/layout.css", "assets/styles/layout.css", "text/css; charset=utf-8", CACHE_ASSET),
    ("/assets/styles/components.css", "assets/styles/components.css", "text/css; charset=utf-8", CACHE_ASSET),
    ("/manifest.webmanifest", "manifest.webmanifest", "application/manifest+json; charset=utf-8", CACHE_ASSET),
    ("/sw.js", "sw.js", "text/javascript; charset=utf-8", CACHE_ASSET),
    ("/icons/icon-192.png", "icons/icon-192.png", "image/png", CACHE_ICON),
    ("/icons/icon-512.png", "icons/icon-512.png", "image/png", CACHE_ICON),
    ("/icons/apple-touch-icon.png", "icons/apple-touch-icon.png", "image/png", CACHE_ICON),
    ("/icons/favicon.png", "icons/favicon.png", "image/png", CACHE_ICON),
}

/// 构造静态资源响应
///
/// - 命中：200 + Content-Type + Cache-Control（`/sw.js` 额外允许根作用域）
/// - 未命中：404 JSON（不落到 SPA，避免把错误路径当页面返回）
pub fn serve(path: &str) -> Response {
    let Some((bytes, mime, cache)) = asset_for(path) else {
        return ApiError::NotFound("静态资源不存在".into()).into_response();
    };

    let mut res = (StatusCode::OK, bytes).into_response();
    let headers = res.headers_mut();
    headers.insert(header::CONTENT_TYPE, HeaderValue::from_static(mime));
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static(cache));
    if path == "/sw.js" {
        headers.insert(
            header::HeaderName::from_static("service-worker-allowed"),
            HeaderValue::from_static("/"),
        );
    }
    res
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_scripts_and_styles_with_mime() {
        let (_, mime, cache) = asset_for("/assets/app.js").expect("app.js 应存在");
        assert_eq!(mime, "text/javascript; charset=utf-8");
        assert_eq!(cache, CACHE_ASSET);

        let (_, mime, _) = asset_for("/assets/styles/tokens.css").expect("tokens.css 应存在");
        assert_eq!(mime, "text/css; charset=utf-8");
    }

    #[test]
    fn resolves_manifest_and_sw() {
        let (_, mime, _) = asset_for("/manifest.webmanifest").expect("manifest 应存在");
        assert_eq!(mime, "application/manifest+json; charset=utf-8");

        let (_, mime, _) = asset_for("/sw.js").expect("sw.js 应存在");
        assert_eq!(mime, "text/javascript; charset=utf-8");
    }

    #[test]
    fn resolves_icons_with_long_cache() {
        let (bytes, mime, cache) = asset_for("/icons/icon-192.png").expect("图标应存在");
        assert_eq!(mime, "image/png");
        assert_eq!(cache, CACHE_ICON);
        assert!(bytes.len() > 100);
    }

    #[test]
    fn rejects_unknown_and_traversal_paths() {
        assert!(asset_for("/assets/nope.js").is_none());
        assert!(asset_for("/assets/../app.html").is_none());
        assert!(asset_for("/icons/icon.ico").is_none());
        assert!(asset_for("/").is_none());
    }

    #[test]
    fn index_html_is_shell() {
        assert!(INDEX_HTML.contains("/assets/app.js"));
        assert!(INDEX_HTML.contains("manifest.webmanifest"));
    }
}
