//! 备份 ZIP 打包 / 解压
//!
//! 把数据目录下的 `vada.db` + 所有项目文件夹打成带时间戳的 ZIP（T-3126 起不包含 `logs/`）。
//! 算法：
//!   1. 复制 `vada.db` 到 ZIP 根
//!   2. 遍历传入的项目文件夹列表，每个文件夹作为 ZIP 根下的子目录
//!   3. 跳过 `.tmp` / 系统隐藏文件 / 数据目录顶层的 `logs/`
//!
//! v2.30.8：数据库打包前先用 `VACUUM INTO` 生成一致性快照，
//! 避免 WAL 模式下「已提交但未 checkpoint」的事务丢失（详见 [`snapshot_database`]）。
//! 快照文件以 `.` 开头，位于 `data_dir` 内不会被 [`collect_files`] 再次收进备份。
//!
//! T-3030 / v2.12.0：新增 [`extract_backup`] 用于数据恢复；
//!                   文件名格式从 `vada-backup-YYYYMMDD-HHmmss.zip`
//!                   改为 `vada.YYYYMMDDHHMMSS.zip`（更紧凑）。

use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use zip::read::ZipArchive;
use zip::write::SimpleFileOptions;
use zip::CompressionMethod;
use zip::ZipWriter;

use crate::utils::error::{AppError, CmdResult};

/// 备份结果（IPC 返回）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupResult {
    /// 生成的 ZIP 绝对路径
    pub zip_path: String,
    /// 包含的文件总数（不含目录条目）
    pub total_files: usize,
    /// ZIP 字节数
    pub total_bytes: u64,
    /// 耗时（毫秒）
    pub duration_ms: u64,
}

/// 备份列表项（IPC 返回）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupInfo {
    /// ZIP 绝对路径
    pub path: String,
    /// 文件名（仅显示用）
    pub file_name: String,
    /// ZIP 字节数
    pub size_bytes: u64,
    /// 创建时间（ISO-8601，本地时区）
    pub created_at: String,
}

/// 恢复结果（IPC 返回，T-3030 / v2.12.0）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestoreResult {
    /// 解压出的文件总数（不含目录条目）
    pub extracted_files: usize,
    /// 耗时（毫秒）
    pub duration_ms: u64,
    /// 解压到的目标目录（绝对路径）
    pub target_dir: String,
}

/// 生成 ZIP 文件名（local time）
///
/// 格式：`vada.YYYYMMDDHHMM.zip`（v2.12.0 起，12 位时间戳：年月日 + 时分）
///
/// 例子：`vada.202607231416.zip`
///
/// v2.12.0 之前格式：`vada-backup-YYYYMMDD-HHmmss.zip`
/// 升级后的过滤规则见 [`list_backups`]。
pub fn backup_file_name(now: &time::OffsetDateTime) -> String {
    let d = now.date();
    let t = now.time();
    format!(
        "vada.{:04}{:02}{:02}{:02}{:02}.zip",
        d.year(),
        d.month() as u8,
        d.day(),
        t.hour(),
        t.minute()
    )
}

/// 遍历目录，把所有应备份的文件路径收集到 `out`（递归）
///
/// ## 跳过规则（T-3031 / v2.12.1）
/// - **macOS / Windows 系统隐藏文件**：`.DS_Store` / `Thumbs.db` / `Desktop.ini`
/// - **以 `.` 开头的目录/文件**：`.git` / `node_modules` / `.vscode` / `.idea` / `.cache`
/// - **运行时锁文件**：`*.db-journal` / `*.db-wal` / `*.db-shm`
/// - **临时目录**：`*.tmp` / `.restore_tmp_*` / `.migrating_tmp_*`
/// - **Vada 备份自身**：`vada.*.zip`（避免把旧备份打包进新备份）
/// - **日志目录**（T-3126）：`<data_dir>/logs`（日志动辄上百 MB，不应进入备份）
fn collect_files(
    root: &Path,
    data_root: &Path,
    out: &mut Vec<PathBuf>,
) -> std::io::Result<()> {
    if !root.exists() {
        return Ok(());
    }
    for entry in std::fs::read_dir(root)? {
        let entry = entry?;
        let path = entry.path();
        let name = entry.file_name();
        let name = name.to_string_lossy();

        // 跳过 macOS / Windows 系统隐藏文件 + 以 `.` 开头的目录/文件
        if name.starts_with('.') || name == "Thumbs.db" || name == "Desktop.ini" {
            continue;
        }
        // 跳过 SQLite 运行时锁文件
        if name.ends_with(".db-journal")
            || name.ends_with(".db-wal")
            || name.ends_with(".db-shm")
        {
            continue;
        }
        // 跳过 Vada 自身产生的旧备份 zip（避免递归）
        if name.starts_with("vada.") && name.ends_with(".zip") {
            continue;
        }

        if path.is_dir() {
            // T-3126：只跳过数据目录顶层的 logs/，用户项目内的同名目录照常备份
            if path == data_root.join("logs") {
                continue;
            }
            collect_files(&path, data_root, out)?;
        } else if path.is_file() {
            out.push(path);
        }
    }
    Ok(())
}

