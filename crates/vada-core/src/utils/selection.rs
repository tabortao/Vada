//! v2.17.0 / 阶段 35：桌面选中文本抓取（Pull 模式，仅 Windows）
//!
//! ## 背景
//! 用户在任意桌面应用（浏览器 / Word / 记事本等）选中文字后按快捷键唤起快捷录入窗口，
//! 期望"按下快捷键 → 窗口弹出 + 选中文本自动填入输入框"。
//!
//! 由于 Windows 没有跨应用的"获取当前选中文本"系统 API
//! （UIA / Accessibility 对部分应用如终端、PDF 不生效），
//! 采用 Pull 模式：模拟 Ctrl+C → 读取剪贴板 → 恢复原剪贴板。
//!
//! ## 流程（[`capture_selection`]）
//! 1. 备份当前剪贴板文本（若不是文本则备份为 None）
//! 2. 清空剪贴板（用于检测 Ctrl+C 是否真的复制了新内容）
//! 3. [`SendInput`] 模拟 Ctrl+C
//! 4. `sleep 80ms` 让剪贴板更新
//! 5. 读取剪贴板新内容
//! 6. 恢复原剪贴板内容（不污染用户原剪贴板）
//! 7. 若新内容为空 / 与备份相同 → 返回 `None`（没选中或 Ctrl+C 未生效）
//!
//! ## 平台
//! 仅 Windows 实现；非 Windows 编译为空模块（Vada 当前仅打 Windows NSIS）。
//!
//! ## 调用方
//! [`crate::lib`] 全局快捷键 handler：在 [`quick_add_show_sync`] 之前调用，
//! 避免窗口显示抢焦点导致原应用失焦、Ctrl+C 失效。

#![cfg(windows)]

use std::thread;
use std::time::Duration;

use windows::Win32::Foundation::{HANDLE, HGLOBAL};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData,
};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::System::Ole::CF_UNICODETEXT;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_TYPE, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, VK_C, VK_CONTROL,
    VIRTUAL_KEY,
};

/// `INPUT_KEYBOARD` 常量值（`INPUT_TYPE` 是 newtype，需要包装）
const INPUT_KEYBOARD: u32 = 1;

/// 抓取当前桌面选中文本
///
/// 失败（无选中 / 不支持的应用 / SendInput 失败 / 剪贴板被占用）
/// 静默返回 `None`，不阻塞快捷键 handler 后续逻辑（显示窗口）。
///
/// # 线程安全
/// 必须在带消息循环的线程调用（`SendInput` 要求）。建议通过
/// `tokio::task::spawn_blocking` 派发，避免阻塞 tokio runtime。
///
/// # 副作用
/// - 临时清空剪贴板 → 调用结束恢复（即使失败也会尝试恢复）
/// - 模拟一次 Ctrl+C 按键（被某些应用拦截时无影响，仅返回 None）
pub fn capture_selection() -> Option<String> {
    // 1. 备份原剪贴板文本
    let backup = read_clipboard_text();

    // 2. 清空剪贴板（用于检测 Ctrl+C 是否真的写入新内容）
    let _ = empty_clipboard();

    // 3. 模拟 Ctrl+C
    send_ctrl_c();

    // 4. 等待剪贴板更新（80ms：经验值，足够多数应用完成复制）
    thread::sleep(Duration::from_millis(80));

    // 5. 读取新内容
    let new_text = read_clipboard_text();

    // 6. 恢复原剪贴板（无论 5 是否成功）
    if let Some(ref orig) = backup {
        let _ = empty_clipboard();
        let _ = write_clipboard_text(orig);
    }

    // 7. 判定：新内容为空 / 与备份相同 → 视为没抓到
    match new_text {
        Some(t) if !t.is_empty() && Some(&t) != backup.as_ref() => Some(t),
        _ => None,
    }
}

// =====================================================================
// 剪贴板读写
// =====================================================================

/// 读取剪贴板 Unicode 文本
///
/// 任何步骤失败返回 `None`（不 panic、不 Result 传播）。
fn read_clipboard_text() -> Option<String> {
    unsafe {
        // 打开剪贴板（None = 不关联窗口，所有应用可读）
        if OpenClipboard(None).is_err() {
            return None;
        }
        let result = (|| -> Option<String> {
            // GetClipboardData 返回 Result<HANDLE>，HANDLE 是 newtype(*mut c_void)
            let handle = GetClipboardData(CF_UNICODETEXT.0 as u32).ok()?;
            // GetClipboardData 返回 HANDLE，GlobalLock 接受 HGLOBAL（均为 newtype *mut c_void）
            let hglobal = HGLOBAL(handle.0);
            let ptr = GlobalLock(hglobal) as *const u16;
            if ptr.is_null() {
                let _ = GlobalUnlock(hglobal);
                return None;
            }
            let s = widestring_to_string(ptr);
            let _ = GlobalUnlock(hglobal);
            Some(s)
        })();
        let _ = CloseClipboard();
        result
    }
}

/// 写入剪贴板 Unicode 文本（用于恢复原内容）
///
/// 内部会先 `OpenClipboard` + `EmptyClipboard` + `SetClipboardData`。
fn write_clipboard_text(s: &str) -> bool {
    unsafe {
        if OpenClipboard(None).is_err() {
            return false;
        }
        // EmptyClipboard 必须在 SetClipboardData 之前调用
        let _ = EmptyClipboard();
        let ok = set_unicode_text(s);
        let _ = CloseClipboard();
        ok
    }
}

