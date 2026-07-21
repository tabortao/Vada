//! v2.10.0：CLI 输出层（双模式：表格 + JSON）
//!
//! ## 模式
//! - **默认（人类可读）**：comfy-table 渲染 + UTF-8 边框
//! - **`--json`**：原始 JSON 输出（方便脚本消费）
//!
//! ## API
//! - [`Output::new`]      创建
//! - [`Output::print_table`]  表格输出（headers + rows）
//! - [`Output::print_json`]   JSON 输出（任意 Serialize）
//! - [`Output::success`]      成功提示（绿色前缀 ✅）
//! - [`Output::info`]         一般信息（蓝色前缀 ℹ️）
//! - [`Output::warn`]         警告（黄色前缀 ⚠）
//! - [`Output::error`]        错误（红色前缀 ❌）
//!
//! ## 设计
//! 不使用 `TableRow` trait —— 各命令的 DTO 字段差异大、表格列差异大，
//! 直接在子命令里把 DTO 转成 `Vec<String>` 传给本模块更直观。

use std::io::{self, Write};

use comfy_table::{Row, Table};
use serde::Serialize;

/// CLI 输出层
#[derive(Debug, Clone)]
pub struct Output {
    json_mode: bool,
}

impl Output {
    /// 创建输出器
    pub fn new(json_mode: bool) -> Self {
        Self { json_mode }
    }

    /// 是否 JSON 模式
    pub fn is_json(&self) -> bool {
        self.json_mode
    }

    /// 打印表格（headers + rows）
    ///
    /// JSON 模式：忽略 headers，把 rows 当二维数组序列化。
    /// 表格模式：comfy-table 渲染。
    pub fn print_table(&self, headers: &[&str], rows: &[Vec<String>]) {
        if self.json_mode {
            // 表格模式的数据本来就是字符串，二维数组形式
            let json_rows: Vec<Vec<&str>> = rows
                .iter()
                .map(|r| r.iter().map(|s| s.as_str()).collect())
                .collect();
            self.print_json(&serde_json::json!({
                "headers": headers,
                "rows": json_rows,
            }));
        } else {
            if rows.is_empty() {
                println!("(空 — 无数据)");
                return;
            }
            let mut table = Table::new();
            table.set_header(headers.iter().map(|h| (*h).to_string()).collect::<Vec<_>>());
            for row in rows {
                let cells: Vec<String> = row.clone();
                table.add_row(Row::from(cells));
            }
            println!("{table}");
        }
    }

    /// 打印单个对象（JSON 模式序列化，表格模式按 key-value 渲染）
    pub fn print_object<T: Serialize>(&self, label: &str, obj: &T) {
        if self.json_mode {
            self.print_json(obj);
        } else {
            // 表格模式：把 JSON value 拆成 key-value 表格
            match serde_json::to_value(obj) {
                Ok(v) => {
                    println!("{label}:");
                    if let serde_json::Value::Object(map) = v {
                        let mut table = Table::new();
                        table.set_header(vec!["字段", "值"]);
                        for (k, v) in map {
                            table.add_row(Row::from(vec![k, value_to_string(&v)]));
                        }
                        println!("{table}");
                    }
                }
                Err(e) => {
                    eprintln!("[vada] 序列化失败: {e}");
                }
            }
        }
    }

    /// 打印原始 JSON
    pub fn print_json<T: Serialize>(&self, value: &T) {
        match serde_json::to_string_pretty(value) {
            Ok(s) => println!("{s}"),
            Err(e) => eprintln!("[vada] JSON 序列化失败: {e}"),
        }
    }

    /// 成功提示
    pub fn success(&self, msg: &str) {
        if self.json_mode {
            // JSON 模式下，成功也用 JSON 一行
            println!("{}", serde_json::json!({ "ok": true, "message": msg }));
        } else {
            println!("✅ {msg}");
        }
    }

    /// 一般信息
    pub fn info(&self, msg: &str) {
        if self.json_mode {
            println!("{}", serde_json::json!({ "ok": true, "info": msg }));
        } else {
            println!("ℹ️  {msg}");
        }
    }

    /// 警告（写到 stderr）
    pub fn warn(&self, msg: &str) {
        if self.json_mode {
            eprintln!(
                "{}",
                serde_json::json!({ "ok": false, "level": "warn", "message": msg })
            );
        } else {
            eprintln!("⚠  {msg}");
        }
    }

    /// 错误（写到 stderr，退出码非 0；调用方负责 process::exit）
    pub fn error(&self, msg: &str) {
        if self.json_mode {
            eprintln!(
                "{}",
                serde_json::json!({ "ok": false, "level": "error", "message": msg })
            );
        } else {
            eprintln!("❌ {msg}");
        }
    }

    /// 把 serde_json::Value 渲染成可读字符串（key-value 表格用）
    pub fn flush(&self) {
        let _ = io::stdout().flush();
        let _ = io::stderr().flush();
    }
}

/// serde_json::Value → 字符串
fn value_to_string(v: &serde_json::Value) -> String {
    match v {
        serde_json::Value::Null => "—".to_string(),
        serde_json::Value::String(s) => s.clone(),
        serde_json::Value::Bool(b) => b.to_string(),
        serde_json::Value::Number(n) => n.to_string(),
        serde_json::Value::Array(arr) => {
            let parts: Vec<String> = arr.iter().map(value_to_string).collect();
            format!("[{}]", parts.join(", "))
        }
        serde_json::Value::Object(obj) => {
            let parts: Vec<String> = obj
                .iter()
                .map(|(k, v)| format!("{k}: {}", value_to_string(v)))
                .collect();
            format!("{{{}}}", parts.join(", "))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn new_captures_json_mode() {
        assert!(!Output::new(false).is_json());
        assert!(Output::new(true).is_json());
    }

    #[test]
    fn print_json_serializes_pretty() {
        let out = Output::new(true);
        // 不 panic 即可
        out.print_json(&json!({"id": "abc", "name": "Test"}));
    }

    #[test]
    fn print_object_handles_object() {
        let out = Output::new(false);
        // 不 panic
        out.print_object("Test", &json!({"a": 1, "b": "hello"}));
    }

    #[test]
    fn print_table_empty_shows_placeholder() {
        let out = Output::new(false);
        // 空表 → 显示 "(空 — 无数据)"
        out.print_table(&["ID", "Name"], &[]);
    }

    #[test]
    fn value_to_string_handles_all_types() {
        assert_eq!(value_to_string(&json!(null)), "—");
        assert_eq!(value_to_string(&json!("x")), "x");
        assert_eq!(value_to_string(&json!(true)), "true");
        assert_eq!(value_to_string(&json!(42)), "42");
        assert_eq!(value_to_string(&json!([1, 2])), "[1, 2]");
        assert_eq!(
            value_to_string(&json!({"a": 1})),
            "{a: 1}"
        );
    }
}
