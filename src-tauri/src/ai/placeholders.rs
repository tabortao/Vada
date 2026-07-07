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
pub fn available_placeholders() -> Vec<Placeholder> {
    vec![
        ("报告类型", "基础").into(),
        ("报告周期", "基础").into(),
        ("生成日期", "基础").into(),
        ("作者", "基础").into(),
        ("项目名称", "项目").into(),
        ("项目阶段", "项目").into(),
        ("客户名称", "项目").into(),
        ("项目完成率", "项目").into(),
        ("项目起止日期", "项目").into(),
        ("合同金额", "项目").into(),
        ("已收款", "项目").into(),
        ("待收款", "项目").into(),
        ("收款率", "项目").into(),
        ("本周完成任务列表", "任务").into(),
        ("进行中任务列表", "任务").into(),
        ("新建任务列表", "任务").into(),
        ("逾期任务列表", "任务").into(),
        ("下周计划列表", "任务").into(),
        ("完成任务数", "统计").into(),
        ("总任务数", "统计").into(),
        ("完成率", "统计").into(),
        ("专注总时长", "统计").into(),
        ("平均专注时长", "统计").into(),
        ("能量均值", "统计").into(),
        ("最高能量日", "统计").into(),
        ("最低能量日", "统计").into(),
        ("本周亮点", "AI").into(),
        ("遇到的问题", "AI").into(),
        ("下周重点", "AI").into(),
        ("需协调事项", "AI").into(),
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
        // 至少包含基础、项目、任务、统计、AI 五类
        let categories: std::collections::HashSet<_> =
            list.iter().map(|p| p.category.as_str()).collect();
        for required in ["基础", "项目", "任务", "统计", "AI"] {
            assert!(categories.contains(required), "缺少分类: {required}");
        }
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
