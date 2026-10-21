//! `project_doc_versions` 表 SeaORM Entity（v2.29.0 文档版本快照）

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "project_doc_versions")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub doc_id: String,
    /// 快照对应的文档版本号
    pub version: i64,
    pub title: String,
    pub content: String,
    pub created_at: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "super::project_doc::Entity",
        from = "Column::DocId",
        to = "super::project_doc::Column::Id"
    )]
    Doc,
}

impl Related<super::project_doc::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Doc.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}
