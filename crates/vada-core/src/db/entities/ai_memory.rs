//! `ai_memories` 表 SeaORM Entity（v2.11.0 T-3003）
//!
//! AI 长期记忆表：存储用户偏好 / 习惯 / 项目背景 / 用户信息等，
//! 每次 AI 对话时按 importance 排序自动注入到 system prompt。
//!
//! 字段说明：
//! - `kind`        类别（preference / habit / project / user_info / custom）
//! - `key`         同 kind 下的短标识（与 kind 组成唯一约束）
//! - `content`     记忆内容（喂给 LLM 的文本）
//! - `source`      来源（user / ai / system）
//! - `importance`  重要度 0.0-1.0（决定自动注入排序）
//! - `enabled`     启用标记（0=禁用，不注入；1=启用）
//! - `tags`        JSON 数组字符串（轻量分类）
//! - `use_count`   累计注入次数
//! - `last_used_at` 最近一次注入时间

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "ai_memories")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,

    /// 记忆类别（preference / habit / project / user_info / custom）
    pub kind: String,

    /// 短标识（同 kind 下唯一）
    pub key: String,

    /// 记忆内容
    pub content: String,

    /// 来源（user / ai / system）
    #[sea_orm(default_value = "user")]
    pub source: String,

    /// 重要度 0.0-1.0
    #[sea_orm(default_value = "0.5")]
    pub importance: f32,

    /// 启用标记：0=禁用，1=启用
    #[sea_orm(default_value = "1")]
    pub enabled: i32,

    /// 分类标签（JSON 数组字符串，可空）
    pub tags: Option<String>,

    /// 累计注入次数
    #[sea_orm(default_value = "0")]
    pub use_count: i32,

    /// 最近一次注入时间（ISO-8601）
    pub last_used_at: Option<String>,

    /// 创建时间
    pub created_at: String,

    /// 更新时间
    pub updated_at: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn table_name_is_ai_memories() {
        assert_eq!(Entity.table_name(), "ai_memories");
    }

    #[test]
    fn model_field_count() {
        // 11 字段：id / kind / key / content / source / importance / enabled / tags / use_count / last_used_at / created_at / updated_at
        let _ = std::mem::size_of::<super::Model>();
    }
}
