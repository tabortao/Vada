//! `water_logs` 表 SeaORM Entity（v2.32.0 / T-3126 喝水记录）

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "water_logs")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    /// 单次饮水量（ml）
    pub amount_ml: i32,
    /// 饮水时间（UTC ISO-8601）
    pub logged_at: String,
    pub created_at: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