/// 备份 ZIP 选项（公开以便测试配置）
fn zip_options() -> SimpleFileOptions {
    SimpleFileOptions::default().compression_method(CompressionMethod::Deflated)
}

/// 在 ZIP 内追加一个文件条目
fn write_zip_file<W: Write + std::io::Seek>(
    zip: &mut ZipWriter<W>,
    abs_path: &Path,
    zip_name: &str,
) -> CmdResult<()> {
    let mut f = File::open(abs_path)?;
    zip.start_file(zip_name, zip_options())?;
    let mut buf = [0u8; 8192];
    loop {
        let n = f.read(&mut buf)?;
        if n == 0 {
            break;
        }
        zip.write_all(&buf[..n])?;
    }
    Ok(())
}

/// 快照文件在 `data_dir` 内的固定名字（`.` 开头 → 备份遍历会跳过）
fn snapshot_path_for(db_path: &Path) -> PathBuf {
    db_path.with_file_name(".vada_backup_snapshot.db")
}

/// 生成数据库一致性快照，返回快照路径；无数据库文件时返回 `None`
///
/// ## 为什么必须快照（v2.30.8）
/// 应用以 WAL 模式运行，最近提交的事务可能仍在 `vada.db-wal` 中。
/// 直接拷贝 `vada.db`（旧实现）会丢掉这部分数据，恢复后表现为「最近写入消失」。
/// `VACUUM INTO` 通过 SQLite 自身的读事务导出完整数据库（含 WAL 中已提交页），
/// 导出的文件是自包含的（无 WAL），可安全打包。
///
/// ## 回退策略
/// - `vada.db` 不是合法 SQLite 文件（例如测试夹具）→ `NotADatabase` → 直接拷贝原文件；
/// - 数据库被长时间占用（`SQLITE_BUSY`）→ 返回错误（宁可备份失败，也不产出不一致备份）。
fn snapshot_database(db_path: &Path) -> CmdResult<Option<PathBuf>> {
    if !db_path.is_file() {
        return Ok(None);
    }
    let snap = snapshot_path_for(db_path);
    let _ = fs::remove_file(&snap); // 上次异常残留

    let conn = match rusqlite::Connection::open(db_path) {
        Ok(c) => c,
        Err(e) if is_not_a_database(&e) => {
            // 非法 SQLite 文件（测试夹具/损坏文件）：退化为字节拷贝，保持旧行为
            fs::copy(db_path, &snap)?;
            return Ok(Some(snap));
        }
        Err(e) => return Err(AppError::Other(format!("打开数据库失败: {e}"))),
    };
    conn.busy_timeout(Duration::from_secs(5))?;

    let dest = snap.to_string_lossy().to_string();
    match conn.execute("VACUUM INTO ?1", [dest.as_str()]) {
        Ok(_) => Ok(Some(snap)),
        Err(e) if is_not_a_database(&e) => {
            fs::copy(db_path, &snap)?;
            Ok(Some(snap))
        }
        Err(e) => Err(AppError::Other(format!(
            "生成数据库快照失败（请关闭其他占用应用后重试）: {e}"
        ))),
    }
}

fn is_not_a_database(e: &rusqlite::Error) -> bool {
    matches!(
        e,
        rusqlite::Error::SqliteFailure(err, _)
            if err.code == rusqlite::ErrorCode::NotADatabase
    )
}

/// 快照文件守卫：离开作用域时删除，保证异常路径也不留垃圾文件
struct SnapshotGuard(Option<PathBuf>);

impl Drop for SnapshotGuard {
    fn drop(&mut self) {
        if let Some(p) = &self.0 {
            let _ = fs::remove_file(p);
        }
    }
}

/// 创建一键备份到指定目录
///
/// 参数：
/// - `data_dir`：Vada 数据目录（备份整个目录）
/// - `target_dir`：备份 ZIP 输出目录（不存在则创建）
/// - `now`：用于生成时间戳文件名（便于测试注入）
///
/// T-3031 / v2.12.1：备份整个 `data_dir`，不再需要 `project_folders`。
/// 旧版只备份 `vada.db` + projects 表里 `folder_path` 引用的文件夹，
/// 会漏掉 `avatars/` / `reports/` / `ai/` / `skill/` / `soul/` 等。
pub fn create_backup(
    data_dir: &Path,
    target_dir: &Path,
    now: &time::OffsetDateTime,
) -> CmdResult<BackupResult> {
    let start = Instant::now();

    // 确保目标目录存在
    std::fs::create_dir_all(target_dir)?;

    // 准备 ZIP 路径
    let zip_name = backup_file_name(now);
    let zip_path = target_dir.join(&zip_name);
    let zip_file = File::create(&zip_path)?;
    let mut zip = ZipWriter::new(zip_file);

    // 写入整个 data_dir（T-3031 / v2.12.1）
    // v2.30.8：先做数据库一致性快照，zip 内仍以 `vada.db` 命名
    let snapshot = SnapshotGuard(snapshot_database(&data_dir.join("vada.db"))?);
    let total_files = write_backup_contents(&mut zip, data_dir, snapshot.0.as_deref())?;

    zip.finish()?;
    let total_bytes = std::fs::metadata(&zip_path).map(|m| m.len()).unwrap_or(0);
    let duration_ms = start.elapsed().as_millis() as u64;

    Ok(BackupResult {
        zip_path: zip_path.to_string_lossy().to_string(),
        total_files,
        total_bytes,
        duration_ms,
    })
}

