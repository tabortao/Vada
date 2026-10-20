//! `tags` 表 SeaORM Entity
//!
//! v2.6.23 T-1075：新增 4 字段支持二级标签 / emoji / 置顶 / 排序：
//! - `icon`：emoji 字符串，可空
//! - `parent_id`：自引用 FK；一级 = NULL，二级 = 父标签 id
//! - `sort_order`：同父标签下的拖拽顺序
//! - `pinned`：置顶标记
//!
//! Relation::SelfRef 用于支持后续 join query（如查询某标签的所有子标签）。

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
    // ===== v2.6.23 T-1075 新增 =====
    /// emoji 图标（如 "🏷️"），可空
    pub icon: Option<String>,
    /// 上级标签 id：二级标签指向一级标签；一级 = NULL
    pub parent_id: Option<String>,
    /// 同父标签下的拖拽顺序（默认 0）
    pub sort_order: i32,
    /// 置顶标记：1 = 置顶
    pub pinned: i32,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    /// 自引用：belongs_to 自身（用于 join parent / children）
    #[sea_orm(
        belongs_to = "Entity",
        from = "Column::ParentId",
        to = "Column::Id"
    )]
    SelfRef,
}

// 显式实现 Related<Entity>：允许 `tag.find_related(Tag)` 反查 children
impl Related<Entity> for Relation {
    fn to() -> RelationDef {
        Relation::SelfRef.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn table_name_is_tags() {
        assert_eq!(Entity.table_name(), "tags");
    }
}
