//! AI 记忆 DTO（v2.11.0 T-3003）
//!
//! 与前端 `types/ai.ts` 对齐：AI 长期记忆的 CRUD 入参 / 返回值。
//!
//! 字段语义：
//! - `kind`       类别：preference / habit / project / user_info / custom
//! - `key`        同 kind 下的短标识（人类可读）
//! - `content`    记忆文本
//! - `source`     来源：user / ai / system
//! - `importance` 重要度 0.0-1.0（自动注入排序权重）
//! - `enabled`    是否启用（禁用后不自动注入）
//! - `tags`       分类标签数组（前端过滤用）

use serde::{Deserialize, Serialize};

/// 记忆类别枚举（字符串值对应 DB kind 字段）
pub const MEMORY_KINDS: &[&str] = &["preference", "habit", "project", "user_info", "custom"];

/// 来源枚举
pub const MEMORY_SOURCES: &[&str] = &["user", "ai", "system"];

/// 记忆 DTO（与前端 `AiMemory` 对齐）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AiMemory {
    pub id: String,
    pub kind: String,
    pub key: String,
    pub content: String,
    pub source: String,
    pub importance: f32,
    pub enabled: i32,
    pub tags: Option<Vec<String>>,
    pub use_count: i32,
    pub last_used_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// 记忆创建入参
///
/// `id` 由后端生成；`tags` / `source` / `importance` / `enabled` 有默认值。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiMemoryInput {
    pub kind: String,
    pub key: String,
    pub content: String,
    #[serde(default = "default_source")]
    pub source: String,
    #[serde(default = "default_importance")]
    pub importance: f32,
    #[serde(default = "default_enabled")]
    pub enabled: i32,
    #[serde(default)]
    pub tags: Option<Vec<String>>,
}

fn default_source() -> String {
    "user".to_string()
}
fn default_importance() -> f32 {
    0.5
}
fn default_enabled() -> i32 {
    1
}

/// 记忆部分更新入参（双 Option 用于清空语义）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AiMemoryUpdate {
    #[serde(default)]
    pub content: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub importance: Option<f32>,
    #[serde(default)]
    pub enabled: Option<i32>,
    #[serde(default)]
    pub tags: Option<Option<Vec<String>>>,
}

/// 列表过滤入参
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AiMemoryFilter {
    #[serde(default)]
    pub kind: Option<String>,
    #[serde(default)]
    pub enabled: Option<i32>,
    #[serde(default)]
    pub keyword: Option<String>,
    /// v2.11.0 T-3005：限定到某个对话（None=全局记忆；Some(cid)=该对话专属）
    #[serde(default)]
    pub conversation_id: Option<String>,
}

/// 自动注入的查询结果（轻量 DTO，只含核心字段）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiMemoryPromptItem {
    pub id: String,
    pub kind: String,
    pub key: String,
    pub content: String,
    pub importance: f32,
    pub tags: Option<Vec<String>>,
}

/// 记忆分类统计（用于 UI 侧边栏）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiMemoryKindStats {
    pub kind: String,
    pub count: i64,
    pub enabled_count: i64,
}
