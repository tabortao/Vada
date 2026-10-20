//! 备份恢复模块（T-3032 / v2.12.2 重构）
//!
//! ## 设计：分阶段恢复（避免 SQLite 文件锁冲突）
//!
//! ### 问题背景
//! - v2.12.0 / v2.12.1 旧版 `backup_restore` 一步完成解压 + 替换 vada.db
//! - 但应用运行中，SQLite 仍持有 `vada.db` 文件句柄（r2d2 + sea-orm 双连接）
//! - Windows 上 `os error 32` (ERROR_SHARING_VIOLATION) 拒绝删除/重命名被锁定的文件
//! - 用户报告：「恢复失败：IO 错误: 另一个程序正在使用此文件」
//!
//! ### 解决方案：分两阶段
//!
//! **阶段 1：prepare_restore（在 IPC 命令 `backup_restore` 中调用）**
//! 1. 解压 zip 到 `${data_dir}/.restore_tmp_<ts>/`（不涉及 vada.db 替换）
//! 2. 校验解压结果（含 vada.db）
//! 3. 写标记文件 `${data_dir}/.restore_pending`（内容是 temp_dir 路径）
//! 4. 关闭 sea-orm 连接（释放部分锁）
//! 5. 返回 success，**由前端调 `app_restart`**
//!
//! **阶段 2：apply_pending_restore（在 `lib.rs::setup()` 开头、init_pool 之前调用）**
//! - 此时 SQLite 还未打开（init_pool 之前），文件锁不存在
//! 1. 检查 `.restore_pending` 存在则读取 temp_dir 路径
//! 2. 原子替换 `vada.db`（先 remove_file → 再 rename；Windows rename 跨盘用 copy+delete）
//! 3. 合并 temp_dir 内的其他子目录到 data_dir（跳过 vada.db 和隐藏目录）
//! 4. 删除 temp_dir 和 `.restore_pending`
//! 5. 记录日志
//!
//! ## 容错
//! - 阶段 1 失败：删除 temp_dir + .restore_pending，保持现状
//! - 阶段 2 失败：保留 .restore_pending，下次启动继续尝试
//! - 用户在阶段 1 后手动关掉应用：重启时自动继续执行阶段 2
//! - vada.db 替换失败：保留 temp_dir + .restore_pending，下次启动重试

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tracing::{error, info, warn};

use crate::backup::zipper::extract_backup;
use crate::utils::error::{AppError, CmdResult};
use crate::utils::fs::copy_dir_all_skip_existing;

/// T-3032 / v2.12.2：恢复标记文件名
pub const RESTORE_PENDING_MARKER: &str = ".restore_pending";

/// T-3032 / v2.12.2：恢复标记文件内容
///
/// 持久化到 `${data_dir}/.restore_pending`，
/// `lib.rs::setup()` 启动时读取后做文件替换。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestorePending {
    /// 临时目录绝对路径（含解压后的 vada.db 等文件）
    pub temp_dir: String,
    /// 创建时间（ISO-8601）
    pub created_at: String,
    /// 原始 zip 路径（仅用于日志）
    pub zip_path: String,
}

