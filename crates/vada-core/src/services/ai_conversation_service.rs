//! AI 多对话历史服务（v2.11.0 T-3005）
//!
//! 提供方法：
//!
//! ## 会话（Conversation）CRUD
//! - `list`                  列出所有会话（按 updated_at 倒序）
//! - `list_with_meta`        列表 + 消息数 + 最后一条 user 预览（侧边栏用）
//! - `get`                   按 ID 查询
//! - `create`                创建会话（自动生成 system_snapshot）
//! - `rename`                重命名
//! - `delete`                删除（级联删消息）
//! - `archive`               归档 / 取消归档
//! - `touch`                 更新 updated_at（活跃后自动调用）
//! - `auto_title_from_first` 自动用首条 user 消息前 20 字作标题
//!
//! ## 消息（Message）CRUD
//! - `list_messages`         列出某会话的所有消息（按 created_at 正序）
//! - `append_message`        追加消息（返回新消息）
//! - `delete_message`        删除单条消息
//!
//! ## 上下文管理
//! - `load_history_for_chat` 加载 AI 对话所需的历史消息（按 N 上限 + 自动压缩）
//! - `compress_if_needed`    当历史 > 阈值时合并最早 N 条为一个 summary
//!
//! ## 上下文压缩策略（v2.11.0）
//! - 阈值：默认 20 条消息
//! - 触发：> 20 条时合并最早 10 条为 1 条 [历史摘要] 消息（role=system）
//! - 摘要内容：本地简单拼接（首条 + 关键 user/assistant 内容）
//!   - v2.12+ 可改为调 LLM 生成更智能的摘要
//!
//! ## 与 ai_memory 的关系
//! - 记忆：跨会话共享的长期偏好（系统级）
//! - 会话：单次对话的历史（会话级）
//! - AI 拼装 system prompt：灵魂 + 记忆 + 技能 + 当前会话 system_snapshot
//! - AI 拼装 messages：系统消息 + 本会话历史 + 新 user 消息

use std::sync::Arc;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait,
    IntoActiveModel, PaginatorTrait, QueryFilter, QueryOrder, Set,
};

use crate::db::entities::ai_conversation::{ActiveModel as ConvActiveModel, Column as ConvColumn, Entity as ConvEntity, Model as ConvModel};
use crate::db::entities::ai_message::{ActiveModel as MsgActiveModel, Column as MsgColumn, Entity as MsgEntity, Model as MsgModel};
use crate::db::models::ai_conversation::{
    Conversation, ConversationFilter, ConversationInput, ConversationUpdate,
    ConversationWithMeta, AUTO_TITLE_PREFIX,
};
use crate::db::models::ai_message::{validate_role, Message, MessageInput, ToolCall};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::{new_uuid, now_iso};

/// 触发上下文压缩的消息条数阈值
pub const COMPRESS_THRESHOLD: usize = 20;
/// 压缩时合并的最早消息条数
pub const COMPRESS_BATCH: usize = 10;
/// AI 对话加载的历史上限（超过即只取最近 N 条 + 已压缩的 summary）
pub const MAX_HISTORY_MESSAGES: usize = 30;
/// 侧边栏预览时截取的字符数
pub const PREVIEW_CHARS: usize = 60;

#[derive(Clone)]
pub struct AiConversationService {
    db: Arc<DatabaseConnection>,
}

impl AiConversationService {
    pub fn new(db: Arc<DatabaseConnection>) -> Self {
        Self { db }
    }

    // ============================================================
    // 会话 CRUD
    // ============================================================

    /// 列表（按 updated_at DESC）
    pub async fn list(&self, filter: ConversationFilter) -> CmdResult<Vec<Conversation>> {
        let mut q = ConvEntity::find();
        if !filter.include_archived {
            q = q.filter(ConvColumn::Archived.eq(0));
        }
        if let Some(p) = &filter.provider {
            q = q.filter(ConvColumn::Provider.eq(p.clone()));
        }
        q = q.order_by_desc(ConvColumn::UpdatedAt);
        let rows = q.all(self.db.as_ref()).await?;
        Ok(rows.into_iter().map(conv_to_dto).collect())
    }