/// T-3030 / v2.12.0：备份到用户指定的完整 zip 路径
///
/// 与 [`create_backup`] 的区别：
/// - 不生成时间戳文件名，直接使用传入的 `zip_path`
/// - 不在 `${data_dir}/backups` 默认位置输出
/// - 若 `zip_path` 的父目录不存在则自动创建
///
/// T-3031 / v2.12.1：备份整个 `data_dir`，不再需要 `project_folders`。
///
/// ## 用途
/// 前端通过 `@tauri-apps/plugin-dialog::save()` 拿到用户选定的完整路径后，
/// 直接传过来；后端按这个路径生成 ZIP。
pub fn create_backup_to_path(
    data_dir: &Path,
    zip_path: &Path,
) -> CmdResult<BackupResult> {
    let start = Instant::now();

    // 自动创建父目录（Windows 上 save dialog 一般已选好目录，但兜底）
    if let Some(parent) = zip_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }

    let zip_file = File::create(zip_path)?;
    let mut zip = ZipWriter::new(zip_file);

    // v2.30.8：数据库一致性快照（避免 WAL 未 checkpoint 导致备份丢数据）
    let snapshot = SnapshotGuard(snapshot_database(&data_dir.join("vada.db"))?);
    let total_files = write_backup_contents(&mut zip, data_dir, snapshot.0.as_deref())?;

    zip.finish()?;
    let total_bytes = std::fs::metadata(zip_path).map(|m| m.len()).unwrap_or(0);
    let duration_ms = start.elapsed().as_millis() as u64;

    Ok(BackupResult {
        zip_path: zip_path.to_string_lossy().to_string(),
        total_files,
        total_bytes,
        duration_ms,
    })
}

/// 写入整个 data_dir 到 zip（共用内部逻辑）
///
/// ## 备份范围（T-3031 / v2.12.1）
/// - 遍历 `data_dir` 下所有文件和子目录
/// - 跳过系统隐藏文件（macOS / Windows）
/// - 跳过运行时锁文件（`*.db-journal` / `*.db-wal` / `*.db-shm`）
/// - 跳过临时目录（`.restore_tmp_*` / `.migrating_tmp_*` / `.tmp`）
/// - 跳过开发残留（`.git` / `node_modules`）
/// - 跳过日志目录 `<data_dir>/logs`（T-3126，日志可达上百 MB 且无恢复价值）
///
/// ## 为什么不依赖 `project::Entity::find()` 拿 folder_path
/// v2.12.0 旧版只备份 `vada.db` + projects 表里 `folder_path` 引用的文件夹，
/// 漏掉 `avatars/` / `reports/` / `ai/` / `skill/` / `soul/` / `projects/`（未在 DB 注册的）。
/// 现在直接遍历整个 data_dir，覆盖更全面，恢复时也更简单（无需逐个还原项目）。
///
/// ## 返回写入的文件总数（不含目录条目）。
///
/// `db_snapshot` 为 [`snapshot_database`] 产出的快照路径；zip 内条目名仍是
/// `vada.db`，只有数据来源换成快照，从而保证备份包含 WAL 中已提交的数据。
fn write_backup_contents<W: Write + std::io::Seek>(
    zip: &mut ZipWriter<W>,
    data_dir: &Path,
    db_snapshot: Option<&Path>,
) -> CmdResult<usize> {
    let mut total_files = 0usize;
    let mut all_files = Vec::new();
    collect_files(data_dir, data_dir, &mut all_files)?;
    let live_db = data_dir.join("vada.db");
    for f in &all_files {
        // 计算相对路径：data_dir 下的相对路径（统一正斜杠）
        let rel = f.strip_prefix(data_dir).unwrap_or(f);
        let zip_name = rel.to_string_lossy().replace('\\', "/");
        // 数据库文件优先使用快照源，但 zip 内名字保持 vada.db
        let source = match db_snapshot {
            Some(snap) if f == &live_db => snap,
            _ => f.as_path(),
        };
        write_zip_file(zip, source, &zip_name)?;
        total_files += 1;
    }
    Ok(total_files)
}