/// 清空剪贴板
fn empty_clipboard() -> bool {
    unsafe {
        if OpenClipboard(None).is_err() {
            return false;
        }
        let r = EmptyClipboard().is_ok();
        let _ = CloseClipboard();
        r
    }
}

/// 写入 Unicode 文本到剪贴板（需调用方已 OpenClipboard + EmptyClipboard）
///
/// 流程：GlobalAlloc → GlobalLock → copy UTF-16 → GlobalUnlock → SetClipboardData
///
/// 失败时不调用 GlobalFree（windows 0.62 已移除该 API），少量内存泄漏可接受
/// （剪贴板文本通常很小，且仅在 SetClipboardData 失败时泄漏）。
unsafe fn set_unicode_text(s: &str) -> bool {
    // 转 UTF-16（含 NUL 结尾）
    let mut wide: Vec<u16> = s.encode_utf16().collect();
    wide.push(0u16);
    let bytes = wide.len() * 2;

    // 分配全局可移动内存（HGLOBAL = *mut c_void）
    let hglobal = match GlobalAlloc(GMEM_MOVEABLE, bytes) {
        Ok(h) => h,
        Err(_) => return false,
    };

    // 锁定拿指针 → 拷贝 → 解锁
    let ptr = GlobalLock(hglobal) as *mut u16;
    if ptr.is_null() {
        // 分配失败或锁定失败：少量内存泄漏（windows 0.62 无 GlobalFree）
        return false;
    }
    std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
    let _ = GlobalUnlock(hglobal);

    // 转移所有权给剪贴板（系统接管，无需 free）
    // SetClipboardData 第二参数 Option<HANDLE>，需要把 HGLOBAL.0 包成 HANDLE
    let handle = HANDLE(hglobal.0);
    SetClipboardData(CF_UNICODETEXT.0 as u32, Some(handle)).is_ok()
}

// =====================================================================
// 键盘模拟（SendInput）
// =====================================================================

/// 模拟一次 Ctrl+C 按键（按下 Ctrl → 按下 C → 释放 C → 释放 Ctrl）
fn send_ctrl_c() {
    let inputs = [
        make_key_input(VK_CONTROL.0, false),
        make_key_input(VK_C.0, false),
        make_key_input(VK_C.0, true),
        make_key_input(VK_CONTROL.0, true),
    ];
    unsafe {
        // 失败静默（与 capture_selection 整体 None 兜底一致）
        let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
    }
}

/// 构造键盘 INPUT
///
/// @param vk 虚拟键码（如 VK_CONTROL.0 = 0x11, VK_C.0 = 0x43）
/// @param up true = 按键释放（KEYEVENTF_KEYUP）；false = 按键按下
fn make_key_input(vk: u16, up: bool) -> INPUT {
    let flags = if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) };
    let mut input = INPUT::default();
    input.r#type = INPUT_TYPE(INPUT_KEYBOARD);
    // windows 0.62 中 INPUT_0 union 字段赋值不需要 unsafe 块（编译器自动判定）
    input.Anonymous.ki = KEYBDINPUT {
        wVk: VIRTUAL_KEY(vk),
        wScan: 0,
        dwFlags: flags,
        time: 0,
        dwExtraInfo: 0,
    };
    input
}

// =====================================================================
// 工具
// =====================================================================

/// 把 NUL 结尾的 UTF-16 指针转为 String
///
/// # Safety
/// `ptr` 必须指向有效的 NUL 结尾 UTF-16 数据。
unsafe fn widestring_to_string(ptr: *const u16) -> String {
    let mut len = 0usize;
    while *ptr.add(len) != 0 {
        len += 1;
    }
    let slice = std::slice::from_raw_parts(ptr, len);
    String::from_utf16_lossy(slice)
}

// =====================================================================
// 测试
// =====================================================================

#[cfg(test)]
mod tests {
    use super::*;

    /// 集成测试：在 CI 无桌面环境 / 真实桌面无选中文本时，函数应不 panic。
    ///
    /// 不对返回值断言（依赖运行时桌面状态，无法稳定测试）。
    #[test]
    fn capture_selection_does_not_panic() {
        let _ = capture_selection();
    }

    /// 单测：`make_key_input` 构造的 INPUT 不 panic + 类型正确。
    #[test]
    fn make_key_input_constructs_valid_input() {
        let down = make_key_input(VK_C.0, false);
        let up = make_key_input(VK_C.0, true);
        assert_eq!(down.r#type.0, INPUT_KEYBOARD);
        assert_eq!(up.r#type.0, INPUT_KEYBOARD);
    }

    /// 单测：`widestring_to_string` 正确处理 NUL 结尾 UTF-16。
    #[test]
    fn widestring_to_string_handles_ascii_and_cjk() {
        let wide: Vec<u16> = "Hello 你好"
            .encode_utf16()
            .chain(std::iter::once(0u16))
            .collect();
        let s = unsafe { widestring_to_string(wide.as_ptr()) };
        assert_eq!(s, "Hello 你好");
    }
}