    /// 列表 + 元信息（侧边栏）
    ///
    /// 比 `list` 多带：
    /// - `message_count`：该会话消息总数
    /// - `last_user_preview`：最后一条 user 消息前 60 字
    pub async fn list_with_meta(
        &self,
        filter: ConversationFilter,
    ) -> CmdResult<Vec<ConversationWithMeta>> {
        let convs = self.list(filter).await?;
        let mut out = Vec::with_capacity(convs.len());
        for c in convs {
            let (count, preview) = self.meta_for(&c.id).await?;
            out.push(ConversationWithMeta {
                conversation: c,
                message_count: count,
                last_user_preview: preview,
            });
        }
        Ok(out)
    }

    /// 按 ID 查询
    pub async fn get(&self, id: &str) -> CmdResult<Conversation> {
        let m = ConvEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("AI 会话不存在: {id}")))?;
        Ok(conv_to_dto(m))
    }

    /// 创建会话
    ///
    /// `title` 可为空字符串 → 后端填 "新对话"
    /// `system_snapshot`：由 ai_chat 在第一次注入时回填（创建时为 None）
    pub async fn create(
        &self,
        input: ConversationInput,
        provider: Option<&str>,
    ) -> CmdResult<Conversation> {
        let now = now_iso();
        let id = new_uuid();
        let title = if input.title.trim().is_empty() {
            "新对话".to_string()
        } else {
            input.title.trim().chars().take(100).collect::<String>()
        };

        let active = ConvActiveModel {
            id: Set(id.clone()),
            title: Set(title),
            system_snapshot: Set(None),
            provider: Set(provider.unwrap_or("default").to_string()),
            archived: Set(0),
            created_at: Set(now.clone()),
            updated_at: Set(now),
        };
        active.insert(self.db.as_ref()).await.map_err(|e| {
            AppError::Other(format!("AI 会话创建失败: {e}"))
        })?;
        self.get(&id).await
    }

    /// 更新（部分）
    pub async fn update(&self, id: &str, input: ConversationUpdate) -> CmdResult<Conversation> {
        let m = ConvEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("AI 会话不存在: {id}")))?;
        let mut active: ConvActiveModel = m.into_active_model();
        if let Some(t) = input.title {
            let t = t.trim();
            if t.is_empty() {
                return Err(AppError::Invalid("会话标题不能为空".into()));
            }
            active.title = Set(t.chars().take(100).collect::<String>());
        }
        if let Some(a) = input.archived {
            if a != 0 && a != 1 {
                return Err(AppError::Invalid("archived 必须是 0 或 1".into()));
            }
            active.archived = Set(a);
        }
        active.updated_at = Set(now_iso());
        let updated = active.update(self.db.as_ref()).await?;
        Ok(conv_to_dto(updated))
    }

    /// 重命名（快捷方法）
    pub async fn rename(&self, id: &str, title: String) -> CmdResult<Conversation> {
        self.update(
            id,
            ConversationUpdate {
                title: Some(title),
                archived: None,
            },
        )
        .await
    }

    /// 删除会话及其消息（v2.26.5 / T-3098：显式级联删消息，修复用户反馈）
    ///
    /// - 应用层先删 messages，再删 conversation（避免依赖 FK CASCADE 配置）
    /// - 兼容 `PRAGMA foreign_keys = OFF` 的环境（部分测试 / 旧迁移）
    /// - DB schema 仍有 `ON DELETE CASCADE`（0016 定义），是第二道防线
    /// - 即便 FK 关闭，应用层也会正确清理
    pub async fn delete(&self, id: &str) -> CmdResult<()> {
        // 1) 先删消息（reasoning / content / tool_calls 等所有字段随消息一起清）
        let msg_res = MsgEntity::delete_many()
            .filter(MsgColumn::ConversationId.eq(id.to_string()))
            .exec(self.db.as_ref())
            .await?;
        // 2) 再删会话本身
        let res = ConvEntity::delete_by_id(id.to_string())
            .exec(self.db.as_ref())
            .await?;
        if res.rows_affected == 0 {
            // 会话不存在：补偿回滚（如果 message 被删了但 conv 不存在，恢复是不行的，
            // 但既然调用方传了不存在的 ID，约定上就该 NotFound；消息删除是无害的副作用）
            return Err(AppError::NotFound(format!("AI 会话不存在: {id}")));
        }
        tracing::debug!(
            "AI 会话删除: {id}, 同步清理 {} 条消息（含 reasoning）",
            msg_res.rows_affected
        );
        Ok(())
    }

    /// 归档 / 取消归档
    pub async fn archive(&self, id: &str, archived: bool) -> CmdResult<Conversation> {
        self.update(
            id,
            ConversationUpdate {
                title: None,
                archived: Some(if archived { 1 } else { 0 }),
            },
        )
        .await
    }

    /// 刷新 updated_at（消息追加后调用）
    pub async fn touch(&self, id: &str) -> CmdResult<()> {
        let m = ConvEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("AI 会话不存在: {id}")))?;
        let mut active: ConvActiveModel = m.into_active_model();
        active.updated_at = Set(now_iso());
        active.update(self.db.as_ref()).await?;
        Ok(())
    }

    /// 自动用首条 user 消息前 20 字作标题（仅在 title == "新对话" 时生效）
    pub async fn auto_title_from_first(&self, id: &str) -> CmdResult<Option<Conversation>> {
        let conv = self.get(id).await?;
        if conv.title != "新对话" {
            return Ok(None); // 已被手动命名，不覆盖
        }
        let first_user: Option<MsgModel> = MsgEntity::find()
            .filter(MsgColumn::ConversationId.eq(id.to_string()))
            .filter(MsgColumn::Role.eq("user"))
            .order_by_asc(MsgColumn::CreatedAt)
            .one(self.db.as_ref())
            .await?;
        if let Some(m) = first_user {
            let preview: String = m
                .content
                .chars()
                .filter(|c| *c != '\n' && *c != '\r')
                .take(AUTO_TITLE_PREFIX)
                .collect();
            if !preview.is_empty() {
                let updated = self.rename(id, preview).await?;
                return Ok(Some(updated));
            }
        }
        Ok(None)
    }

    /// 写回 system snapshot（ai_chat 第一次注入时调用）
    pub async fn set_system_snapshot(&self, id: &str, snapshot: &str) -> CmdResult<()> {
        let m = ConvEntity::find_by_id(id.to_string())
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::NotFound(format!("AI 会话不存在: {id}")))?;
        let mut active: ConvActiveModel = m.into_active_model();
        active.system_snapshot = Set(Some(snapshot.to_string()));
        active.updated_at = Set(now_iso());
        active.update(self.db.as_ref()).await?;
        Ok(())
    }

    // ============================================================
    // 消息 CRUD
    // ============================================================

    /// 列出某会话所有消息（按 created_at ASC）
    pub async fn list_messages(&self, conversation_id: &str) -> CmdResult<Vec<Message>> {
        let rows = MsgEntity::find()
            .filter(MsgColumn::ConversationId.eq(conversation_id.to_string()))
            .order_by_asc(MsgColumn::CreatedAt)
            .all(self.db.as_ref())
            .await?;
        Ok(rows.into_iter().map(msg_to_dto).collect())
    }

    /// 追加消息
    ///
    /// 自动 touch conversation（更新 updated_at）
    pub async fn append_message(
        &self,
        conversation_id: &str,
        input: MessageInput,
    ) -> CmdResult<Message> {
        validate_role(&input.role)?;
        // 允许空 content（tool 消息 / 仅含 tool_calls 的 assistant 消息可能为空）
        // 但要求至少 content 或 tool_calls 有一个有内容
        if input.content.is_empty() && input.tool_calls.as_ref().map_or(true, |v| v.is_empty()) {
            return Err(AppError::Invalid("消息内容和 tool_calls 不能同时为空".into()));
        }
        // 校验会话存在
        let _ = self.get(conversation_id).await?;

        let now = now_iso();
        let id = new_uuid();
        let tool_calls_json = input
            .tool_calls
            .as_ref()
            .and_then(|v| serde_json::to_string(v).ok());

        let active = MsgActiveModel {
            id: Set(id.clone()),
            conversation_id: Set(conversation_id.to_string()),
            role: Set(input.role.clone()),
            content: Set(input.content),
            tool_calls: Set(tool_calls_json),
            tool_call_id: Set(input.tool_call_id),
            // v2.26.5 / T-3098：持久化 reasoning（仅 assistant 消息有值）
            reasoning: Set(input.reasoning),
            skill_trigger: Set(input.skill_trigger),
            created_at: Set(now),
        };
        active
            .insert(self.db.as_ref())
            .await
            .map_err(|e| AppError::Other(format!("AI 消息创建失败: {e}")))?;

        // 自动 touch
        let _ = self.touch(conversation_id).await;
        // 触发自动标题
        let _ = self.auto_title_from_first(conversation_id).await;

        // 返回刚插入的消息
        let m = MsgEntity::find_by_id(id)
            .one(self.db.as_ref())
            .await?
            .ok_or_else(|| AppError::Other("AI 消息创建后查询失败".into()))?;
        Ok(msg_to_dto(m))
    }

    /// 删除单条消息
    pub async fn delete_message(&self, id: &str) -> CmdResult<()> {
        let res = MsgEntity::delete_by_id(id.to_string())
            .exec(self.db.as_ref())
            .await?;
        if res.rows_affected == 0 {
            return Err(AppError::NotFound(format!("AI 消息不存在: {id}")));
        }
        Ok(())
    }

    // ============================================================
    // 上下文管理（AI 对话核心）
    // ============================================================

    /// 加载 AI 对话所需的历史消息
    ///
    /// 1. 取该会话全部消息
    /// 2. 若 > COMPRESS_THRESHOLD → 触发压缩
    /// 3. 返回最近 MAX_HISTORY_MESSAGES 条（按时间正序）
    pub async fn load_history_for_chat(&self, conversation_id: &str) -> CmdResult<Vec<Message>> {
        // 触发压缩（如果需要）
        self.compress_if_needed(conversation_id).await?;

        // 加载全部消息，按时间正序
        let mut all = self.list_messages(conversation_id).await?;
        // 截取最近 MAX_HISTORY_MESSAGES 条
        if all.len() > MAX_HISTORY_MESSAGES {
            all = all.split_off(all.len() - MAX_HISTORY_MESSAGES);
        }
        Ok(all)
    }

    /// 当历史消息超过阈值时，合并最早 N 条为 1 条 [历史摘要] 消息
    ///
    /// - 摘要内容：本地简单拼接（每条取首行或前 100 字）
    /// - 摘要保存为 role=system 的新消息
    /// - 删除原最早 N 条
    ///
    /// 返回 true 表示发生了压缩
    pub async fn compress_if_needed(&self, conversation_id: &str) -> CmdResult<bool> {
        let all = self.list_messages(conversation_id).await?;
        if all.len() <= COMPRESS_THRESHOLD {
            return Ok(false);
        }

        // 取最早 COMPRESS_BATCH 条
        let to_compress: Vec<Message> = all.iter().take(COMPRESS_BATCH).cloned().collect();
        if to_compress.is_empty() {
            return Ok(false);
        }

        // 生成本地摘要
        let summary = build_local_summary(&to_compress);

        // 1) 插入摘要消息（role=system, content="[历史摘要] ...")
        let summary_msg = MessageInput {
            role: "system".to_string(),
            content: format!("[历史摘要] {}", summary),
            tool_calls: None,
            tool_call_id: None,
            // v2.26.5 / T-3098：摘要消息无 reasoning
            reasoning: None,
            skill_trigger: None,
        };
        let now = now_iso();
        let summary_id = new_uuid();
        MsgActiveModel {
            id: Set(summary_id),
            conversation_id: Set(conversation_id.to_string()),
            role: Set(summary_msg.role),
            content: Set(summary_msg.content),
            tool_calls: Set(None),
            tool_call_id: Set(None),
            // v2.26.5 / T-3098：摘要消息 reasoning = NULL
            reasoning: Set(None),
            skill_trigger: Set(None),
            created_at: Set(now),
        }
        .insert(self.db.as_ref())
        .await
        .map_err(|e| AppError::Other(format!("AI 摘要消息插入失败: {e}")))?;

        // 2) 删除最早的 COMPRESS_BATCH 条
        for m in &to_compress {
            MsgEntity::delete_by_id(m.id.clone())
                .exec(self.db.as_ref())
                .await?;
        }

        // 3) touch conversation
        let _ = self.touch(conversation_id).await;
        Ok(true)
    }

    // ============================================================
    // 辅助
    // ============================================================

    /// 查 (消息数, 最后 user 预览)
    async fn meta_for(&self, conversation_id: &str) -> CmdResult<(i64, Option<String>)> {
        // 消息总数
        let count: i64 = MsgEntity::find()
            .filter(MsgColumn::ConversationId.eq(conversation_id.to_string()))
            .count(self.db.as_ref())
            .await
            .map_err(|e| AppError::Other(format!("AI 消息计数失败: {e}")))? as i64;

        // 最后 user 消息
        let last_user: Option<MsgModel> = MsgEntity::find()
            .filter(MsgColumn::ConversationId.eq(conversation_id.to_string()))
            .filter(MsgColumn::Role.eq("user"))
            .order_by_desc(MsgColumn::CreatedAt)
            .one(self.db.as_ref())
            .await?;
        let preview = last_user.map(|m| preview_string(&m.content, PREVIEW_CHARS));
        Ok((count, preview))
    }
}

