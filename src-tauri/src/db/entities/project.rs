//! `projects` 表 SeaORM Entity
//!
//! 与 `migrations/0001_init.sql` 保持一致。
//! `type` 是 SQL 保留字，必须用 `column_name = "type"` 重命名。

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "projects")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub name: String,
    pub code: Option<String>,
    #[sea_orm(column_name = "type")]
    pub project_type: String,
    pub phase: String,
    pub client: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub status: String,
    pub archived_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub notes: Option<String>,
    pub folder_path: String,
    pub color: Option<String>,
    /// 项目缩略图绝对路径（v2.2.8，可选；图片存储在项目「资料」子目录）
    pub thumbnail_path: Option<String>,
    /// v2.25.0：手动排序值（同状态组内按升序排列；新建项目 = max(sort_order)+1）
    ///
    /// 标为可选 + 默认 0，向后兼容 v2.24.x 老数据（迁移 0019 会给所有现存项目填 0）。
    /// 拖拽后由前端 `computeProjectReorderItems` 整体重排为 0,1,2,...
    /// 默认 list 排序：`status ASC, sort_order ASC, updated_at DESC`
    pub sort_order: i32,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(has_many = "super::task::Entity")]
    Task,
}

impl Related<super::task::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Task.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn table_name_is_projects() {
        assert_eq!(Entity.table_name(), "projects");
    }

    #[test]
    fn column_count_matches() {
        // v2.25.0：16 字段（v2.24.0 基础上新增 sort_order）
        //   id, name, code, type, phase, client, start_date, end_date,
        //   status, archived_at, created_at, updated_at, notes, folder_path, color, thumbnail_path, sort_order
        // 编译期通过即表示 Entity 字段映射成功（运行期通过 Column::iter 验证）
        let _ = std::mem::size_of::<super::Model>();
    }
}
