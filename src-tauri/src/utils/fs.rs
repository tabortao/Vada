//! 文件系统工具（T-3030 / v2.12.0）
//!
//! 提供可复用的目录/文件操作函数：
//! - [`copy_dir_all`]：递归复制目录（用于数据目录迁移）
//! - [`copy_file_with_parent`]：复制单个文件并按需创建父目录
//!
//! 与 [`crate::backup::zipper::collect_files`] 保持一致的隐藏文件过滤规则
//! （跳过 `.DS_Store` / `Thumbs.db` / `Desktop.ini` / `.` 开头文件）。

use std::fs;
use std::io;
use std::path::Path;

/// 递归复制 src → dst，返回成功复制的文件数
///
/// ## 行为
/// - `src` 必须存在且为目录，否则返回 [`io::ErrorKind::InvalidInput`]
/// - `dst` 不存在则自动创建；存在但不是目录时返回 [`io::ErrorKind::AlreadyExists`]
/// - 跳过 macOS / Windows 系统隐藏文件（与 zipper 保持一致）
/// - 失败时**不自动回滚**：调用方应先用临时目录中转，成功后再 rename
///
/// ## 副作用
/// - 创建 `dst` 及所有必要的父目录
/// - 写入所有非隐藏文件
/// - 不删除 `dst` 中已存在的文件（只新增/覆盖）
///
/// ## 返回值
/// 成功复制的文件数（含子目录中的文件）
pub fn copy_dir_all(src: &Path, dst: &Path) -> io::Result<u64> {
    if !src.is_dir() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            format!("源路径不是目录: {}", src.display()),
        ));
    }
    fs::create_dir_all(dst)?;
    let mut count: u64 = 0;
    copy_dir_all_inner(src, dst, &mut count)?;
    Ok(count)
}

fn copy_dir_all_inner(src: &Path, dst: &Path, count: &mut u64) -> io::Result<()> {
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let file_type = entry.file_type()?;
        let name = entry.file_name();
        let name_str = name.to_string_lossy();

        // 跳过 macOS / Windows 系统隐藏文件
        if name_str.starts_with('.')
            || name_str == "Thumbs.db"
            || name_str == "Desktop.ini"
        {
            continue;
        }

        let src_path = entry.path();
        let dst_path = dst.join(&name);

        if file_type.is_dir() {
            fs::create_dir_all(&dst_path)?;
            copy_dir_all_inner(&src_path, &dst_path, count)?;
        } else if file_type.is_file() {
            fs::copy(&src_path, &dst_path)?;
            *count += 1;
        }
    }
    Ok(())
}

/// 复制单个文件，dst 的父目录不存在时自动创建
///
/// - `src` 必须存在且为文件
/// - 父目录会被 [`fs::create_dir_all`] 递归创建
///
/// 当前 v2.12.0 未在 commands 中使用，保留为通用工具供后续模块调用
#[allow(dead_code)]
pub fn copy_file_with_parent(src: &Path, dst: &Path) -> io::Result<()> {
    if !src.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            format!("源路径不是文件: {}", src.display()),
        ));
    }
    if let Some(parent) = dst.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)?;
        }
    }
    fs::copy(src, dst)?;
    Ok(())
}

/// T-3032 / v2.12.2：递归复制 src → dst，**跳过** dst 中已存在的文件
///
/// ## 与 [`copy_dir_all`] 的差异
/// - `copy_dir_all` 总是覆盖目标文件
/// - `copy_dir_all_skip_existing` 跳过目标中已存在的文件（保留用户后续新增）
///
/// ## 用途
/// 备份恢复时合并 `${data_dir}/.restore_tmp_xxx` 到 `${data_dir}`：
/// 备份中已存在的项目不会覆盖用户后续新增的内容（避免恢复清空新增任务）。
pub fn copy_dir_all_skip_existing(src: &Path, dst: &Path) -> io::Result<u64> {
    if !src.is_dir() {
        return Ok(0);
    }
    fs::create_dir_all(dst)?;
    let mut count: u64 = 0;
    copy_dir_all_skip_existing_inner(src, dst, &mut count)?;
    Ok(count)
}

