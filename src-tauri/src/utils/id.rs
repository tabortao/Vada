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

/// 生成附件上传时间戳 + 随机后缀（v1.5.0）
///
/// 格式：`YYYYMMDD_HH_MM_NNN`（例：`20260708_16_47_001`）
/// - 时间部分基于 UTC（与 `now_iso` 一致），精确到分钟
/// - `NNN` 是 3 位随机数（0–999），避免同一分钟内多次上传重名
pub fn attachment_stamp() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    use time::OffsetDateTime;
    let now = OffsetDateTime::now_utc();
    // 简易随机：纳秒时间戳 mod 1000（0–999）
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| (d.subsec_nanos() % 1000) as u32)
        .unwrap_or(0);
    attachment_stamp_from(now, nanos)
}

/// 测试辅助：用传入的 `now` + `nanos` 构造 stamp（用于单测断言固定输出）
pub fn attachment_stamp_from(now: time::OffsetDateTime, nanos: u32) -> String {
    let d = now.date();
    let t = now.time();
    format!(
        "{:04}{:02}{:02}_{:02}_{:02}_{:03}",
        d.year(),
        d.month() as u8,
        d.day(),
        t.hour(),
        t.minute(),
        nanos
    )
}
