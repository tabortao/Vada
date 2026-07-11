//! `report_versions` 表 SeaORM Entity（v2.5.0 / T-1028）
//!
//! 报告版本历史快照：每次 render / update / restore 时留一份
//! - `reason`: `initial` / `edit` / `ai_polish` / `restore`
//! - `created_by`: `user` / `ai` / `system`
//! - `content_md`: 完整快照（仍存 DB，不存磁盘）

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "report_versions")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub report_id: String,
    pub content_md: String,
    pub reason: String,
    pub created_at: String,
    pub created_by: Option<String>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::report::Entity",
        from = "Column::ReportId",
        to = "super::report::Column::Id"
    )]
    Report,
}

impl Related<super::report::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Report.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}