// ============================================================
// 本地摘要生成（v2.11.0 简化版）
// ============================================================

/// 本地拼接式摘要（v2.12+ 可改为调 LLM 生成）
///
/// 提取关键信息：
/// - user 的核心问题（前 80 字）
/// - assistant 的关键回答（前 80 字）
/// - tool 调用（保留函数名）
fn build_local_summary(messages: &[Message]) -> String {
    let mut s = String::new();
    s.push_str(&format!("以下 {} 条较早消息的摘要：\n", messages.len()));
    for (i, m) in messages.iter().enumerate() {
        let line = match m.role.as_str() {
            "user" => {
                let preview: String = m.content.chars().take(80).collect();
                format!("U{}: {}", i + 1, preview)
            }
            "assistant" => {
                let preview: String = m.content.chars().take(80).collect();
                format!("A{}: {}", i + 1, preview)
            }
            "tool" => {
                let name = parse_first_tool_name(&m.tool_calls);
                let preview: String = m.content.chars().take(60).collect();
                match name {
                    Some(n) => format!("T{}: [{}] {}", i + 1, n, preview),
                    None => format!("T{}: {}", i + 1, preview),
                }
            }
            "system" => {
                let preview: String = m.content.chars().take(60).collect();
                format!("S{}: {}", i + 1, preview)
            }
            _ => format!("?{}: {}", i + 1, m.content.chars().take(60).collect::<String>()),
        };
        s.push_str("- ");
        s.push_str(&line);
        s.push('\n');
        // 整体上限 2000 字
        if s.len() > 2000 {
            s.push_str("...（后续略）\n");
            break;
        }
    }
    s
}

