//! 报告占位符替换引擎
//!
//! 提供两个能力：
//! 1) `available_placeholders()` - 返回前端可用的占位符列表
//! 2) `render(template, values)` - 把模板中的 {{key}} 替换为实际值

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Placeholder {
    pub key: String,
    pub label: String,
    pub category: String,
}

/// 所有可用占位符
///
/// **v2.5.5 (T-1038) 完整化**：
/// - 新增 `{{用时占比}}` / `{{收件箱用时}}` / `{{收件箱时间占比}}` / `{{项目集}}` / `{{专注次数}}`
/// - 修正 label 不匹配：原 `{{最高能量日}}` 改为 `{{能量最高日}}`（与前端 `aggregateToValues` 对齐）
///   原 `{{最低能量日}}` 改为 `{{能量最低日}}`（同上）
/// - 移除 `{{客户名称}}`（前端未使用，避免误导）
/// - 保留 `{{项目起止日期}}`（预留字段，前端未使用但语义明确）
pub fn available_placeholders() -> Vec<Placeholder> {
    vec![
        // 基础
        ("报告类型", "基础").into(),
        ("报告周期", "基础").into(),
        ("生成日期", "基础").into(),
        ("作者", "基础").into(),
        // 项目
        ("项目名称", "项目").into(),
        ("项目阶段", "项目").into(),
        ("项目完成率", "项目").into(),
        ("项目起止日期", "项目").into(),
        ("项目集", "项目").into(),
        ("合同金额", "项目").into(),
        ("已收款", "项目").into(),
        ("待收款", "项目").into(),
        ("收款率", "项目").into(),
        // 任务
        ("本周完成任务列表", "任务").into(),
        ("进行中任务列表", "任务").into(),
        ("新建任务列表", "任务").into(),
        ("逾期任务列表", "任务").into(),
        ("下周计划列表", "任务").into(),
        ("本周亮点", "任务").into(),  // 兼容别名 = 本周完成任务列表
        ("遇到的问题", "任务").into(), // 兼容别名 = 逾期任务列表
        ("下周重点", "任务").into(),   // 兼容别名 = 下周计划列表
        ("需协调事项", "任务").into(),
        // 统计
        ("总任务数", "统计").into(),
        ("完成任务数", "统计").into(),
        ("完成率", "统计").into(),
        ("专注总时长", "统计").into(),
        ("专注次数", "统计").into(),
        ("平均专注时长", "统计").into(),
        ("能量均值", "统计").into(),
        ("能量最高日", "统计").into(), // v2.5.5：原「最高能量日」统一为「能量最高日」
        ("能量最低日", "统计").into(), // v2.5.5：原「最低能量日」统一为「能量最低日」
        // v2.5.5 (T-1038) 收件箱时间统计
        ("收件箱用时", "收件箱").into(),
        ("收件箱时间占比", "收件箱").into(),
        ("用时占比", "收件箱").into(), // Markdown 列表：收件箱 + 各项目，按占比降序
    ]
}

/// 替换模板中的 `{{key}}` 占位符
pub fn render(template: &str, values: &serde_json::Map<String, serde_json::Value>) -> String {
    let mut out = template.to_string();
    for (k, v) in values {
        let key = format!("{{{{{}}}}}", k);
        let val = match v {
            serde_json::Value::String(s) => s.clone(),
            other => other.to_string(),
        };
        out = out.replace(&key, &val);
    }
    out
}

impl From<(&str, &str)> for Placeholder {
    fn from((key, category): (&str, &str)) -> Self {
        Self {
            key: key.to_string(),
            label: format!("{{{{{}}}}}", key),
            category: category.to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    //! 报告占位符引擎单元测试
    use super::*;
    use serde_json::{json, Map, Value};

    #[test]
    fn available_placeholders_has_categories() {
        let list = available_placeholders();
        assert!(!list.is_empty());
        // 至少包含基础、项目、任务、统计、收件箱五类
        // （v2.5.5 / T-1038 取消原「AI」分类，兼容别名归入「任务」类）
        let categories: std::collections::HashSet<_> =
            list.iter().map(|p| p.category.as_str()).collect();
        for required in ["基础", "项目", "任务", "统计", "收件箱"] {
            assert!(categories.contains(required), "缺少分类: {required}");
        }
    }

    #[test]
    fn available_placeholders_v255_includes_inbox() {
        // v2.5.5 (T-1038)：新增 3 个收件箱占位符
        let list = available_placeholders();
        for key in ["收件箱用时", "收件箱时间占比", "用时占比"] {
            assert!(
                list.iter().any(|p| p.key == key),
                "缺少占位符: {key}"
            );
        }
    }

    #[test]
    fn available_placeholders_v255_unified_energy_labels() {
        // v2.5.5 (T-1038)：能量日 label 与前端 `aggregateToValues` 对齐
        let list = available_placeholders();
        assert!(list.iter().any(|p| p.key == "能量最高日"));
        assert!(list.iter().any(|p| p.key == "能量最低日"));
        // 旧 label 移除
        assert!(!list.iter().any(|p| p.key == "最高能量日"));
        assert!(!list.iter().any(|p| p.key == "最低能量日"));
    }

    #[test]
    fn placeholder_label_format() {
        let p = Placeholder::from(("项目名称", "项目"));
        assert_eq!(p.key, "项目名称");
        assert_eq!(p.label, "{{项目名称}}");
        assert_eq!(p.category, "项目");
    }

    #[test]
    fn render_replaces_known_keys() {
        let mut values = Map::new();
        values.insert("项目名称".into(), Value::String("Vada 测试".into()));
        values.insert("完成率".into(), json!(85));
        let template = "项目：{{项目名称}}，完成率 {{完成率}}%";
        let result = render(template, &values);
        assert_eq!(result, "项目：Vada 测试，完成率 85%");
    }

    #[test]
    fn render_keeps_unknown_keys_intact() {
        let values = Map::new();
        let template = "{{已知}} 和 {{未知}}";
        let result = render(template, &values);
        // 已知占位符未提供值时保留原样
        assert_eq!(result, template);
    }

    #[test]
    fn render_handles_empty_template() {
        let values = Map::new();
        assert_eq!(render("", &values), "");
    }

    #[test]
    fn render_handles_null_value() {
        let mut values = Map::new();
        values.insert("日期".into(), Value::Null);
        let result = render("{{日期}}", &values);
        // null 序列化为 "null"
        assert_eq!(result, "null");
    }
}