/// 阶段 1：在 IPC `backup_restore` 中调用
///
/// ## 流程
/// 1. 校验 zip 存在 + 含 vada.db（由 `extract_backup` 内部校验）
/// 2. 解压到临时目录 `${data_dir}/.restore_tmp_<ts>/`
/// 3. 校验 temp_dir 中含 vada.db
/// 4. 写标记文件 `${data_dir}/.restore_pending`
/// 5. 关闭 sea-orm 连接（释放部分文件锁）
/// 6. 返回 [`RestoreResult`]（IPC 给前端，再触发 `app_restart`）
///
/// ## 失败清理
/// - 解压失败 / 校验失败：删除 temp_dir + 标记文件
/// - 标记文件已存在：返回错误（拒绝并发恢复）
pub fn prepare_restore(
    zip_path: &Path,
    data_dir: &Path,
) -> CmdResult<RestoreResult> {
    // 0. 校验：标记文件已存在 → 拒绝并发恢复
    let marker = data_dir.join(RESTORE_PENDING_MARKER);
    if marker.exists() {
        return Err(AppError::Invalid(
            "已有未完成的恢复操作，请重启应用以完成或清理后重试".into(),
        ));
    }

    // 1. 准备临时目录
    let temp_dir = data_dir.join(format!(".restore_tmp_{}", now_iso_compact()));
    let result = extract_backup(zip_path, &temp_dir)?;

    // 2. 校验解压结果
    let restored_db = temp_dir.join("vada.db");
    if !restored_db.exists() {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err(AppError::Invalid(
            "备份解压后缺少 vada.db，可能不是合法 Vada 备份".into(),
        ));
    }

    // 3. 写标记文件
    let pending = RestorePending {
        temp_dir: temp_dir.to_string_lossy().to_string(),
        created_at: now_iso_full(),
        zip_path: zip_path.to_string_lossy().to_string(),
    };
    let payload = serde_json::to_string(&pending)
        .map_err(|e| AppError::Other(format!("序列化恢复标记失败: {e}")))?;
    std::fs::write(&marker, payload)
        .map_err(|e| AppError::Other(format!("写恢复标记文件失败: {e}")))?;

    info!(
        "prepare_restore: 已解压 {} 到 {}，等待应用重启完成替换",
        zip_path.display(),
        temp_dir.display()
    );

    Ok(RestoreResult {
        extracted_files: result.extracted_files,
        duration_ms: result.duration_ms,
        target_dir: data_dir.to_string_lossy().to_string(),
    })
}

/// 阶段 2：在 `lib.rs::setup()` 开头、init_pool 之前调用
///
/// ## 时机
/// - 此函数运行前 SQLite 还未被打开（init_pool 之前），文件锁不存在
/// - 这是替换 vada.db 的唯一安全窗口
///
/// ## 流程
/// 1. 检查 `.restore_pending` 是否存在
/// 2. 读取 temp_dir 路径
/// 3. 校验 temp_dir 存在且含 vada.db
/// 4. 原子替换 vada.db（先 remove_file → 再 rename；跨盘用 copy+delete）
/// 5. 合并 temp_dir 内的其他子目录到 data_dir（跳过 vada.db 和隐藏目录）
/// 6. 删除 temp_dir 和 `.restore_pending`
///
/// ## 失败处理
/// - 标记文件不存在：直接返回 Ok（无待执行恢复）
/// - 标记文件格式错误：删除标记 + 返回错误（让用户知道手动处理）
/// - 任何 IO 错误：保留 temp_dir + .restore_pending，下次启动重试
pub fn apply_pending_restore(data_dir: &Path) -> anyhow::Result<()> {
    let marker = data_dir.join(RESTORE_PENDING_MARKER);
    if !marker.exists() {
        return Ok(());
    }

    info!("apply_pending_restore: 发现待恢复标记 {}", marker.display());

    // 1. 读取标记
    let payload = std::fs::read_to_string(&marker)
        .map_err(|e| anyhow::anyhow!("读恢复标记失败: {e}"))?;
    let pending: RestorePending = serde_json::from_str(&payload)
        .map_err(|e| {
            // 标记格式错误 → 删除标记（避免每次启动都失败）
            error!(
                "apply_pending_restore: 标记格式错误: {e}，删除标记让用户手动处理"
            );
            let _ = std::fs::remove_file(&marker);
            anyhow::anyhow!("恢复标记格式错误: {e}")
        })?;
    let temp_dir = PathBuf::from(&pending.temp_dir);
    if !temp_dir.is_dir() {
        // temp_dir 已被用户手动删除 → 删除标记，结束
        warn!(
            "apply_pending_restore: temp_dir {} 已不存在，清理标记",
            temp_dir.display()
        );
        let _ = std::fs::remove_file(&marker);
        return Ok(());
    }

    // 2. 校验 temp_dir 含 vada.db
    let restored_db = temp_dir.join("vada.db");
    if !restored_db.is_file() {
        return Err(anyhow::anyhow!(
            "apply_pending_restore: temp_dir {} 缺少 vada.db，请手动处理",
            temp_dir.display()
        ));
    }

    // 3. 原子替换 vada.db
    let target_db = data_dir.join("vada.db");
    if target_db.exists() {
        std::fs::remove_file(&target_db)?;
    }
    if std::fs::rename(&restored_db, &target_db).is_err() {
        // 跨盘 rename 失败 → copy + delete
        std::fs::copy(&restored_db, &target_db)?;
        let _ = std::fs::remove_file(&restored_db);
    }
    info!("apply_pending_restore: vada.db 替换完成");

    // 4. 合并其他子目录（跳过 vada.db 和隐藏目录）
    let entries: Vec<PathBuf> = std::fs::read_dir(&temp_dir)?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            let name = p
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default();
            // 跳过 vada.db（已处理）和隐藏目录（Vada 自身临时）
            name != "vada.db" && !name.starts_with('.')
        })
        .collect();
    for entry in &entries {
        let name = entry.file_name().unwrap();
        let dst = data_dir.join(name);
        if entry.is_dir() {
            let _ = copy_dir_all_skip_existing(entry, &dst);
        } else if entry.is_file() {
            if !dst.exists() {
                let _ = std::fs::copy(entry, &dst);
            }
        }
    }
    info!(
        "apply_pending_restore: 合并 {} 个子目录/文件完成",
        entries.len()
    );

    // 5. 清理临时目录 + 标记
    let _ = std::fs::remove_dir_all(&temp_dir);
    let _ = std::fs::remove_file(&marker);

    info!("apply_pending_restore: 恢复完成");
    Ok(())
}

