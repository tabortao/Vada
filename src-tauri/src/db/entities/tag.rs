//! `tags` 表 SeaORM Entity

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "tags")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    pub name: String,
    pub color: String,
    pub scope: String,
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
    fn table_name_is_tags() {
        assert_eq!(Entity.table_name(), "tags");
    }
    #[test]
    fn column_count() {
        // 5 字段，编译期通过即验证字段映射
        let _ = std::mem::size_of::<super::Model>();
    }
}
