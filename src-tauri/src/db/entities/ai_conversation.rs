//! `ai_conversations` 表 SeaORM Entity（v2.11.0 T-3005）
//!
//! AI 多对话历史：每个对话一行，关联若干 ai_messages。
//!
//! 字段说明：
//! - `title`           会话标题（用户命名或自动取首条 user 消息前 20 字）
//! - `system_snapshot` 创建时的 soul+memory+skill 拼装快照（v2.12+ 复现/审计用）
//! - `provider`        关联的 AI 供应商名（多供应商区分）
//! - `archived`        软删除标记（1=归档，0=正常）
//! - `created_at`      创建时间
//! - `updated_at`      最近活跃时间（发送消息时刷新）

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "ai_conversations")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,

    /// 会话标题（≤ 100 字）
    pub title: String,

    /// 创建时的系统快照（soul+memory+skill 拼装结果）
    pub system_snapshot: Option<String>,

    /// 关联的 AI 供应商名（默认 "default"）
    #[sea_orm(default_value = "default")]
    pub provider: String,

    /// 是否归档（1=归档，0=正常）
    #[sea_orm(default_value = "0")]
    pub archived: i32,

    /// 创建时间（ISO-8601）
    pub created_at: String,

    /// 更新时间（ISO-8601）
    pub updated_at: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    /// 一对多：会话 → 消息
    #[sea_orm(has_many = "super::ai_message::Entity")]
    AiMessages,
}

impl Related<super::ai_message::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::AiMessages.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn table_name_is_ai_conversations() {
        assert_eq!(Entity.table_name(), "ai_conversations");
    }
}
