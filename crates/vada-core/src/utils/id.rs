use uuid::Uuid;

/// 生成 UUID v4
pub fn new_uuid() -> String {
    Uuid::new_v4().to_string()
}

/// 当前本地时间（ISO-8601 字符串，带时区偏移，例如 `2026-07-14T14:44:00+08:00`）
///
/// **v2.6.16 关键修复**：v2.6.15 及之前用 `now_utc()` 返回 UTC Z 字符串（如 `...T06:44:00Z`）。
/// 这导致：
/// - 后端写 `created_at = "...T06:44:00Z"`（UTC 字符串）→ 前端 `new Date(z).getHours()`
///   转本地时区得到 14:44（看似正确），**但语义混乱**——同一个时间在 UTC 字符串里是凌晨 6:44
/// - 任务按创建时间排布时，时区跨日（如 UTC 16:00 = 北京 24:00 = 第二天 0:00）会
///   把"今天 23:50 创建"的任务归到"明天"——日历上"消失"了
/// - 用户在 TaskDetailPanel 看 `formatDateTime(started_at)` 显示"2026/07/14 06:44"
///   **而不是 14:44**（v2.6.15 之前的真实 bug）
///
/// **修复方案**：直接用 `chrono::Local` 输出**带时区偏移的本地时间字符串**。
/// 前端 `new Date("...+08:00")` 直接按 ISO 8601 解析，getHours() 返回 14（本地时区小时），
/// 与用户实际输入/创建时间完全一致。
///
/// 同时也修复了：
/// - 周视图按 started_at 排布（taskTimeKey 兜底到 started_at）的时区漂移
/// - 月视图跨日任务归类
pub fn now_iso() -> String {
    use chrono::Local;
    let now = Local::now();
    // 格式说明：
    // - %Y-%m-%dT%H:%M:%S：基本 ISO 8601 时间（秒级）
    // - %.f：纳秒精度（9 位，不足补 0，如 .123456789）—— **必须有亚秒精度**，
    //   否则连续两次调用在同一秒内会得到完全相同字符串，导致 SQLite 字符串
    //   排序出现"平局"（v2.6.16 回归：`list_orders_favorite_first` 测试失败）
    // - %:z：带冒号的时区偏移（如 +08:00）
    now.format("%Y-%m-%dT%H:%M:%S%.f%:z").to_string()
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
