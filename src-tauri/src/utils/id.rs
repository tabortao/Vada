use uuid::Uuid;

/// 生成 UUID v4
pub fn new_uuid() -> String {
    Uuid::new_v4().to_string()
}

/// 当前 UTC 时间（ISO-8601 字符串）
pub fn now_iso() -> String {
    let now = time::OffsetDateTime::now_utc();
    now.format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_else(|_| "1970-01-01T00:00:00Z".to_string())
}

/// 解析 RFC3339 时间为本地日期（M1 预留，统计模块使用）
#[allow(dead_code)]
pub fn parse_date(s: &str) -> Option<time::Date> {
    let odt = time::OffsetDateTime::parse(s, &time::format_description::well_known::Rfc3339).ok()?;
    Some(odt.date())
}
