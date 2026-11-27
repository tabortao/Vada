//! SeaORM Entity 集合
//!
//! 每张表对应一个 entity 模块，与 `migrations/0001_init.sql` 字段保持一致。
//! 业务服务（`services/*.rs`）的 ORM 迁移是后续 T-009 任务；
//! 本模块当前只做 entity 定义与字段映射的单元测试。

pub mod attachment;
pub mod energy_record;
pub mod focus_session;
pub mod payment_node;
pub mod project;
pub mod project_note;
pub mod project_review;
pub mod report;
pub mod report_version;
pub mod review;
pub mod settings;
pub mod tag;
pub mod task;
pub mod task_reminder;
pub mod task_status;
pub mod task_tag;
pub mod sub_task;
// v2.11.0 T-3003：AI 记忆系统
pub mod ai_memory;
// v2.11.0 T-3005：AI 多对话历史
pub mod ai_conversation;
pub mod ai_message;
// v2.29.0：项目文档（层级页面 + 版本快照 + 任务关联）
pub mod project_doc;
pub mod project_doc_task_link;
pub mod project_doc_version;
// v2.30.0：任务评论
pub mod task_comment;
// v2.30.7：任务进展记录（工作区「活动时间线」）
pub mod task_progress_log;
// v2.32.0 / T-3126：喝水记录（喝水提醒「云朵猫补水站」）
pub mod water_log;