/// 列出指定目录中的备份 ZIP
///
/// 按创建时间倒序（最新在前）。
///
/// v2.12.0 过滤规则（T-3030）：
/// - 仅识别 `vada.YYYYMMDDHHMMSS.zip` 格式（精确 12 位时间戳 + `.zip`）
/// - 排除 `vada-cli*` 等以 `vada.` 开头但不是备份的 zip（如 vada-cli 的 release 包）
/// - 旧格式 `vada-backup-*.zip` 不再列出（升级前用户仍可在文件管理器中看到）
pub fn list_backups(target_dir: &Path) -> CmdResult<Vec<BackupInfo>> {
    if !target_dir.exists() {
        return Ok(Vec::new());
    }
    let mut entries: Vec<(PathBuf, u64, time::OffsetDateTime)> = Vec::new();
    for entry in std::fs::read_dir(target_dir)? {
        let entry = entry?;
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        if path.extension().and_then(|s| s.to_str()) != Some("zip") {
            continue;
        }
        // v2.12.0：严格匹配 vada.YYYYMMDDHHMMSS.zip 格式（12 位时间戳）
        if !is_valid_backup_filename(&path) {
            continue;
        }
        let meta = entry.metadata()?;
        let modified = match meta.modified() {
            Ok(t) => time::OffsetDateTime::from(t),
            Err(_) => continue,
        };
        entries.push((path, meta.len(), modified));
    }

    entries.sort_by(|a, b| {
        // 主排序：mtime 倒序（最新在前）
        // 次排序：文件名字典序倒序（mtime 相同时用文件名时间戳，20260708 > 20260101）
        b.2.cmp(&a.2)
            .then_with(|| b.0.file_name().cmp(&a.0.file_name()))
    });

    let result = entries
        .into_iter()
        .map(|(path, size, modified)| BackupInfo {
            file_name: path
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: path.to_string_lossy().to_string(),
            size_bytes: size,
            created_at: iso_from_offset(modified),
        })
        .collect();

    Ok(result)
}

/// v2.12.0 备份文件名格式校验
///
/// 合法的备份文件名为 `vada.YYYYMMDDHHMM.zip`：
/// - 前缀 `vada.`（5 字符）
/// - 12 位数字（年月日 8 位 + 时分 4 位）
/// - 后缀 `.zip`（4 字符）
///
/// 总长恰好 21 字符。
///
/// 同时排除 `vada-cli*` / `vada-backup-*` 等非备份的 zip。
fn is_valid_backup_filename(path: &Path) -> bool {
    let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
        return false;
    };
    // 必须是 "vada." + 12 位数字 + ".zip"，总长 21
    if name.len() != 21 {
        return false;
    }
    if !name.starts_with("vada.") || !name.ends_with(".zip") {
        return false;
    }
    let mid = &name[5..17]; // "vada.".len() = 5, 21 - 4 = 17
    mid.chars().all(|c| c.is_ascii_digit())
}

fn iso_from_offset(t: time::OffsetDateTime) -> String {
    let d = t.date();
    let tm = t.time();
    let off = t.offset();
    let whole = off.whole_seconds();
    let sign = if whole < 0 { '-' } else { '+' };
    let abs = whole.unsigned_abs();
    let oh = abs / 3600;
    let om = (abs % 3600) / 60;
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}{}{:02}:{:02}",
        d.year(),
        d.month() as u8,
        d.day(),
        tm.hour(),
        tm.minute(),
        tm.second(),
        sign,
        oh,
        om
    )
}

