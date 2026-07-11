//! `reports` 表 SeaORM Entity
//!
//! v2.5.0 变更（T-1028）：
//! - 移除 `content_md: Option<String>`（内容迁出到磁盘 .md 文件）
//! - 新增 `file_size: Option<i32>` / `title: Option<String>` / `updated_at: Option<String>`
//! - `file_path: Option<String>` 改为 `file_path: String`（v2.5.0 强制非空）

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "reports")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub project_id: Option<String>,
    pub report_type: String,
    pub period_start: String,
    pub period_end: String,
    /// v2.5.0：磁盘 .md 文件绝对路径（强制非空；老数据迁移时若原 file_path 为 NULL 则用空串占位）
    pub file_path: String,
    /// v2.5.0：文件字节数缓存（避免列表渲染时 stat）
    pub file_size: Option<i32>,
    /// v2.5.0：可读标题（默认 = report_period + project name）
    pub title: Option<String>,
    pub ai_polished: i32,
    pub generated_at: String,
    /// v2.5.0：最近一次内容修改时间
    pub updated_at: Option<String>,
    pub status: Option<String>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::project::Entity",
        from = "Column::ProjectId",
        to = "super::project::Column::Id"
    )]
    Project,
    #[sea_orm(has_many = "super::report_version::Entity")]
    ReportVersion,
}

impl Related<super::project::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Project.def()
    }
}

impl Related<super::report_version::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::ReportVersion.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}