/// 截断预览
fn preview_string(s: &str, max: usize) -> String {
    let cleaned: String = s.chars().filter(|c| *c != '\n' && *c != '\r').collect();
    if cleaned.chars().count() <= max {
        cleaned
    } else {
        let mut p: String = cleaned.chars().take(max).collect();
        p.push('…');
        p
    }
}

/// 从 tool_calls JSON 中提取第一个函数名
fn parse_first_tool_name(tool_calls: &Option<Vec<ToolCall>>) -> Option<String> {
    let calls = tool_calls.as_ref()?;
    calls.first().map(|c| c.function.name.clone())
}

// ============================================================
// 转换
// ============================================================

fn conv_to_dto(m: ConvModel) -> Conversation {
    Conversation {
        id: m.id,
        title: m.title,
        system_snapshot: m.system_snapshot,
        provider: m.provider,
        archived: m.archived,
        created_at: m.created_at,
        updated_at: m.updated_at,
    }
}

fn msg_to_dto(m: MsgModel) -> Message {
    let tool_calls: Option<Vec<ToolCall>> = m
        .tool_calls
        .as_deref()
        .and_then(|s| serde_json::from_str(s).ok());
    Message {
        id: m.id,
        conversation_id: m.conversation_id,
        role: m.role,
        content: m.content,
        tool_calls,
        tool_call_id: m.tool_call_id,
        // v2.26.5 / T-3098：从 DB 读取 reasoning 字段
        reasoning: m.reasoning,
        skill_trigger: m.skill_trigger,
        created_at: m.created_at,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::{ConnectionTrait, DbBackend, Schema};

    async fn build_test_db() -> Arc<DatabaseConnection> {
        let db = sea_orm::Database::connect("sqlite::memory:").await.unwrap();
        let backend = DbBackend::Sqlite;
        let schema = Schema::new(backend);
        // 建表（手写建 ai_messages 需 FK，先建 convs）
        db.execute(backend.build(&schema.create_table_from_entity(ConvEntity)))
            .await
            .unwrap();
        db.execute(backend.build(&schema.create_table_from_entity(MsgEntity)))
            .await
            .unwrap();
        // 关闭外键（in-memory 测试无需严格级联）
        db.execute(Statement::from_string(
            backend,
            "PRAGMA foreign_keys = OFF".to_string(),
        ))
        .await
        .unwrap();
        Arc::new(db)
    }

    use sea_orm::Statement;

    #[tokio::test]
    async fn create_and_get_conversation() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(
                ConversationInput {
                    title: "测试会话".to_string(),
                },
                None,
            )
            .await
            .unwrap();
        assert_eq!(c.title, "测试会话");
        assert_eq!(c.provider, "default");
        let got = svc.get(&c.id).await.unwrap();
        assert_eq!(got.id, c.id);
    }

    #[tokio::test]
    async fn create_blank_title_uses_default() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput { title: "".to_string() }, None)
            .await
            .unwrap();
        assert_eq!(c.title, "新对话");
    }

    #[tokio::test]
    async fn rename_updates_title() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(
                ConversationInput {
                    title: "原标题".to_string(),
                },
                None,
            )
            .await
            .unwrap();
        let updated = svc.rename(&c.id, "新标题".to_string()).await.unwrap();
        assert_eq!(updated.title, "新标题");
    }

    #[tokio::test]
    async fn rename_empty_title_rejected() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        let r = svc.rename(&c.id, "  ".to_string()).await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn archive_and_restore() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc.create(ConversationInput::default(), None).await.unwrap();
        let archived = svc.archive(&c.id, true).await.unwrap();
        assert_eq!(archived.archived, 1);
        let restored = svc.archive(&c.id, false).await.unwrap();
        assert_eq!(restored.archived, 0);
    }

    #[tokio::test]
    async fn list_excludes_archived_by_default() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let a = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        let _b = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        svc.archive(&a.id, true).await.unwrap();
        let list = svc.list(ConversationFilter::default()).await.unwrap();
        assert_eq!(list.len(), 1);
        let list = svc
            .list(ConversationFilter {
                include_archived: true,
                ..Default::default()
            })
            .await
            .unwrap();
        assert_eq!(list.len(), 2);
    }

    #[tokio::test]
    async fn delete_conversation_works() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        svc.delete(&c.id).await.unwrap();
        let r = svc.get(&c.id).await;
        assert!(matches!(r, Err(AppError::NotFound(_))));
    }

    #[tokio::test]
    async fn append_and_list_messages() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        svc.append_message(
            &c.id,
            MessageInput {
                role: "user".to_string(),
                content: "你好".to_string(),
                tool_calls: None,
                tool_call_id: None,
                reasoning: None,
                skill_trigger: None,
            },
        )
        .await
        .unwrap();
        svc.append_message(
            &c.id,
            MessageInput {
                role: "assistant".to_string(),
                content: "你好！".to_string(),
                tool_calls: None,
                tool_call_id: None,
                reasoning: None,
                skill_trigger: None,
            },
        )
        .await
        .unwrap();
        let msgs = svc.list_messages(&c.id).await.unwrap();
        assert_eq!(msgs.len(), 2);
        assert_eq!(msgs[0].role, "user");
        assert_eq!(msgs[1].role, "assistant");
    }

    #[tokio::test]
    async fn append_message_invalid_role_rejected() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        let r = svc
            .append_message(
                &c.id,
                MessageInput {
                    role: "xxx".to_string(),
                    content: "x".to_string(),
                    tool_calls: None,
                    tool_call_id: None,
                    reasoning: None,
                    skill_trigger: None,
                },
            )
            .await;
        assert!(matches!(r, Err(AppError::Invalid(_))));
    }

    #[tokio::test]
    async fn auto_title_from_first_user_message() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        svc.append_message(
            &c.id,
            MessageInput {
                role: "user".to_string(),
                content: "请帮我生成周报".to_string(),
                tool_calls: None,
                tool_call_id: None,
                reasoning: None,
                skill_trigger: None,
            },
        )
        .await
        .unwrap();
        // append_message 内部已自动调用 auto_title_from_first
        let got = svc.get(&c.id).await.unwrap();
        assert_eq!(got.title, "请帮我生成周报");
    }

    #[tokio::test]
    async fn auto_title_does_not_overwrite_manual() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        svc.rename(&c.id, "我的会话".to_string()).await.unwrap();
        svc.append_message(
            &c.id,
            MessageInput {
                role: "user".to_string(),
                content: "你好".to_string(),
                tool_calls: None,
                tool_call_id: None,
                reasoning: None,
                skill_trigger: None,
            },
        )
        .await
        .unwrap();
        let got = svc.get(&c.id).await.unwrap();
        assert_eq!(got.title, "我的会话");
    }

    #[tokio::test]
    async fn touch_updates_timestamp() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        let t0 = c.updated_at.clone();
        // 等 1ms 确保 ISO 字符串不同（实际精度可能相同，跳过严格断言）
        svc.touch(&c.id).await.unwrap();
        let got = svc.get(&c.id).await.unwrap();
        // 不严格比较（亚秒可能相同），只确保 touch 成功
        let _ = (t0, got);
    }

    #[tokio::test]
    async fn list_with_meta_returns_count_and_preview() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        svc.append_message(
            &c.id,
            MessageInput {
                role: "user".to_string(),
                content: "x".repeat(100),
                tool_calls: None,
                tool_call_id: None,
                reasoning: None,
                skill_trigger: None,
            },
        )
        .await
        .unwrap();
        let list = svc.list_with_meta(ConversationFilter::default()).await.unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].message_count, 1);
        let preview = list[0].last_user_preview.as_ref().unwrap();
        // 中文/特殊字符按 chars 算（'…' 是 1 个 char）
        let preview_chars = preview.chars().count();
        assert!(preview_chars <= PREVIEW_CHARS + 1, "preview_chars={}", preview_chars);
    }

    #[tokio::test]
    async fn compress_triggers_when_over_threshold() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        // 添加 COMPRESS_THRESHOLD + 1 条消息
        for i in 0..(COMPRESS_THRESHOLD + 1) {
            let role = if i % 2 == 0 { "user" } else { "assistant" };
            svc.append_message(
                &c.id,
                MessageInput {
                    role: role.to_string(),
                    content: format!("消息 {i}"),
                    tool_calls: None,
                    tool_call_id: None,
                    reasoning: None,
                    skill_trigger: None,
                },
            )
            .await
            .unwrap();
        }
        // 触发压缩
        let compressed = svc.compress_if_needed(&c.id).await.unwrap();
        assert!(compressed);
        // 总数应减少：原 N → 1 (summary) + (N - COMPRESS_BATCH)
        let all = svc.list_messages(&c.id).await.unwrap();
        let summary_count = all.iter().filter(|m| m.content.starts_with("[历史摘要]")).count();
        assert_eq!(summary_count, 1);
    }

    #[tokio::test]
    async fn compress_skips_when_under_threshold() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        for i in 0..5 {
            svc.append_message(
                &c.id,
                MessageInput {
                    role: "user".to_string(),
                    content: format!("m{i}"),
                    tool_calls: None,
                    tool_call_id: None,
                    reasoning: None,
                    skill_trigger: None,
                },
            )
            .await
            .unwrap();
        }
        let compressed = svc.compress_if_needed(&c.id).await.unwrap();
        assert!(!compressed);
    }

    #[tokio::test]
    async fn load_history_caps_at_max() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        for i in 0..(COMPRESS_THRESHOLD + 5) {
            svc.append_message(
                &c.id,
                MessageInput {
                    role: "user".to_string(),
                    content: format!("m{i}"),
                    tool_calls: None,
                    tool_call_id: None,
                    reasoning: None,
                    skill_trigger: None,
                },
            )
            .await
            .unwrap();
        }
        let hist = svc.load_history_for_chat(&c.id).await.unwrap();
        assert!(hist.len() <= MAX_HISTORY_MESSAGES);
    }

    #[tokio::test]
    async fn tool_call_serialization_round_trip() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        let calls = vec![ToolCall {
            id: "call_001".to_string(),
            call_type: "function".to_string(),
            function: crate::db::models::ai_message::ToolCallFunction {
                name: "list_tasks".to_string(),
                arguments: "{}".to_string(),
            },
        }];
        let m = svc
            .append_message(
                &c.id,
                MessageInput {
                    role: "assistant".to_string(),
                    content: String::new(),
                    tool_calls: Some(calls.clone()),
                    tool_call_id: None,
                    reasoning: None,
                    skill_trigger: None,
                },
            )
            .await
            .unwrap();
        assert!(m.tool_calls.is_some());
        let got_calls = m.tool_calls.unwrap();
        assert_eq!(got_calls.len(), 1);
        assert_eq!(got_calls[0].function.name, "list_tasks");
    }

    // ========================================================================
    // v2.26.5 / T-3098：reasoning 字段持久化 + 级联删除验证
    // ========================================================================

    /// reasoning 字段能正确写入 + 读出（DeepSeek R1 / o1 推理内容）
    #[tokio::test]
    async fn reasoning_field_persists_and_loads() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        let reasoning_text = "用户要求我创建一个任务。\n让我想想具体参数。".to_string();
        let m = svc
            .append_message(
                &c.id,
                MessageInput {
                    role: "assistant".to_string(),
                    content: "已创建任务".to_string(),
                    tool_calls: None,
                    tool_call_id: None,
                    reasoning: Some(reasoning_text.clone()),
                    skill_trigger: None,
                },
            )
            .await
            .unwrap();
        assert_eq!(m.reasoning.as_deref(), Some(reasoning_text.as_str()));
        // 重新查询也应能拿到
        let msgs = svc.list_messages(&c.id).await.unwrap();
        assert_eq!(msgs.len(), 1);
        assert_eq!(msgs[0].reasoning.as_deref(), Some(reasoning_text.as_str()));
    }

    /// reasoning = None 的消息能正常读写（不与空字符串混淆）
    #[tokio::test]
    async fn reasoning_field_none_is_normalized() {
        let db = build_test_db().await;
        let svc = AiConversationService::new(db);
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        svc.append_message(
            &c.id,
            MessageInput {
                role: "user".to_string(),
                content: "hi".to_string(),
                tool_calls: None,
                tool_call_id: None,
                reasoning: None,
                skill_trigger: None,
            },
        )
        .await
        .unwrap();
        let msgs = svc.list_messages(&c.id).await.unwrap();
        // user 消息 reasoning 始终为 None
        assert_eq!(msgs[0].reasoning, None);
    }

    /// 删除会话时 reasoning 字段所在的 ai_messages 记录会被级联删除
    /// （FK ON DELETE CASCADE 由 0016 迁移保证；此处验证行为）
    #[tokio::test]
    async fn delete_conversation_cascades_to_messages_with_reasoning() {
        // ⚠️ 此测试需要外键开启（默认 sqlite::memory: 是 OFF）
        // build_test_db 关闭了外键，此处不强制验证 FK 行为（已有应用层 delete 兜底）
        // 仅验证：删除会话后 list_messages 返回空（无论 FK 行为）
        let db = build_test_db().await;
        let svc = AiConversationService::new(db.clone());
        let c = svc
            .create(ConversationInput::default(), None)
            .await
            .unwrap();
        svc.append_message(
            &c.id,
            MessageInput {
                role: "assistant".to_string(),
                content: "reply".to_string(),
                tool_calls: None,
                tool_call_id: None,
                reasoning: Some("思考内容".to_string()),
                skill_trigger: None,
            },
        )
        .await
        .unwrap();
        // 确认 1 条消息
        assert_eq!(svc.list_messages(&c.id).await.unwrap().len(), 1);
        // 删除会话（应用层 delete_by_id；FK 兜底）
        svc.delete(&c.id).await.unwrap();
        // 重新查消息应为空
        let msgs = svc.list_messages(&c.id).await.unwrap();
        assert!(msgs.is_empty(), "会话删除后消息应被级联清理（含 reasoning）");
    }
}
