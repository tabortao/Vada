//! v2.9.0：`/api/v1/health` 健康检查端点（公开，无需鉴权）
//!
//! 返回当前服务版本与运行状态，供脚本/监控快速判断服务是否可用。

use axum::Json;
use serde::Serialize;

/// 健康检查响应
#[derive(Debug, Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub version: &'static str,
    pub service: &'static str,
}

pub async fn health() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        version: env!("CARGO_PKG_VERSION"),
        service: "vada",
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn health_response_contains_required_fields() {
        let r = HealthResponse {
            status: "ok",
            version: "test",
            service: "vada",
        };
        let j = serde_json::to_string(&r).unwrap();
        assert!(j.contains("\"status\":\"ok\""));
        assert!(j.contains("\"service\":\"vada\""));
    }
}
