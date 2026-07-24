//! 时间工具
//!
//! v2.13.3 / T-3033-fix3：提供 `get_current_time` 工具。
//!
//! ## 设计动机
//! 业界共识：当前日期应作为 LLM 上下文的基础设施（[Omi #4841](https://github.com/BasedHardware/omi/issues/4841) /
//! [Squad #960](https://github.com/bradygaster/squad/issues/960) / [Ansvisor #136](https://github.com/ansvisor/ansvisor/issues/136) /
//! [Hermes #49407](https://github.com/NousResearch/hermes-agent/issues/49407)）。
//!
//! 注入方式有两种，**两者互补**：
//! - **被动注入**：在 system prompt 里写死每次都带 — 见 [`crate::ai::prompts::build_system_prompt_with_date`]
//!   适合 Vada 内部 AI 助理（每次请求都拼上"📅 当前时间上下文"段）
//! - **主动拉取**：暴露 `get_current_time` 工具让 LLM 自己调 — 见本文件
//!   适合第三方 MCP 客户端（Cherry Studio / Claude Desktop / Cursor）
//!   这些客户端**未必会把 system prompt 注入的时间字段传进 LLM 上下文**，
//!   但 MCP 工具列表是必然会传的，所以 `get_current_time` 工具的**可见性显著高于** system prompt 注入
//!
//! ## LLM 推荐使用流程
//! ```text
//! 用户：「明天中午12点吃肯德基」
//! 1. LLM 调 `get_current_time` → `current_date="2026-07-24"`, `weekday_zh="星期五"`
//! 2. LLM 算明天 = "2026-07-25"（加 1 天）
//! 3. LLM 拼 `due_date = "2026-07-25T12:00:00+08:00"`
//! 4. LLM 调 `create_task({ title: "...", due_date: "2026-07-25T12:00:00+08:00" })`
//!    → 服务端不再需要任何修正，任务直接创建
//! ```
//!
//! ## v2.13.3 兜底
//! 即使 LLM 没用本工具（仍用训练数据时间），`create_task` / `update_task` 也会
//! 软自动修正（保留时分秒 + 时区，替换日期），并在响应里附 `_warning`。
//! 本工具是**预防**层，自动修正是**兜底**层。

use async_trait::async_trait;
use serde_json::{json, Value};
use std::sync::Arc;

use crate::utils::error::CmdResult;

use super::{Tool, ToolContext, ToolHandler, ToolResult};

// =============================================================================
// get_current_time
// =============================================================================

/// v2.13.3 / T-3033-fix3：获取服务端当前时间
///
/// 无入参；返回多时区、多格式的当前时间字段供 LLM 自由组合。
pub struct GetCurrentTime;

#[async_trait]
impl ToolHandler for GetCurrentTime {
    async fn execute(&self, _ctx: &ToolContext, _args: Value) -> CmdResult<ToolResult> {
        // 委托给公开函数，便于单测
        Ok(get_current_time_response())
    }
}

/// v2.13.3 / T-3033-fix3：构造 get_current_time 的 JSON 响应
///
/// 抽成公开函数（pub）便于单测：测试不需要构造 `ToolContext` / `AppHandle`，
/// 直接验证时间字段计算逻辑。
pub fn get_current_time_response() -> Value {
    let now_utc = chrono::Utc::now();
    // Vada 99% 中国用户；硬编码 +08:00
    // 未来支持多用户时改为 settings.timezone
    let local = now_utc.with_timezone(&chrono::FixedOffset::east_opt(8 * 3600).unwrap());
    let weekday_num: u32 = local.format("%w").to_string().parse().unwrap_or(0);
    json!({
        // 机器友好：ISO-8601 UTC（带时区，LLM 拼参数首选）
        "server_now": now_utc.to_rfc3339(),
        // 本地时区分项（LLM 处理"中午/晚上/明天"等口语首选）
        "current_date": local.format("%Y-%m-%d").to_string(),
        "current_time": local.format("%H:%M:%S").to_string(),
        "timezone": "Asia/Shanghai",
        "timezone_offset": "+08:00",
        // 星期（LLM 处理"下周一/周末"等需要）
        "weekday": local.format("%A").to_string(),
        "weekday_zh": weekday_zh(weekday_num),
        // Unix 时间戳（秒；LLM 做日期算术可用）
        "timestamp": now_utc.timestamp(),
    })
}

fn weekday_zh(w: u32) -> &'static str {
    match w {
        0 => "星期日",
        1 => "星期一",
        2 => "星期二",
        3 => "星期三",
        4 => "星期四",
        5 => "星期五",
        6 => "星期六",
        _ => "未知",
    }
}

fn get_current_time_tool() -> Tool {
    Tool {
        name: "get_current_time",
        description: "获取 Vada 服务端当前时间（用于拼装 ISO-8601 时间戳）。\n\n**何时调用**：\n- 在调用 `create_task` / `update_task` 等需要传 `due_date` / `started_at` 的工具之前\n- 用户提到「今天 / 明天 / 中午 / 晚上 / 下周一」等相对或口语时间时\n- 任何需要拼装完整 ISO-8601 时间戳的场景\n- 距离上一次调用超过 1 分钟（时间会变化）\n\n**返回字段**：\n- `server_now`：ISO-8601 UTC（带时区，机器友好，LLM 拼参数首选）\n- `current_date`：服务端当前日期 `YYYY-MM-DD`（本地时区）\n- `current_time`：服务端当前时间 `HH:MM:SS`（本地时区）\n- `timezone`：时区名（当前 `Asia/Shanghai`）\n- `timezone_offset`：时区偏移（如 `+08:00`）\n- `weekday`：英文星期\n- `weekday_zh`：中文星期（便于「下周一 / 周末」换算）\n- `timestamp`：Unix 时间戳（秒，LLM 做日期算术可用）\n\n**使用示例**：\n```\n用户：「明天中午12点吃肯德基」\n1. 调 get_current_time → current_date=\"2026-07-24\"，weekday_zh=\"星期五\"\n2. 算明天 = \"2026-07-25\"（+1 天）\n3. 拼 due_date = \"2026-07-25T12:00:00+08:00\"\n4. 调 create_task({ title: \"中午12点吃肯德基\", due_date: \"2026-07-25T12:00:00+08:00\" })\n```\n\n**最佳实践**：每个会话开始时调一次缓存住时间戳，长对话超过 1 分钟再调一次刷新。",
        parameters: json!({
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "required": []
        }),
        handler: Arc::new(GetCurrentTime),
    }
}

