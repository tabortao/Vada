//! `reviews` 表 SeaORM Entity（M3 复盘使用）

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "reviews")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub review_type: String,
    pub period_key: String,
    pub completed_tasks: Option<i32>,
    pub total_minutes: Option<i32>,
    pub energy_avg: Option<f64>,
    pub mood: Option<String>,
    pub notes: Option<String>,
    pub ai_summary: Option<String>,
    pub created_at: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
