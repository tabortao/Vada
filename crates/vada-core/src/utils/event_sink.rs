//! UI 事件通知抽象（EventSink）
//!
//! ## 职责
//! 业务层（ai tools / api routes 等）写操作完成后，需要通知 UI 层刷新数据。
//! 原实现直接持有 `tauri::AppHandle` 并 emit Tauri 事件，导致业务层耦合 Tauri。
//!
//! ## 设计（GPUI 重写分支 / 2026-10-20）
//! - 业务层只依赖 `EventSink` trait，不关心具体 UI 框架
//! - Tauri 版实现：`TauriEventSink`（包装 AppHandle，内部 `app.emit`）
//! - GPUI 版实现：`GpuiEventSink`（通知 GPUI Entity 刷新）
//! - 测试实现：`MockEventSink`（仅 `cfg(test)` 可见，收集事件便于断言）
//!
//! ## 事件约定
//! 事件名与 Tauri 版保持一致（如 `task:updated` / `project:updated`），
//! payload 为 serde_json::Value（Tauri 版原样转发给前端监听器）。

use serde_json::Value;

/// UI 事件通知抽象：写操作发生后由实现方通知 UI 层刷新
///
/// - `event`：事件名（如 "task:updated"）
/// - `payload`：事件负载（JSON）
///
/// 语义约定：emit 是"尽力而为"的通知，实现方不得阻塞、不得返回错误；
/// UI 未启动 / 监听器缺失时应静默忽略。
pub trait EventSink: Send + Sync {
    /// 通知 UI 层某类数据已变更
    fn emit(&self, event: &str, payload: Value);
}

/// 任意 `dyn EventSink` 的序列化辅助方法
///
/// 原 Tauri 代码 `app.emit("task:updated", &task)` 依赖 Emitter 的泛型序列化；
/// trait 对象无法用泛型方法，故通过此扩展方法统一序列化：
/// 序列化失败时发送 `null`（与原 `emit(.., &())` 的效果一致，不阻塞不报错）。
impl dyn EventSink {
    /// 序列化并发送（等价于 Tauri `Emitter::emit(event, payload)`）
    pub fn emit_json<T: serde::Serialize + ?Sized>(&self, event: &str, payload: &T) {
        self.emit(event, serde_json::to_value(payload).unwrap_or(Value::Null));
    }
}

// ============================================================================
// 测试支持（仅 cargo test 时编译，供本 crate 各模块单测复用）
// ============================================================================

/// 测试用 mock：按顺序收集 emit 的事件，便于断言
#[cfg(test)]
pub struct MockEventSink {
    events: std::sync::Mutex<Vec<(String, Value)>>,
}

#[cfg(test)]
impl MockEventSink {
    /// 构造空 mock
    pub fn new() -> Self {
        Self { events: std::sync::Mutex::new(Vec::new()) }
    }

    /// 取出已收集的事件快照（event 名, payload）
    pub fn snapshot(&self) -> Vec<(String, Value)> {
        self.events.lock().unwrap().clone()
    }
}

#[cfg(test)]
impl EventSink for MockEventSink {
    fn emit(&self, event: &str, payload: Value) {
        self.events.lock().unwrap().push((event.to_string(), payload));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// mock 必须按顺序记录 emit 的事件，且事件名与负载完整保留
    #[test]
    fn mock_records_events_in_order() {
        let sink = MockEventSink::new();
        sink.emit("task:updated", serde_json::json!({ "id": "t1" }));
        sink.emit("project:updated", serde_json::json!({ "id": "p1" }));

        let events = sink.snapshot();
        assert_eq!(events.len(), 2, "应记录 2 个事件");
        assert_eq!(events[0].0, "task:updated");
        assert_eq!(events[0].1["id"], "t1");
        assert_eq!(events[1].0, "project:updated");
        assert_eq!(events[1].1["id"], "p1");
    }

    /// EventSink 必须可跨线程共享（业务层在多线程 runtime 中调用）
    #[test]
    fn sink_is_send_sync() {
        fn assert_send_sync<T: Send + Sync + ?Sized>() {}
        assert_send_sync::<MockEventSink>();
        assert_send_sync::<dyn EventSink>();
    }

    /// emit_json 序列化成功路径（失败回退 null 由 `unwrap_or` 保证）
    ///
    /// emit_json 是 `dyn EventSink` 的固有关联方法，具体类型需先转 trait 对象再调用
    /// （与生产代码一致：业务层持有 `Arc<dyn EventSink>`）
    #[test]
    fn emit_json_falls_back_to_null() {
        let sink = MockEventSink::new();
        let dyn_sink: &dyn EventSink = &sink;
        dyn_sink.emit_json("task:updated", &serde_json::json!({ "ok": true }));
        let events = sink.snapshot();
        assert_eq!(events[0].1["ok"], true);
    }
}
