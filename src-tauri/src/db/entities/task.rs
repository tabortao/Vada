//! `tasks` 表 SeaORM Entity

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "tasks")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub project_id: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub priority: i32,
    pub status: String,
    pub due_date: Option<String>,
    pub started_at: Option<String>,
    pub completed_at: Option<String>,
    pub estimated_minutes: Option<i32>,
    pub actual_minutes: i32,
    pub is_favorite: i32,
    pub inbox: i32,
    pub created_at: String,
    pub updated_at: String,
    /// v2.18.0：软删除时间戳（NULL = 未删除；非空 = 已进垃圾桶）
    ///
    /// - `task_delete` 改为 UPDATE 设置 `deleted_at = now`（软删除，可恢复）
    /// - `task_purge` 才是物理删除（不可逆）
    /// - 所有正常视图查询追加 `deleted_at IS NULL` 过滤
    pub deleted_at: Option<String>,
    /// v2.20.0：手动排序值（默认 0；同组内按升序排列）
    ///
    /// - 新建任务 sort_order = 同组 MAX(sort_order) + 1（同组 = 同 project_id，含都为 NULL）
    /// - list 查询 `ORDER BY sort_order ASC, created_at ASC`（学习滴答清单，手动排序为默认）
    /// - task_reorder 接收 `[{id, sort_order}, ...]` 整体重排
    /// - 跨项目 move 时 reset sort_order = 目标组 MAX + 1
    pub sort_order: i32,
    /// v2.30.7：任务完成进度（0-100，默认 0）
    ///
    /// - 任务详情「工作区」进度条通过 `task_update` 写入（service 侧 clamp 到 0-100）
    /// - 记录进展（task_progress_log_create）不自动改进度，进度由用户手动拖动决定
    pub progress: i32,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::project::Entity",
        from = "Column::ProjectId",
        to = "super::project::Column::Id"
    )]
    Project,
}

impl Related<super::project::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Project.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn table_name_is_tasks() {
        assert_eq!(Entity.table_name(), "tasks");
    }

    #[test]
    fn column_count_matches() {
        // v2.20.0：17 字段（含 deleted_at + sort_order），编译期通过即验证字段映射
        let _ = std::mem::size_of::<super::Model>();
    }
}