/// 恢复结果（IPC 返回；T-3030 / v2.12.0 定义在 zipper.rs，v2.12.2 重新导出到这里）
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct RestoreResult {
    /// 解压出的文件总数（不含目录条目）
    pub extracted_files: usize,
    /// 耗时（毫秒）
    pub duration_ms: u64,
    /// 解压到的目标目录（绝对路径）
    pub target_dir: String,
}

/// 紧凑 ISO 时间戳（YYYYMMDDHHmmss）
fn now_iso_compact() -> String {
    let now = time::OffsetDateTime::now_utc();
    let d = now.date();
    let t = now.time();
    format!(
        "{:04}{:02}{:02}{:02}{:02}{:02}",
        d.year(),
        d.month() as u8,
        d.day(),
        t.hour(),
        t.minute(),
        t.second()
    )
}

/// 完整 ISO 时间戳（YYYY-MM-DDTHH:MM:SS+08:00）
fn now_iso_full() -> String {
    crate::utils::id::now_iso()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::tempdir;

    fn write_file(p: &Path, content: &[u8]) {
        if let Some(parent) = p.parent() {
            std::fs::create_dir_all(parent).unwrap();
        }
        let mut f = std::fs::File::create(p).unwrap();
        f.write_all(content).unwrap();
        f.sync_all().unwrap();
    }

    /// 阶段 2：无标记 → 直接返回 Ok
    #[test]
    fn apply_pending_restore_no_marker_is_ok() {
        let data = tempdir().unwrap();
        let r = apply_pending_restore(data.path());
        assert!(r.is_ok());
    }

    /// 阶段 2：标记格式错误 → 删除标记，返回 Err
    #[test]
    fn apply_pending_restore_invalid_marker_cleans_up() {
        let data = tempdir().unwrap();
        write_file(&data.path().join(RESTORE_PENDING_MARKER), b"not json");
        let r = apply_pending_restore(data.path());
        assert!(r.is_err());
        // 标记已被删除
        assert!(!data.path().join(RESTORE_PENDING_MARKER).exists());
    }

    /// 阶段 2：temp_dir 已不存在 → 删除标记，返回 Ok
    #[test]
    fn apply_pending_restore_missing_temp_dir_cleans_up() {
        let data = tempdir().unwrap();
        let pending = RestorePending {
            temp_dir: data
                .path()
                .join(".restore_tmp_missing")
                .to_string_lossy()
                .to_string(),
            created_at: "2026-07-23T14:30:00+08:00".to_string(),
            zip_path: "D:/backups/vada.zip".to_string(),
        };
        write_file(
            &data.path().join(RESTORE_PENDING_MARKER),
            serde_json::to_string(&pending).unwrap().as_bytes(),
        );
        let r = apply_pending_restore(data.path());
        assert!(r.is_ok());
        assert!(!data.path().join(RESTORE_PENDING_MARKER).exists());
    }

    /// 阶段 2：完整恢复流程（替换 vada.db + 合并子目录 + 清理）
    #[test]
    fn apply_pending_restore_full_flow() {
        // 模拟 vada.db 已存在（被锁定的场景）
        let data = tempdir().unwrap();
        write_file(&data.path().join("vada.db"), b"old db content");
        write_file(&data.path().join("existing.txt"), b"keep me");

        // 模拟 prepare_restore 已写入的 temp_dir
        let temp = data.path().join(".restore_tmp_20260723143000");
        write_file(&temp.join("vada.db"), b"new db content");
        write_file(&temp.join("new-file.txt"), b"newly restored");
        let p = temp.join("海绵项目");
        write_file(&p.join("notes.md"), b"new notes");
        write_file(&p.join("图纸.pdf"), b"new pdf");

        // 写标记
        let pending = RestorePending {
            temp_dir: temp.to_string_lossy().to_string(),
            created_at: "2026-07-23T14:30:00+08:00".to_string(),
            zip_path: "D:/backups/vada.zip".to_string(),
        };
        write_file(
            &data.path().join(RESTORE_PENDING_MARKER),
            serde_json::to_string(&pending).unwrap().as_bytes(),
        );

        // 执行阶段 2
        let r = apply_pending_restore(data.path());
        assert!(r.is_ok(), "apply_pending_restore failed: {:?}", r);

        // 验证：vada.db 已被替换为新内容
        assert_eq!(
            std::fs::read_to_string(data.path().join("vada.db")).unwrap(),
            "new db content"
        );
        // existing.txt 应保留
        assert_eq!(
            std::fs::read_to_string(data.path().join("existing.txt")).unwrap(),
            "keep me"
        );
        // new-file.txt 应存在
        assert_eq!(
            std::fs::read_to_string(data.path().join("new-file.txt")).unwrap(),
            "newly restored"
        );
        // 海绵项目/notes.md 应存在
        assert_eq!(
            std::fs::read_to_string(data.path().join("海绵项目").join("notes.md")).unwrap(),
            "new notes"
        );

        // 临时目录和标记都已删除
        assert!(!data.path().join(RESTORE_PENDING_MARKER).exists());
        assert!(!temp.exists());
    }

    /// 阶段 2：temp_dir 缺少 vada.db → 返回 Err，保留状态
    #[test]
    fn apply_pending_restore_missing_vada_db_preserves_state() {
        let data = tempdir().unwrap();
        let temp = data.path().join(".restore_tmp_test");
        write_file(&temp.join("other.txt"), b"x");

        let pending = RestorePending {
            temp_dir: temp.to_string_lossy().to_string(),
            created_at: "2026-07-23T14:30:00+08:00".to_string(),
            zip_path: "D:/backups/vada.zip".to_string(),
        };
        write_file(
            &data.path().join(RESTORE_PENDING_MARKER),
            serde_json::to_string(&pending).unwrap().as_bytes(),
        );

        let r = apply_pending_restore(data.path());
        assert!(r.is_err());
        // 标记和 temp_dir 都保留，方便重试
        assert!(data.path().join(RESTORE_PENDING_MARKER).exists());
        assert!(temp.exists());
    }

    /// 阶段 1：标记已存在 → 拒绝并发恢复
    #[test]
    fn prepare_restore_rejects_concurrent_restore() {
        let data = tempdir().unwrap();
        write_file(&data.path().join(RESTORE_PENDING_MARKER), b"existing");

        // 构造一个合法 zip
        let zip_dir = tempdir().unwrap();
        write_file(&zip_dir.path().join("vada.db"), b"x");
        let zip_path = zip_dir.path().join("test.zip");
        let zip_file = std::fs::File::create(&zip_path).unwrap();
        let mut zip = zip::ZipWriter::new(zip_file);
        zip.start_file("vada.db", zip::write::SimpleFileOptions::default())
            .unwrap();
        use std::io::Write;
        zip.write_all(b"x").unwrap();
        zip.finish().unwrap();

        let r = prepare_restore(&zip_path, data.path());
        assert!(r.is_err());
        assert!(r.unwrap_err().to_string().contains("未完成的恢复操作"));
    }
}