/// 全部时间工具（v2.13.3：1 个 — get_current_time）
pub fn tools() -> Vec<Tool> {
    vec![get_current_time_tool()]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::utils::error::CmdResult;

    #[test]
    fn time_tools_count_is_1() {
        assert_eq!(tools().len(), 1);
        assert_eq!(tools()[0].name, "get_current_time");
    }

    #[test]
    fn get_current_time_requires_no_params() {
        let tool = &tools()[0];
        assert!(tool.parameters["properties"]
            .as_object()
            .unwrap()
            .is_empty());
        let required = tool.parameters["required"].as_array().unwrap();
        assert!(required.is_empty());
    }

    #[test]
    fn get_current_time_description_mentions_create_task() {
        // 描述里必须显式提到 create_task / due_date，引导 LLM 联动
        let desc = tools()[0].description;
        assert!(desc.contains("create_task"), "描述必须提到 create_task");
        assert!(desc.contains("due_date"), "描述必须提到 due_date");
        assert!(desc.contains("server_now"), "描述必须列出 server_now 字段");
        assert!(desc.contains("current_date"), "描述必须列出 current_date 字段");
    }

    #[test]
    fn weekday_zh_all_values() {
        assert_eq!(weekday_zh(0), "星期日");
        assert_eq!(weekday_zh(1), "星期一");
        assert_eq!(weekday_zh(2), "星期二");
        assert_eq!(weekday_zh(3), "星期三");
        assert_eq!(weekday_zh(4), "星期四");
        assert_eq!(weekday_zh(5), "星期五");
        assert_eq!(weekday_zh(6), "星期六");
        assert_eq!(weekday_zh(7), "未知");
    }

    /// 端到端测试：直接调 `get_current_time_response()` 验证所有字段。
    /// 不需要构造 `ToolContext` / `AppHandle`（这是无 ctx 工具）。
    #[test]
    fn get_current_time_returns_all_fields() {
        let result = get_current_time_response();
        // 必须含所有字段
        assert!(result["server_now"].is_string(), "缺 server_now");
        assert!(result["current_date"].is_string(), "缺 current_date");
        assert!(result["current_time"].is_string(), "缺 current_time");
        assert_eq!(result["timezone"], "Asia/Shanghai");
        assert_eq!(result["timezone_offset"], "+08:00");
        assert!(result["weekday"].is_string(), "缺 weekday");
        assert!(result["weekday_zh"].is_string(), "缺 weekday_zh");
        assert!(result["timestamp"].is_i64(), "缺 timestamp");
        // current_date 形如 "2026-07-24"
        let cd = result["current_date"].as_str().unwrap();
        assert_eq!(cd.len(), 10, "current_date 必须是 YYYY-MM-DD");
        assert_eq!(cd.chars().nth(4), Some('-'));
        assert_eq!(cd.chars().nth(7), Some('-'));
        // current_time 形如 "09:05:00"
        let ct = result["current_time"].as_str().unwrap();
        assert_eq!(ct.len(), 8, "current_time 必须是 HH:MM:SS");
        // server_now 必须是合法 ISO-8601
        let sn = result["server_now"].as_str().unwrap();
        let server_time = chrono::DateTime::parse_from_rfc3339(sn)
            .expect("server_now 必须是合法 ISO-8601");
        // timestamp 必须 > 0
        let ts = result["timestamp"].as_i64().unwrap();
        assert!(ts > 0, "timestamp 必须 > 0");
        // weekday_zh 必须是合法中文星期
        let wzh = result["weekday_zh"].as_str().unwrap();
        assert!(["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"].contains(&wzh),
                "weekday_zh 必须是合法中文星期，实际 = {wzh}");
        // 服务端时间漂移必须 < 5 秒
        let now = chrono::Utc::now();
        let drift = (now - server_time.with_timezone(&chrono::Utc)).num_seconds().abs();
        assert!(drift < 5, "服务端时间漂移必须 < 5 秒，实际 = {drift}");
        // current_date 和 server_now 的日期部分应该一致（都反映"今天"）
        let sn_date = server_time.format("%Y-%m-%d").to_string();
        // 注意：current_date 是 +08:00 下的日期，server_now 是 UTC 的日期
        // 在跨日的极少数情况下（北京时间 08:00 前），可能差 1 天
        // 接受 ±1 天的容差
        let cd_date = chrono::NaiveDate::parse_from_str(cd, "%Y-%m-%d").unwrap();
        let sn_naive = chrono::NaiveDate::parse_from_str(&sn_date, "%Y-%m-%d").unwrap();
        let diff_days = (cd_date - sn_naive).num_days().abs();
        assert!(diff_days <= 1, "current_date 与 server_now 日期应一致（±1 天），实际 current_date={cd}, server_now_date={sn_date}");
    }
}
