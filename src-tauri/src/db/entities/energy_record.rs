//! `energy_records` 表 SeaORM Entity（M2-C 能量记录）

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "energy_records")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub energy: i32,
    pub mood: Option<String>,
    pub note: Option<String>,
    pub recorded_at: String,
    pub created_at: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}

#[cfg(test)]
mod tests {
    use super::*;
    use sea_orm::EntityTrait;

    #[test]
    fn table_name_is_energy_records() {
        assert_eq!(Entity.table_name(), "energy_records");
    }

    #[test]
    fn energy_column_exists() {
        // 编译期通过即表示 Entity 字段映射成功
        let _ = std::mem::size_of::<super::Model>();
        // 运行期验证 Column::Energy 存在
        let _col = Column::Energy;
    }
}
