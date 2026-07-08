//! 备份 ZIP 打包
//!
//! 把数据目录下的 `vada.db` + 所有项目文件夹打成带时间戳的 ZIP。
//! 算法：
//!   1. 复制 `vada.db` 到 ZIP 根
//!   2. 遍历传入的项目文件夹列表，每个文件夹作为 ZIP 根下的子目录
//!   3. 跳过 `.tmp` / 系统隐藏文件
//!
//! V1.0 简化版：直接复制数据库文件（要求应用无活跃写入）。
//! 调度场景（T-1006）需升级为 `VACUUM INTO` 防止锁冲突。

use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Instant;

use serde::{Deserialize, Serialize};
use zip::write::SimpleFileOptions;
use zip::CompressionMethod;
use zip::ZipWriter;

use crate::utils::error::CmdResult;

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

/// 生成 ZIP 文件名（local time）
///
/// 格式：`vada-backup-YYYYMMDD-HHmmss.zip`
pub fn backup_file_name(now: &time::OffsetDateTime) -> String {
    let d = now.date();
    let t = now.time();
    format!(
        "vada-backup-{:04}{:02}{:02}-{:02}{:02}{:02}.zip",
        d.year(),
        d.month() as u8,
        d.day(),
        t.hour(),
        t.minute(),
        t.second()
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

    // 1. 写入 vada.db
    let db_path = data_dir.join("vada.db");
    let mut total_files = 0usize;
    if db_path.exists() {
        write_zip_file(&mut zip, &db_path, "vada.db")?;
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
            let zip_name = format!("projects/{}/{}", folder_name, rel.to_string_lossy().replace('\\', "/"));
            // zip 名用正斜杠，避免 Windows 路径分隔符在 ZIP 标准下出错
            write_zip_file(&mut zip, f, &zip_name)?;
            total_files += 1;
        }
    }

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

/// 列出指定目录中的备份 ZIP
///
/// 按创建时间倒序（最新在前）。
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
        if path
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| !n.starts_with("vada-backup-"))
            .unwrap_or(true)
        {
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
        let now = fixed_now();
        assert_eq!(backup_file_name(&now), "vada-backup-20260708-143045.zip");
    }

    #[test]
    fn create_backup_empty_data_dir_creates_only_zip() {
        let data = tempdir().unwrap();
        let target = tempdir().unwrap();
        let result = create_backup(data.path(), &[], target.path(), &fixed_now()).unwrap();
        assert!(result.zip_path.ends_with("vada-backup-20260708-143045.zip"));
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

        assert!(result.zip_path.ends_with("vada-backup-20260708-143045.zip"));
        assert_eq!(result.total_files, 1 + 3); // vada.db + 3 个项目文件

        // 校验 ZIP 内容
        let names = unzip_list(Path::new(&result.zip_path));
        assert!(names.contains(&"vada.db".to_string()));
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
        // 创建 2 个 vada-backup + 1 个不相关文件
        write_file(
            &target.path().join("vada-backup-20260101-000000.zip"),
            b"old",
        );
        write_file(
            &target.path().join("vada-backup-20260708-120000.zip"),
            b"new",
        );
        write_file(&target.path().join("random.txt"), b"not a backup");

        let result = list_backups(target.path()).unwrap();
        assert_eq!(result.len(), 2);
        // 最新在前（按 mtime 排序：newer 2026-07-08 > older 2026-01-01）
        assert!(result[0].file_name.contains("20260708"));
        assert!(result[1].file_name.contains("20260101"));
        // random.txt 被过滤
        assert!(!result.iter().any(|b| b.file_name == "random.txt"));
        // 字节数正确
        assert!(result.iter().all(|b| b.size_bytes == 3));
    }
}
