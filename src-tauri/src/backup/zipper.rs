//! 备份 ZIP 打包 / 解压
//!
//! 把数据目录下的 `vada.db` + 所有项目文件夹打成带时间戳的 ZIP。
//! 算法：
//!   1. 复制 `vada.db` 到 ZIP 根
//!   2. 遍历传入的项目文件夹列表，每个文件夹作为 ZIP 根下的子目录
//!   3. 跳过 `.tmp` / 系统隐藏文件
//!
//! V1.0 简化版：直接复制数据库文件（要求应用无活跃写入）。
//! 调度场景（T-1006）需升级为 `VACUUM INTO` 防止锁冲突。
//!
//! T-3030 / v2.12.0：新增 [`extract_backup`] 用于数据恢复；
//!                   文件名格式从 `vada-backup-YYYYMMDD-HHmmss.zip`
//!                   改为 `vada.YYYYMMDDHHMMSS.zip`（更紧凑）。

use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Instant;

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

/// 遍历目录，把所有常规文件路径收集到 `out`（递归）
fn collect_files(root: &Path, out: &mut Vec<PathBuf>) -> std::io::Result<()> {
    if !root.exists() {
        return Ok(());
    }
    for entry in std::fs::read_dir(root)? {
        let entry = entry?;
        let path = entry.path();
        let name = entry.file_name();
        let name = name.to_string_lossy();
        // 跳过 macOS / Windows 系统隐藏文件
        if name.starts_with('.') || name == "Thumbs.db" || name == "Desktop.ini" {
            continue;
        }
        if path.is_dir() {
            collect_files(&path, out)?;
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

/// 创建一键备份
///
/// 参数：
/// - `data_dir`：Vada 数据目录（含 `vada.db` 与各项目文件夹）
/// - `project_folders`：项目文件夹绝对路径列表（直接来自 `projects.folder_path`）
/// - `target_dir`：备份 ZIP 输出目录（不存在则创建）
/// - `now`：用于生成时间戳文件名（便于测试注入）
pub fn create_backup(
    data_dir: &Path,
    project_folders: &[PathBuf],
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

    // 写入 vada.db + 项目文件夹
    let total_files = write_backup_contents(&mut zip, data_dir, project_folders)?;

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
/// ## 用途
/// 前端通过 `@tauri-apps/plugin-dialog::save()` 拿到用户选定的完整路径后，
/// 直接传过来；后端按这个路径生成 ZIP。
pub fn create_backup_to_path(
    data_dir: &Path,
    project_folders: &[PathBuf],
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

    let total_files = write_backup_contents(&mut zip, data_dir, project_folders)?;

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

/// 写入 vada.db + 所有项目文件夹到 zip（共用内部逻辑）
///
/// 返回写入的文件总数（不含目录条目）。
fn write_backup_contents<W: Write + std::io::Seek>(
    zip: &mut ZipWriter<W>,
    data_dir: &Path,
    project_folders: &[PathBuf],
) -> CmdResult<usize> {
    let mut total_files = 0usize;

    // 1. 写入 vada.db
    let db_path = data_dir.join("vada.db");
    if db_path.exists() {
        write_zip_file(zip, &db_path, "vada.db")?;
        total_files += 1;
    }

    // 2. 写入每个项目文件夹（保留相对层级）
    for folder in project_folders {
        if !folder.exists() {
            continue;
        }
        let folder_name = match folder.file_name() {
            Some(n) => n.to_string_lossy().to_string(),
            None => continue,
        };
        let mut files = Vec::new();
        collect_files(folder, &mut files)?;
        for f in &files {
            // 计算相对路径：项目文件夹名/子路径
            let rel = f.strip_prefix(folder).unwrap_or(f);
            let zip_name = format!(
                "projects/{}/{}",
                folder_name,
                rel.to_string_lossy().replace('\\', "/")
            );
            // zip 名用正斜杠，避免 Windows 路径分隔符在 ZIP 标准下出错
            write_zip_file(zip, f, &zip_name)?;
            total_files += 1;
        }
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
        let result = create_backup(data.path(), &[], target.path(), &fixed_now()).unwrap();
        assert!(result.zip_path.ends_with("vada.202607081430.zip"));
        assert_eq!(result.total_files, 0); // 没有 vada.db
        assert!(result.total_bytes > 0);
        assert!(Path::new(&result.zip_path).exists());

        // 空 ZIP 也应该创建成功
        let names = unzip_list(Path::new(&result.zip_path));
        assert!(names.is_empty());
    }

    #[test]
    fn create_backup_includes_db_and_projects() {
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();

        // 写 vada.db
        write_file(&data.path().join("vada.db"), b"fake sqlite header");

        // 写项目文件夹（含嵌套 + 普通文件）
        let p1 = data.path().join("海绵项目");
        write_file(&p1.join("资料").join("图纸.pdf"), b"%PDF-1.4 fake");
        write_file(&p1.join("notes.md"), "# 项目笔记".as_bytes());

        let p2 = data.path().join("绿建项目");
        write_file(&p2.join("报告.docx"), b"docx content");

        let result = create_backup(
            data.path(),
            &[p1.clone(), p2.clone()],
            target.path(),
            &fixed_now(),
        )
        .unwrap();

        assert!(result.zip_path.ends_with("vada.202607081430.zip"));
        assert_eq!(result.total_files, 1 + 3); // vada.db + 3 个项目文件

        // 校验 ZIP 内容
        let names = unzip_list(Path::new(&result.zip_path));
        assert!(names.contains(&"vada.db".to_string()));
        // T-3030 / v2.12.0：用 ASCII 项目名以便在测试中校验（避免 byte literal 限制）
        assert!(names.contains(&"projects/海绵项目/notes.md".to_string()));
        assert!(names.contains(&"projects/海绵项目/资料/图纸.pdf".to_string()));
        assert!(names.contains(&"projects/绿建项目/报告.docx".to_string()));

        // 校验内容
        assert_eq!(unzip_read(Path::new(&result.zip_path), "vada.db"), b"fake sqlite header");
        assert_eq!(
            unzip_read(Path::new(&result.zip_path), "projects/海绵项目/notes.md"),
            "# 项目笔记".as_bytes()
        );
    }

    #[test]
    fn create_backup_skips_missing_project_folder() {
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        write_file(&data.path().join("vada.db"), b"x");

        let p_real = data.path().join("real-project");
        write_file(&p_real.join("a.txt"), b"a");
        let p_missing = data.path().join("not-exists");

        let result = create_backup(
            data.path(),
            &[p_real, p_missing],
            target.path(),
            &fixed_now(),
        )
        .unwrap();
        assert_eq!(result.total_files, 2); // vada.db + a.txt
        let names = unzip_list(Path::new(&result.zip_path));
        assert!(names.contains(&"projects/real-project/a.txt".to_string()));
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

        let result = create_backup(data.path(), &[p], target.path(), &fixed_now()).unwrap();
        let names = unzip_list(Path::new(&result.zip_path));
        assert!(names.contains(&"projects/项目/正常.txt".to_string()));
        assert!(!names.iter().any(|n| n.contains(".DS_Store")));
        assert!(!names.iter().any(|n| n.contains("Thumbs.db")));
    }

    #[test]
    fn create_backup_creates_target_dir_if_missing() {
        let data = tempdir().unwrap();
        let target_root = tempdir().unwrap();
        let target = target_root.path().join("sub").join("deep");
        assert!(!target.exists());

        write_file(&data.path().join("vada.db"), b"x");
        let result = create_backup(data.path(), &[], &target, &fixed_now()).unwrap();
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
        let p = data.path().join("p1");
        write_file(&p.join("a.txt"), b"a");

        let result =
            create_backup_to_path(data.path(), &[p], &zip_path).unwrap();

        // 文件名 = 用户提供的，不带时间戳
        assert_eq!(result.zip_path, zip_path.to_string_lossy().to_string());
        assert!(zip_path.exists());
        // 内容 = vada.db + 1 个项目文件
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
        let result =
            create_backup_to_path(data.path(), &[], &zip_path).unwrap();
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

        // 生成备份
        let zip = create_backup(data.path(), &[], target.path(), &fixed_now()).unwrap();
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
    fn extract_backup_restores_db_and_projects() {
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        write_file(&data.path().join("vada.db"), b"sqlite content");

        // T-3030：用 ASCII 文件名（避免 byte literal 限制）
        let p1 = data.path().join("project-a");
        write_file(&p1.join("doc.md"), b"project A doc");
        write_file(&p1.join("sub").join("image.png"), b"fake png");

        // 备份
        let zip = create_backup(data.path(), &[p1], target.path(), &fixed_now()).unwrap();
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
        assert_eq!(
            std::fs::read_to_string(
                out_dir.join("projects").join("project-a").join("doc.md")
            )
            .unwrap(),
            "project A doc"
        );
        assert_eq!(
            std::fs::read_to_string(
                out_dir
                    .join("projects")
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