/// T-3030 / v2.12.0：从 zip 解压备份到目标目录
///
/// ## 行为
/// - `target_dir` 不存在则自动创建
/// - 跳过目录条目（zip 中以 `/` 结尾的条目）
/// - 跳过 macOS / Windows 系统隐藏文件
/// - 防 zip slip：拒绝任何 entry 名含 `..` 或绝对路径前缀
/// - 校验 zip 根目录必须包含 `vada.db`，否则返回错误（防错选其他 zip）
///
/// ## 副作用
/// - 在 `target_dir` 中写入所有合法文件
/// - 不删除 `target_dir` 中已存在的文件
///
/// ## 返回
/// - [`RestoreResult`] 含解压文件数 / 耗时 / 目标目录
pub fn extract_backup(zip_path: &Path, target_dir: &Path) -> CmdResult<RestoreResult> {
    let start = Instant::now();
    if !zip_path.is_file() {
        return Err(AppError::Invalid(format!(
            "备份文件不存在: {}",
            zip_path.display()
        )));
    }

    // 1. 打开 zip
    let file = File::open(zip_path)?;
    let mut archive = ZipArchive::new(file)?;

    // 2. 校验：必须含 vada.db（防错选其他 zip）
    let has_db = (0..archive.len()).any(|i| {
        archive
            .by_index(i)
            .ok()
            .map(|e| e.name() == "vada.db")
            .unwrap_or(false)
    });
    if !has_db {
        return Err(AppError::Invalid(
            "备份 zip 中缺少 vada.db，可能不是 Vada 备份文件".into(),
        ));
    }

    // 3. 创建目标目录
    fs::create_dir_all(target_dir)?;

    // 4. 解压所有文件
    let mut extracted: usize = 0;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i)?;
        let name = entry.name().to_string();

        // 跳过目录条目
        if name.ends_with('/') {
            continue;
        }

        // 防 zip slip：必须先做（隐藏文件检查会用 starts_with('.')，会误伤 `..`）
        // entry 路径若包含 `..` 分量（跨目录逃逸）或绝对路径前缀，拒收
        if name.split(['/', '\\']).any(|seg| seg == "..") {
            return Err(AppError::Invalid(format!(
                "备份 zip 含非法路径（zip slip）: {name}"
            )));
        }
        if name.starts_with('/') || name.starts_with('\\') {
            return Err(AppError::Invalid(format!(
                "备份 zip 含绝对路径: {name}"
            )));
        }
        // Windows 盘符路径（如 C:\... 或 C:/...）
        if name.len() >= 2
            && name.as_bytes()[0].is_ascii_alphabetic()
            && (name.as_bytes()[1] == b':' as u8)
        {
            return Err(AppError::Invalid(format!(
                "备份 zip 含 Windows 盘符路径: {name}"
            )));
        }

        // 跳过系统隐藏文件（仅在 zip slip 校验通过后）
        if name.starts_with('.')
            || name == "Thumbs.db"
            || name == "Desktop.ini"
            || name.contains("/.DS_Store")
            || name.contains("/Thumbs.db")
        {
            continue;
        }

        // 额外用 zip crate 的 enclosed_name 兜底校验
        let safe_path = match entry.enclosed_name() {
            Some(p) => p.to_path_buf(),
            None => {
                return Err(AppError::Invalid(format!(
                    "备份 zip 含非法路径: {name}"
                )));
            }
        };
        let out_path = target_dir.join(&safe_path);

        // 创建父目录
        if let Some(parent) = out_path.parent() {
            fs::create_dir_all(parent)?;
        }

        // 写入
        let mut out = File::create(&out_path)?;
        std::io::copy(&mut entry, &mut out)?;
        extracted += 1;
    }

    Ok(RestoreResult {
        extracted_files: extracted,
        duration_ms: start.elapsed().as_millis() as u64,
        target_dir: target_dir.to_string_lossy().to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;
    use tempfile::tempdir;

    /// 固定 now → 2026-07-08 14:30:45
    fn fixed_now() -> time::OffsetDateTime {
        use time::Month;
        time::OffsetDateTime::new_in_offset(
            time::Date::from_calendar_date(2026, Month::July, 8).unwrap(),
            time::Time::from_hms(14, 30, 45).unwrap(),
            time::UtcOffset::from_whole_seconds(8 * 3600).unwrap(),
        )
    }

    fn write_file(p: &Path, content: &[u8]) {
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, content).unwrap();
    }

    fn unzip_list(zip_path: &Path) -> Vec<String> {
        let f = std::fs::File::open(zip_path).unwrap();
        let mut zip = zip::ZipArchive::new(f).unwrap();
        (0..zip.len())
            .map(|i| zip.by_index(i).unwrap().name().to_string())
            .collect()
    }

    fn unzip_read(zip_path: &Path, name: &str) -> Vec<u8> {
        let f = std::fs::File::open(zip_path).unwrap();
        let mut zip = zip::ZipArchive::new(f).unwrap();
        let mut entry = zip.by_name(name).unwrap();
        let mut buf = Vec::new();
        entry.read_to_end(&mut buf).unwrap();
        buf
    }

    #[test]
    fn backup_filename_format() {
        // T-3030 / v2.12.0：文件名 `vada.YYYYMMDDHHMM.zip`
        // 例子：`vada.202607081430.zip`（14:30）
        let now = fixed_now();
        assert_eq!(backup_file_name(&now), "vada.202607081430.zip");
    }

    #[test]
    fn create_backup_empty_data_dir_creates_only_zip() {
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        let result = create_backup(data.path(), target.path(), &fixed_now()).unwrap();
        assert!(result.zip_path.ends_with("vada.202607081430.zip"));
        assert_eq!(result.total_files, 0); // 没有 vada.db
        assert!(result.total_bytes > 0);
        assert!(Path::new(&result.zip_path).exists());

        // 空 ZIP 也应该创建成功
        let names = unzip_list(Path::new(&result.zip_path));
        assert!(names.is_empty());
    }

    #[test]
    fn create_backup_includes_db_and_subdirs() {
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();

        // 写 vada.db
        write_file(&data.path().join("vada.db"), b"fake sqlite header");

        // T-3031 / v2.12.1：备份整个 data_dir，不再区分 projects/ 与其他子目录
        // 写一些项目子目录（直接放 data_dir 下）
        let p1 = data.path().join("海绵项目");
        write_file(&p1.join("资料").join("图纸.pdf"), b"%PDF-1.4 fake");
        write_file(&p1.join("notes.md"), "# 项目笔记".as_bytes());

        let p2 = data.path().join("绿建项目");
        write_file(&p2.join("报告.docx"), b"docx content");

        let result = create_backup(data.path(), target.path(), &fixed_now()).unwrap();

        assert!(result.zip_path.ends_with("vada.202607081430.zip"));
        assert_eq!(result.total_files, 1 + 3); // vada.db + 3 个项目文件

        // 校验 ZIP 内容
        let names = unzip_list(Path::new(&result.zip_path));
        assert!(names.contains(&"vada.db".to_string()));
        // T-3031 / v2.12.1：现在 zip 内的路径是 data_dir 下的相对路径（不再有 projects/ 前缀）
        assert!(names.contains(&"海绵项目/notes.md".to_string()));
        assert!(names.contains(&"海绵项目/资料/图纸.pdf".to_string()));
        assert!(names.contains(&"绿建项目/报告.docx".to_string()));

        // 校验内容
        assert_eq!(unzip_read(Path::new(&result.zip_path), "vada.db"), b"fake sqlite header");
        assert_eq!(
            unzip_read(Path::new(&result.zip_path), "海绵项目/notes.md"),
            "# 项目笔记".as_bytes()
        );
    }

    #[test]
    fn create_backup_includes_avatars_reports_ai_skill() {
        // T-3031 / v2.12.1：除 vada.db 之外，必须包含 avatars/ reports/ ai/ skill/ soul/ 等
        // 旧版只备份 projects/ 时会漏掉这些
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        write_file(&data.path().join("vada.db"), b"db");
        write_file(&data.path().join("avatars").join("avatar.png"), b"png-bytes");
        write_file(&data.path().join("reports").join("weekly.md"), b"# weekly");
        write_file(&data.path().join("ai").join("cache.json"), b"{}");
        write_file(&data.path().join("skill").join("todo.md"), b"# skill");
        write_file(&data.path().join("soul").join("self.md"), b"# soul");

        let result = create_backup(data.path(), target.path(), &fixed_now()).unwrap();

        let names = unzip_list(Path::new(&result.zip_path));
        assert!(names.contains(&"vada.db".to_string()));
        assert!(names.contains(&"avatars/avatar.png".to_string()));
        assert!(names.contains(&"reports/weekly.md".to_string()));
        assert!(names.contains(&"ai/cache.json".to_string()));
        assert!(names.contains(&"skill/todo.md".to_string()));
        assert!(names.contains(&"soul/self.md".to_string()));
    }

    #[test]
    fn create_backup_snapshots_wal_committed_data() {
        // v2.30.8：WAL 模式下「已提交但未 checkpoint」的数据必须进备份，
        // 否则恢复会丢最近写入（旧实现只拷贝 vada.db 主文件）。
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        let db_path = data.path().join("vada.db");

        // 保持连接存活 → 事务只落在 vada.db-wal，不 checkpoint 到主文件
        let conn = rusqlite::Connection::open(&db_path).unwrap();
        conn.pragma_update(None, "journal_mode", "WAL").unwrap();
        conn.execute_batch("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT);")
            .unwrap();
        conn.execute("INSERT INTO t (v) VALUES ('after-wal')", [])
            .unwrap();

        let result = create_backup(data.path(), target.path(), &fixed_now()).unwrap();
        let zip_path = Path::new(&result.zip_path);

        // 解出 zip 内的 vada.db，打开后必须能读到刚才提交的行
        let restored_dir = tempdir().unwrap();
        let restored_db = restored_dir.path().join("vada.db");
        std::fs::write(&restored_db, unzip_read(zip_path, "vada.db")).unwrap();
        let restored = rusqlite::Connection::open(&restored_db).unwrap();
        let count: i64 = restored
            .query_row("SELECT COUNT(*) FROM t WHERE v = 'after-wal'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 1, "备份必须包含 WAL 中已提交的数据");

        // 快照临时文件必须被清理
        assert!(!data.path().join(".vada_backup_snapshot.db").exists());
        drop(conn);
    }

    #[test]
    fn create_backup_skips_lock_and_temp_files() {
        // T-3031 / v2.12.1：必须跳过 SQLite 锁文件和临时目录
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        write_file(&data.path().join("vada.db"), b"db");
        // 锁文件
        write_file(&data.path().join("vada.db-journal"), b"j");
        write_file(&data.path().join("vada.db-wal"), b"w");
        write_file(&data.path().join("vada.db-shm"), b"s");
        // 临时目录
        write_file(
            &data.path().join(".restore_tmp_20260723").join("inside.txt"),
            b"tmp",
        );
        write_file(
            &data.path().join(".migrating_tmp_x").join("inside.txt"),
            b"tmp",
        );
        // vada.zip（历史备份自身）
        write_file(&data.path().join("vada.202607081200.zip"), b"old-backup");
        // 合法文件
        write_file(&data.path().join("notes.md"), b"keep");

        let result = create_backup(data.path(), target.path(), &fixed_now()).unwrap();
        let names = unzip_list(Path::new(&result.zip_path));
        // 锁文件 / 临时 / 旧备份 zip 都不应出现
        assert!(!names.iter().any(|n| n.contains("db-journal")));
        assert!(!names.iter().any(|n| n.contains("db-wal")));
        assert!(!names.iter().any(|n| n.contains("db-shm")));
        assert!(!names.iter().any(|n| n.contains("restore_tmp")));
        assert!(!names.iter().any(|n| n.contains("migrating_tmp")));
        assert!(!names.iter().any(|n| n.ends_with(".zip")));
        // 合法文件保留
        assert!(names.contains(&"vada.db".to_string()));
        assert!(names.contains(&"notes.md".to_string()));
    }

    #[test]
    fn create_backup_skips_hidden_and_thumbs() {
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        write_file(&data.path().join("vada.db"), b"x");
        let p = data.path().join("项目");
        write_file(&p.join("正常.txt"), b"keep");
        write_file(&p.join(".DS_Store"), b"skip mac");
        write_file(&p.join("Thumbs.db"), b"skip win");

        let result = create_backup(data.path(), target.path(), &fixed_now()).unwrap();
        let names = unzip_list(Path::new(&result.zip_path));
        assert!(names.contains(&"项目/正常.txt".to_string()));
        assert!(!names.iter().any(|n| n.contains(".DS_Store")));
        assert!(!names.iter().any(|n| n.contains("Thumbs.db")));
    }

    #[test]
    fn create_backup_skips_logs_dir() {
        // T-3126：数据目录顶层 logs/ 不进入备份（日志体积大、无恢复价值）；
        // 但用户项目内同名的 logs/ 目录必须保留
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        write_file(&data.path().join("vada.db"), b"x");
        write_file(
            &data.path().join("logs").join("vada.log.2026-11-26"),
            &vec![b'x'; 4096],
        );
        write_file(&data.path().join("项目").join("logs").join("keep.txt"), b"keep");

        create_backup(data.path(), target.path(), &fixed_now()).unwrap();
        let names = unzip_list(&target.path().join("vada.202607081430.zip"));

        assert!(!names.iter().any(|n| n.starts_with("logs/")), "顶层 logs/ 必须被跳过");
        assert!(names.contains(&"项目/logs/keep.txt".to_string()), "项目内 logs/ 必须保留");
    }

    #[test]
    fn create_backup_creates_target_dir_if_missing() {
        let data = tempdir().unwrap();
        let target_root = tempdir().unwrap();
        let target = target_root.path().join("sub").join("deep");
        assert!(!target.exists());

        write_file(&data.path().join("vada.db"), b"x");
        let result = create_backup(data.path(), &target, &fixed_now()).unwrap();
        assert!(target.exists());
        assert!(Path::new(&result.zip_path).exists());
    }

    // =================================================================
    // T-3030 / v2.12.0：create_backup_to_path（用户指定完整 zip 路径）
    // =================================================================

    #[test]
    fn create_backup_to_path_uses_provided_path() {
        let data = tempdir().unwrap();
        let out_root = tempdir().unwrap();
        // 用户指定的完整 zip 路径（不带自动时间戳）
        let zip_path = out_root.path().join("my-backup.zip");
        write_file(&data.path().join("vada.db"), b"db content");
        write_file(&data.path().join("a.txt"), b"a");

        let result = create_backup_to_path(data.path(), &zip_path).unwrap();

        // 文件名 = 用户提供的，不带时间戳
        assert_eq!(result.zip_path, zip_path.to_string_lossy().to_string());
        assert!(zip_path.exists());
        // 内容 = vada.db + 1 个普通文件
        assert_eq!(result.total_files, 2);
    }

    #[test]
    fn create_backup_to_path_creates_parent_dir() {
        let data = tempdir().unwrap();
        let out_root = tempdir().unwrap();
        // 父目录不存在
        let parent = out_root.path().join("nested").join("sub");
        let zip_path = parent.join("backup.zip");
        assert!(!parent.exists());

        write_file(&data.path().join("vada.db"), b"x");
        let result = create_backup_to_path(data.path(), &zip_path).unwrap();
        assert!(parent.is_dir());
        assert!(zip_path.exists());
        assert_eq!(result.total_files, 1);
    }

    #[test]
    fn list_backups_returns_empty_when_no_dir() {
        let root = tempdir().unwrap();
        let non_exist = root.path().join("missing");
        let result = list_backups(&non_exist).unwrap();
        assert!(result.is_empty());
    }

    #[test]
    fn list_backups_filters_and_sorts() {
        let target = tempdir().unwrap();
        // T-3030 / v2.12.0：使用新格式 `vada.YYYYMMDDHHMM.zip`（21 字符）
        write_file(&target.path().join("vada.202601010000.zip"), b"old");
        write_file(&target.path().join("vada.202607081200.zip"), b"new");
        // 干扰文件
        write_file(&target.path().join("random.txt"), b"not a backup");
        // 旧格式不再被识别
        write_file(
            &target.path().join("vada-backup-20260101-000000.zip"),
            b"legacy",
        );
        // 非 12 位时间戳（vada-cli 类）
        write_file(&target.path().join("vada.cli.1.zip"), b"not a backup");
        write_file(&target.path().join("vada.zip"), b"no timestamp");

        let result = list_backups(target.path()).unwrap();
        assert_eq!(result.len(), 2, "只识别 2 个新格式备份");
        // 最新在前
        assert!(result[0].file_name.contains("20260708"));
        assert!(result[1].file_name.contains("20260101"));
        // 干扰文件全部被过滤
        assert!(!result.iter().any(|b| b.file_name == "random.txt"));
        assert!(!result.iter().any(|b| b.file_name == "vada.zip"));
        assert!(!result.iter().any(|b| b.file_name == "vada.cli.1.zip"));
        assert!(!result.iter().any(|b| b.file_name.starts_with("vada-backup-")));
    }

    // =================================================================
    // T-3030 / v2.12.0：extract_backup 恢复功能
    // =================================================================

    #[test]
    fn extract_backup_creates_target_dir_if_missing() {
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        write_file(&data.path().join("vada.db"), b"x");

        // 生成备份（T-3031 / v2.12.1：3 参数）
        let zip = create_backup(data.path(), target.path(), &fixed_now()).unwrap();
        let zip_path = PathBuf::from(&zip.zip_path);

        // 目标目录不存在
        let restore_root = tempdir().unwrap();
        let out_dir = restore_root.path().join("not_exists").join("deep");
        assert!(!out_dir.exists());

        let result = extract_backup(&zip_path, &out_dir).unwrap();
        assert!(out_dir.is_dir());
        assert_eq!(result.extracted_files, 1);
    }

    #[test]
    fn extract_backup_restores_db_and_subdirs() {
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        write_file(&data.path().join("vada.db"), b"sqlite content");

        // T-3031 / v2.12.1：整个 data_dir，zip 内路径不再有 projects/ 前缀
        let p1 = data.path().join("project-a");
        write_file(&p1.join("doc.md"), b"project A doc");
        write_file(&p1.join("sub").join("image.png"), b"fake png");

        // 备份
        let zip = create_backup(data.path(), target.path(), &fixed_now()).unwrap();
        let zip_path = PathBuf::from(&zip.zip_path);

        // 恢复到新位置
        let restore_root = tempdir().unwrap();
        let out_dir = restore_root.path().join("restored");
        let result = extract_backup(&zip_path, &out_dir).unwrap();

        assert_eq!(result.extracted_files, 3); // vada.db + 2 项目文件
        assert_eq!(
            std::fs::read_to_string(out_dir.join("vada.db")).unwrap(),
            "sqlite content"
        );
        // T-3031：直接是 project-a/（不是 projects/project-a/）
        assert_eq!(
            std::fs::read_to_string(out_dir.join("project-a").join("doc.md")).unwrap(),
            "project A doc"
        );
        assert_eq!(
            std::fs::read_to_string(
                out_dir
                    .join("project-a")
                    .join("sub")
                    .join("image.png")
            )
            .unwrap(),
            "fake png"
        );
    }

    #[test]
    fn extract_backup_rejects_zip_without_db() {
        // 构造一个不含 vada.db 的 zip
        let target = tempdir().unwrap();
        let zip_path = target.path().join("fake.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            zip.start_file("hello.txt", zip::write::SimpleFileOptions::default())
                .unwrap();
            use std::io::Write;
            zip.write_all(b"hi").unwrap();
            zip.finish().unwrap();
        }

        let restore_root = tempdir().unwrap();
        let r = extract_backup(&zip_path, restore_root.path());
        assert!(r.is_err(), "缺少 vada.db 的 zip 必须被拒绝");
    }

    #[test]
    fn extract_backup_rejects_nonexistent_zip() {
        let tmp = tempdir().unwrap();
        let r = extract_backup(&tmp.path().join("nope.zip"), tmp.path());
        assert!(r.is_err());
    }

    #[test]
    fn extract_backup_blocks_zip_slip() {
        // 构造一个含 `../escape.txt` 的恶意 zip
        let target = tempdir().unwrap();
        let zip_path = target.path().join("malicious.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            // 先写 vada.db（必须，否则前面的校验会先拒绝）
            zip.start_file("vada.db", zip::write::SimpleFileOptions::default())
                .unwrap();
            use std::io::Write;
            zip.write_all(b"db").unwrap();
            // 再写恶意 entry
            zip.start_file("../escape.txt", zip::write::SimpleFileOptions::default())
                .unwrap();
            zip.write_all(b"escaped").unwrap();
            zip.finish().unwrap();
        }

        let restore_root = tempdir().unwrap();
        let r = extract_backup(&zip_path, restore_root.path());
        // 应该被 `enclosed_name()` 拒绝
        assert!(r.is_err(), "zip slip 攻击必须被拒绝");
        // 确认 escape.txt 没有写到外面
        assert!(!restore_root.path().join("../escape.txt").exists());
        assert!(!restore_root.path().parent().unwrap().join("escape.txt").exists());
    }

    #[test]
    fn is_valid_backup_filename_accepts_new_format() {
        let good = PathBuf::from("vada.202607081430.zip");
        assert!(is_valid_backup_filename(&good));
        let good2 = PathBuf::from("/any/path/vada.202601010000.zip");
        assert!(is_valid_backup_filename(&good2));
        // 用户的实际例子
        let good3 = PathBuf::from("vada.202607231416.zip");
        assert!(is_valid_backup_filename(&good3));
    }

    #[test]
    fn is_valid_backup_filename_rejects_legacy_and_others() {
        // 旧格式不再被识别
        assert!(!is_valid_backup_filename(&PathBuf::from(
            "vada-backup-20260708-143045.zip"
        )));
        // 时间戳非数字
        assert!(!is_valid_backup_filename(&PathBuf::from(
            "vada.2026070A1430.zip"
        )));
        // 时间戳位数不对（14 位含秒）
        assert!(!is_valid_backup_filename(&PathBuf::from(
            "vada.20260708143045.zip"
        )));
        // 时间戳位数不对（8 位）
        assert!(!is_valid_backup_filename(&PathBuf::from("vada.20260708.zip")));
        // vada-cli 系列
        assert!(!is_valid_backup_filename(&PathBuf::from("vada.zip")));
        assert!(!is_valid_backup_filename(&PathBuf::from("vada.cli.zip")));
        // 随机
        assert!(!is_valid_backup_filename(&PathBuf::from("random.zip")));
        // 大小写
        assert!(!is_valid_backup_filename(&PathBuf::from(
            "VADA.202607081430.zip"
        )));
    }
}