fn copy_dir_all_skip_existing_inner(
    src: &Path,
    dst: &Path,
    count: &mut u64,
) -> io::Result<()> {
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let name = entry.file_name();
        let name_str = name.to_string_lossy();

        // 跳过 macOS / Windows 系统隐藏文件
        if name_str.starts_with('.')
            || name_str == "Thumbs.db"
            || name_str == "Desktop.ini"
        {
            continue;
        }

        let src_path = entry.path();
        let dst_path = dst.join(&name);
        let file_type = entry.file_type()?;

        if file_type.is_dir() {
            fs::create_dir_all(&dst_path)?;
            copy_dir_all_skip_existing_inner(&src_path, &dst_path, count)?;
        } else if file_type.is_file() {
            // 跳过已存在的文件（保留用户后续新增）
            if !dst_path.exists() {
                fs::copy(&src_path, &dst_path)?;
                *count += 1;
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn write_file(p: &Path, content: &[u8]) {
        if let Some(parent) = p.parent() {
            std::fs::create_dir_all(parent).unwrap();
        }
        std::fs::write(p, content).unwrap();
    }

    #[test]
    fn copy_dir_all_copies_recursive() {
        let src = tempdir().unwrap();
        let dst = tempdir().unwrap();

        // 构造嵌套目录
        write_file(&src.path().join("a.txt"), b"file a");
        write_file(&src.path().join("sub").join("b.txt"), b"file b");
        write_file(
            &src.path().join("sub").join("deep").join("c.md"),
            b"file c",
        );

        let dst_root = dst.path().join("out");
        let count = copy_dir_all(src.path(), &dst_root).unwrap();

        assert_eq!(count, 3, "应复制 3 个文件");
        assert_eq!(
            std::fs::read_to_string(dst_root.join("a.txt")).unwrap(),
            "file a"
        );
        assert_eq!(
            std::fs::read_to_string(dst_root.join("sub").join("b.txt")).unwrap(),
            "file b"
        );
        assert_eq!(
            std::fs::read_to_string(dst_root.join("sub").join("deep").join("c.md")).unwrap(),
            "file c"
        );
    }

    #[test]
    fn copy_dir_all_skips_hidden() {
        let src = tempdir().unwrap();
        let dst = tempdir().unwrap();

        write_file(&src.path().join("normal.txt"), b"keep");
        write_file(&src.path().join(".DS_Store"), b"skip mac");
        write_file(&src.path().join("Thumbs.db"), b"skip win");
        write_file(&src.path().join("Desktop.ini"), b"skip win");
        write_file(&src.path().join(".hidden"), b"skip dot");
        // 嵌套目录中也要跳过
        write_file(&src.path().join("sub").join(".gitignore"), b"skip");

        let dst_root = dst.path().join("out");
        let count = copy_dir_all(src.path(), &dst_root).unwrap();

        assert_eq!(count, 1, "只复制 normal.txt");
        assert!(dst_root.join("normal.txt").exists());
        assert!(!dst_root.join(".DS_Store").exists());
        assert!(!dst_root.join("Thumbs.db").exists());
        assert!(!dst_root.join("Desktop.ini").exists());
        assert!(!dst_root.join(".hidden").exists());
        assert!(!dst_root.join("sub").join(".gitignore").exists());
    }

    #[test]
    fn copy_dir_all_creates_missing_dst() {
        let src = tempdir().unwrap();
        let dst = tempdir().unwrap();
        write_file(&src.path().join("a.txt"), b"x");

        let dst_root = dst.path().join("not_exists").join("deep");
        assert!(!dst_root.exists());

        copy_dir_all(src.path(), &dst_root).unwrap();
        assert!(dst_root.is_dir());
        assert!(dst_root.join("a.txt").exists());
    }

    #[test]
    fn copy_dir_all_rejects_non_dir_src() {
        let tmp = tempdir().unwrap();
        let file = tmp.path().join("notadir.txt");
        write_file(&file, b"x");

        let dst = tmp.path().join("out");
        let r = copy_dir_all(&file, &dst);
        assert!(r.is_err());
        assert_eq!(r.unwrap_err().kind(), io::ErrorKind::InvalidInput);
    }

    #[test]
    fn copy_dir_all_returns_file_count() {
        let src = tempdir().unwrap();
        let dst = tempdir().unwrap();

        // 0 个文件：仅目录
        copy_dir_all(src.path(), &dst.path().join("empty")).unwrap();

        write_file(&src.path().join("1"), b"");
        write_file(&src.path().join("2"), b"");
        write_file(&src.path().join("nested").join("3"), b"");
        write_file(&src.path().join("nested").join("deep").join("4"), b"");
        let count = copy_dir_all(src.path(), &dst.path().join("filled")).unwrap();
        assert_eq!(count, 4);
    }

    #[test]
    fn copy_file_with_parent_copies_to_deep_path() {
        let tmp = tempdir().unwrap();
        let src = tmp.path().join("src.txt");
        write_file(&src, b"hello");

        let dst = tmp.path().join("a").join("b").join("dest.txt");
        assert!(!dst.parent().unwrap().exists());

        copy_file_with_parent(&src, &dst).unwrap();
        assert_eq!(std::fs::read_to_string(&dst).unwrap(), "hello");
    }

    #[test]
    fn copy_file_with_parent_rejects_missing_src() {
        let tmp = tempdir().unwrap();
        let src = tmp.path().join("nope.txt");
        let dst = tmp.path().join("out.txt");
        let r = copy_file_with_parent(&src, &dst);
        assert!(r.is_err());
        assert_eq!(r.unwrap_err().kind(), io::ErrorKind::InvalidInput);
    }

    // =================================================================
    // T-3032 / v2.12.2：copy_dir_all_skip_existing
    // =================================================================

    #[test]
    fn copy_dir_all_skip_existing_preserves_dst() {
        let src = tempdir().unwrap();
        let dst = tempdir().unwrap();

        // 源中：1.txt=from_src, 2.txt=from_src
        write_file(&src.path().join("1.txt"), b"from_src");
        write_file(&src.path().join("2.txt"), b"from_src");

        // 目标中：1.txt=existing（不应被覆盖）
        write_file(&dst.path().join("1.txt"), b"existing");

        let count = copy_dir_all_skip_existing(src.path(), dst.path()).unwrap();
        assert_eq!(count, 1, "只复制 2.txt");
        assert_eq!(
            std::fs::read_to_string(dst.path().join("1.txt")).unwrap(),
            "existing"
        );
        assert_eq!(
            std::fs::read_to_string(dst.path().join("2.txt")).unwrap(),
            "from_src"
        );
    }

    #[test]
    fn copy_dir_all_skip_existing_recursive() {
        let src = tempdir().unwrap();
        let dst = tempdir().unwrap();

        write_file(&src.path().join("a").join("b.txt"), b"b");
        write_file(&src.path().join("a").join(".hidden"), b"skip");
        write_file(&src.path().join(".DS_Store"), b"skip");

        let count = copy_dir_all_skip_existing(src.path(), dst.path()).unwrap();
        assert_eq!(count, 1);
        assert!(dst.path().join("a").join("b.txt").exists());
        assert!(!dst.path().join("a").join(".hidden").exists());
        assert!(!dst.path().join(".DS_Store").exists());
    }

    #[test]
    fn copy_dir_all_skip_existing_handles_missing_src() {
        let tmp = tempdir().unwrap();
        let missing = tmp.path().join("nope");
        let dst = tmp.path().join("dst");
        let r = copy_dir_all_skip_existing(&missing, &dst);
        assert!(r.is_ok());
        assert_eq!(r.unwrap(), 0);
    }
}
