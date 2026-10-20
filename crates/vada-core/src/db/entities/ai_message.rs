//! `ai_messages` 表 SeaORM Entity（v2.11.0 T-3005）
//!
//! AI 对话消息表：每个对话下的每条消息一行。
//!
//! 字段说明：
//! - `conversation_id` 所属会话（FK → ai_conversations.id）
//! - `role`            角色：user / assistant / system / tool
//! - `content`         消息文本
//! - `tool_calls`      工具调用 JSON（仅 assistant 含 tool_call 时）
//! - `tool_call_id`    工具调用 ID（仅 role=tool 时，对应 assistant 的 id）
//! - `skill_trigger`   技能触发词（仅 user 消息；如 "/weekly"）

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "ai_messages")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,

    /// 所属会话（FK → ai_conversations.id）
    pub conversation_id: String,

    /// 角色：user / assistant / system / tool
    pub role: String,

    /// 消息内容
    pub content: String,

    /// 工具调用 JSON（仅 assistant 含 tool_call 时有值）
    pub tool_calls: Option<String>,

    /// 工具调用 ID（仅 role=tool 时有值）
    pub tool_call_id: Option<String>,

    /// v2.26.5 / T-3098：推理内容（DeepSeek R1 / o1）
    /// 仅 assistant 消息有值；流式期间累积自 `reasoning_delta`，流式结束持久化
    pub reasoning: Option<String>,

    /// 技能触发词（仅 user 消息）
    pub skill_trigger: Option<String>,

    /// 创建时间（ISO-8601）
    pub created_at: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    /// 多对一：消息 → 会话
    #[sea_orm(
        belongs_to = "super::ai_conversation::Entity",
        from = "Column::ConversationId",
        to = "super::ai_conversation::Column::Id"
    )]
    BelongsToConversation,
}

impl Related<super::ai_conversation::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::BelongsToConversation.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn table_name_is_ai_messages() {
        assert_eq!(Entity.table_name(), "ai_messages");
    }
}
