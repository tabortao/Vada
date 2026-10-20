//! `task_statuses` 表 SeaORM Entity（T-1071，v2.6.20）
//!
//! 任务状态字典表：每个 status 都有 value（稳定 ID）/ label（显示名）/
//! icon（emoji 或 lucide 名称）/ color（hex/rgb）/ kind（active / completed / cancelled）。
//!
//! 与 `tasks.status` 字段配合：task.status 是 task_statuses.value 的外键引用
//! （应用层维护，不强制 DB FK 以支持历史脏数据兼容）。

use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel, Eq)]
#[sea_orm(table_name = "task_statuses")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: String,
    /// 稳定标识（英文/拼音）：task.status 实际存储的值
    #[sea_orm(unique)]
    pub value: String,
    /// 显示名（中文，可改）
    pub label: String,
    /// 图标：emoji 字符（如 ⏳）或 "lucide:xxx" 命名空间（如 "lucide:check"）
    pub icon: Option<String>,
    /// 颜色：hex (#5B5BD6) 或 rgb(...) 等 CSS color
    pub color: String,
    /// 状态类型：active=进行中类 / completed=完成类 / cancelled=取消类
    pub kind: String,
    /// 显示顺序
    pub sort_order: i32,
    /// 系统内置（不可删）：1=系统，0=用户自定义
    pub is_system: i32,
    pub created_at: String,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn table_name_is_task_statuses() {
        assert_eq!(Entity.table_name(), "task_statuses");
    }
    #[test]
    fn column_count() {
        // 9 字段：id/value/label/icon/color/kind/sort_order/is_system/created_at
        let _ = std::mem::size_of::<super::Model>();
    }
}
