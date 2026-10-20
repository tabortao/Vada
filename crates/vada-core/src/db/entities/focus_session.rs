//! `focus_sessions` 表 SeaORM Entity（M2-B 使用）
//!
//! v1.5.0 新增 `paused_at` / `paused_total_seconds` 字段，支持悬浮球单击暂停 / 双击结束。

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "focus_sessions")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub task_id: String,
    /// 项目 ID（v2.0.0：可空，支持收件箱任务专注）
    pub project_id: Option<String>,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub duration_min: i32,
    pub mode: Option<String>,
    pub interrupted: i32,
    pub interrupt_reason: Option<String>,
    pub note: Option<String>,
    /// 当前段暂停时间戳（NULL = 未暂停）
    pub paused_at: Option<String>,
    /// 累计已经历的暂停时长（秒），用于从 started_at 准确扣减
    pub paused_total_seconds: i32,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::task::Entity",
        from = "Column::TaskId",
        to = "super::task::Column::Id"
    )]
    Task,
}

impl Related<super::task::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Task.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}
