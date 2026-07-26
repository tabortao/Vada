//! 标签 DTO（前端 IPC 用）
//!
//! v2.6.23 T-1075：新增 `icon / parent_id / sort_order / pinned / child_count` 字段
//! 支持二级标签 / emoji / 置顶 / 拖拽排序 / 子标签数。

use serde::{Deserialize, Serialize};

/// 标签 DTO（与前端 [`Tag`](../../../../types/tag.ts) 对齐）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Tag {
    pub id: String,
    pub name: String,
    pub color: String,
    pub scope: String,
    pub created_at: String,
    // ===== v2.6.23 T-1075 新增 =====
    /// emoji 图标（如 "🏷️"），可空
    #[serde(default)]
    pub icon: Option<String>,
    /// 上级标签 id（一级 = None）
    #[serde(default)]
    pub parent_id: Option<String>,
    /// 同父标签下的拖拽顺序
    #[serde(default)]
    pub sort_order: i32,
    /// 置顶标记
    #[serde(default)]
    pub pinned: i32,
    /// 一级标签的子标签数（仅 list 时计算；二级标签为 0）
    #[serde(default)]
    pub child_count: i64,
    /// v2.15.0 T-3063：标签下任务数（**未完成数** = active 类任务数）
    /// - 仅在 list 时计算
    /// - v2.18.2：一级标签为**聚合值**（自身 + 所有子标签总和）；二级标签为自身独立值
    #[serde(default)]
    pub task_count: Option<i64>,
}

/// 标签创建入参
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TagInput {
    pub name: String,
    pub color: String,
    #[serde(default = "default_scope")]
    pub scope: String,
    // ===== v2.6.23 T-1075 新增（可选，向后兼容） =====
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub parent_id: Option<String>,
    #[serde(default)]
    pub sort_order: Option<i32>,
    #[serde(default)]
    pub pinned: Option<i32>,
}

fn default_scope() -> String {
    "task".to_string()
}

/// 标签部分更新入参（v2.6.23 T-1075 新增）
///
/// 所有字段均可选；仅更新传入的字段。
/// 校验规则：
/// - name：不可包含禁用字符 `\ / " # : * ? > < |` 与空格
/// - parent_id：若 Some，必须指向 parent_id IS NULL 的标签（一级）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TagUpdate {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub icon: Option<Option<String>>, // 双 Option：None=不改，Some(None)=清空，Some(Some(v))=设置
    #[serde(default)]
    pub parent_id: Option<Option<String>>,
    #[serde(default)]
    pub sort_order: Option<i32>,
    #[serde(default)]
    pub pinned: Option<bool>,
}

/// 批量重排入参（v2.6.23 T-1075 新增）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TagReorderItem {
    pub id: String,
    pub sort_order: i32,
}
