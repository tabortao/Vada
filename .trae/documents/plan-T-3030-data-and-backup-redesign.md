# 设置-数据与备份重新设计 — 收尾实施计划

> Task ID: **T-3030** | 计划版本: v2.12.0
> 实施日期: 2026-07-23
> 收尾日期: 2026-07-23
> 计划文件: `plan-T-3030-data-and-backup-redesign.md`（已存在，含完整设计）
> 关联文件: [DataBackupSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/DataBackupSection.tsx)、[BackupPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/backup/BackupPanel.tsx)、[src-tauri/src/commands/backup.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/backup.rs)、[src-tauri/src/commands/util.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/util.rs)、[src-tauri/src/commands/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs)、[src-tauri/src/backup/zipper.rs](file:///d:/Code/Rust/Vada/src-tauri/src/backup/zipper.rs)、[src-tauri/src/utils/fs.rs](file:///d:/Code/Rust/Vada/src-tauri/src/utils/fs.rs)

---

## 1. 目标与背景

### 1.1 用户需求（已确认）

- **① 数据备份**：点击「立即备份」→ 弹确认（"备份全部数据，包括聊天记录、设置、数据库等所有数据…"）→ 用户点「选择备份位置」→ 选保存路径 → 压缩为 `vada.YYYYMMDDHHMM.zip`
- **② 数据恢复**：点击「恢复备份」→ 弹 danger 确认（"恢复操作将使用备份数据覆盖当前所有应用数据…"）→ 用户点「选择备份文件」→ 选 zip → 恢复并自动重启
- **③ 修改数据目录**：点击修改目录图标 → 弹确认（"复制全部数据并自动重启"）→ 选新目录 → 复制并自动重启
- **④ 打开数据目录**：点击打开目录图标 → 调起 Windows 资源管理器打开 `%AppData%\Vada`

### 1.2 现状（截至 2026-07-23 18:20）

| 模块 | 状态 | 备注 |
|------|------|------|
| `src-tauri/src/utils/fs.rs` | ✅ 已完成 | `copy_dir_all` / `copy_file_with_parent` + 5 个单测 |
| `src-tauri/src/utils/mod.rs` | ✅ 已完成 | `pub mod fs;` |
| `src-tauri/src/backup/zipper.rs` | ✅ 已完成 | `extract_backup` + 改 `backup_file_name` 格式 + 改 `list_backups` 过滤 |
| `src-tauri/src/commands/backup.rs` | ✅ 已完成 | `backup_create` / `backup_create_to_path` / `backup_restore` / `backup_list` |
| `src-tauri/src/commands/settings.rs` | ✅ 已完成 | `data_dir_change` |
| `src-tauri/src/commands/util.rs` | ✅ 已完成 | `app_restart` |
| `src-tauri/src/lib.rs` | ✅ 已完成 | 3 个新命令在 `generate_handler!` 中已注册 |
| `src/types/backup.ts` | ✅ 已完成 | `RestoreResult` / `DataDirChangeResult` |
| `src/hooks/useBackup.ts` | ✅ 已完成 | `useRestoreBackup` / `useDataDirChange` / `useAppRestart` |
| `src/components/features/backup/BackupPanel.tsx` | ✅ 已完成 | 重写：每次备份让用户选保存位置 |
| `src/components/features/settings/DataBackupSection.tsx` | ✅ 已完成 | 3 Card 布局（数据目录 / 备份 / 恢复） |
| `src/components/features/backup/__tests__/BackupPanel.test.tsx` | ✅ 已完成 | 14 个测试 |
| `src/components/features/settings/__tests__/DataBackupSection.test.tsx` | ✅ 已完成 | 16 个测试 |
| `src/routes/Settings.tsx` | ✅ 已完成 | 简化调用（移除旧 props）|
| **版本号同步** | ❌ **待办** | tauri.conf.json + Cargo.toml 当前是 `2.11.13`，需升到 `2.12.0` |
| **docs/ChangeLog.md** | ❌ **待办** | 需新增 `## [2.12.0] - 2026-07-23` 段 |
| **docs/TASKS.md** | ❌ **待办** | 需新增 T-3030 任务卡 |
| **总验证** | ❌ **待办** | `cargo check` + `cargo test` + `pnpm tsc -b` + `pnpm test:run` + `pnpm build` |

### 1.3 收尾范围

仅剩 **TODO 6（文档 + 版本）+ TODO 7（总验证）** 共 2 步。

---

## 2. 实施步骤（收尾）

### TODO 6：文档 + 版本号同步

**目标**：将版本号从 `2.11.13` → `2.12.0`，按 Keep a Changelog 规范记录变更。

#### 步骤 6.1：更新 tauri.conf.json

**文件**：[src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json)
**改动**：把 `"version": "2.11.13"` 改为 `"version": "2.12.0"`

#### 步骤 6.2：更新 Cargo.toml

**文件**：[src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)
**改动**：把 `version = "2.11.13"` 改为 `version = "2.12.0"`

#### 步骤 6.3：更新 ChangeLog.md

**文件**：[docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)
**改动**：在 `## [2.11.13] - 2026-07-23` 之前插入 `## [2.12.0] - 2026-07-23` 段。

**模板**（参考 2.11.13 风格，使用 Keep a Changelog 中文规范）：

```markdown
## [2.12.0] - 2026-07-23

### 新增（Added）

- **设置 / 数据备份与恢复流程重构**（T-3030）：
  - **数据备份**：每次点击「立即备份」先弹全局 `useConfirm` 二次确认（提示「备份全部数据…感谢您的耐心等待」），用户点「选择备份位置」调 `@tauri-apps/plugin-dialog::save()` 选保存路径，ZIP 命名格式从 `vada-backup-YYYYMMDD-HHmmss.zip` 简化为 `vada.YYYYMMDDHHMM.zip`（local time，12 位时间戳）
  - **数据恢复**：设置页新增「数据恢复」Card，含「恢复备份」按钮（destructive 变体）。点击弹 danger `useConfirm`（提示「恢复操作将使用备份数据覆盖当前所有应用数据…感谢您的耐心等待」），用户点「选择备份文件」选 zip → 后端 `backup_restore` 解压 + 原子替换 `vada.db` + 合并 `projects/` → 成功后前端调 `app_restart()` 自动重启
  - **修改数据目录**：设置页「数据目录」Card 新增「修改目录」icon 按钮。点击弹 `useConfirm`（提示「修改目录会将原始目录的全部数据复制到新位置，并自动重启应用」），用户点「选择新目录」→ 后端 `data_dir_change` 递归复制（含 `com.vada.studio` 等系统隐藏文件过滤）→ 写 `settings.data_dir` → 前端调 `app_restart()` 自动重启
  - **打开数据目录**：设置页「数据目录」Card 新增「打开目录」icon 按钮，点击调 `util_open(data_dir)` 打开 Windows 资源管理器
- **Rust 新增 3 个 IPC 命令**（[src-tauri/src/commands/backup.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/backup.rs) / [src-tauri/src/commands/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs) / [src-tauri/src/commands/util.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/util.rs)）：
  - `backup_create_to_path(zip_path)` — 备份到用户指定完整路径（不生成时间戳）
  - `backup_restore(zip_path)` — 恢复备份（zip slip 防护 + 必需含 `vada.db` 校验）
  - `data_dir_change(new_dir)` — 切换数据目录（含可写性校验 + 临时中转目录 + 同名文件跳过合并策略）
  - `app_restart()` — 重启 Vada（Tauri 2.x `app.restart()`，由 OS 释放文件锁）
- **Rust 工具函数**（[src-tauri/src/utils/fs.rs](file:///d:/Code/Rust/Vada/src-tauri/src/utils/fs.rs) 新建）：
  - `copy_dir_all(src, dst)` — 递归复制目录，跳过 macOS / Windows 系统隐藏文件
  - `copy_file_with_parent(src, dst)` — 单文件复制 + 自动创建父目录

### 变更（Changed）

- **备份 ZIP 文件名格式**：`vada-backup-YYYYMMDD-HHmmss.zip` → `vada.YYYYMMDDHHMM.zip`（12 位时间戳，更紧凑；与 `list_backups` 过滤规则同步）
- **历史备份列表过滤**：从 `vada-backup-` 前缀改为严格的 `vada.YYYYMMDDHHMM.zip` 正则匹配（`is_valid_backup_filename` 校验 21 字符长度 + 中间 12 位数字）

### 修复（Fixed）

- **备份目录配置 UI 移除**：旧版设置页有「备份目录」可配置输入框，新流程每次让用户选保存位置（YAGNI：避免无意义的持久化配置）

### 安全（Security）

- **zip slip 防护**：`extract_backup` 拒绝任何 entry 名含 `..` 分量或绝对路径前缀的恶意 zip
- **备份文件身份校验**：`extract_backup` 校验 zip 根目录必须包含 `vada.db`，否则报错（防错选其他 zip）
- **新目录可写性校验**：`data_dir_change` 在复制前先创建 + 写 + 删 `.vada_write_test` 探针文件
```

#### 步骤 6.4：更新 TASKS.md

**文件**：[docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md)
**改动**：在「任务编排」树状图合适位置添加 T-3030 卡片；并在顶部「上次更新」行更新日期。

**新增段**（在当前活跃任务位置追加 T-3030 卡片，按现有卡片风格）：

```markdown
├─ 阶段 18.x：设置 - 数据与备份重构（T-3030）
│   ├─ T-3030a Rust 工具：utils/fs.rs copy_dir_all + 单测 ✅
│   ├─ T-3030b Rust 备份：zipper.rs extract_backup + 改文件名格式 ✅
│   ├─ T-3030c Rust 命令：backup_restore + data_dir_change + app_restart ✅
│   ├─ T-3030d 前端类型：RestoreResult / DataDirChangeResult ✅
│   ├─ T-3030e 前端 hook：useRestoreBackup / useDataDirChange / useAppRestart ✅
│   ├─ T-3030f 前端 UI：重写 BackupPanel（每次选位置）✅
│   ├─ T-3030g 前端 UI：重写 DataBackupSection（3 Card）✅
│   ├─ T-3030h 测试：BackupPanel 14 + DataBackupSection 16 = 30 个测试 ✅
│   ├─ T-3030i 版本号：tauri.conf.json + Cargo.toml → 2.12.0 ⏳
│   └─ T-3030j 总验证：cargo check + cargo test + pnpm tsc -b + pnpm test:run + pnpm build ⏳
```

顶部更新为：

```markdown
> 上次更新：2026-07-23（v2.12.0 设置-数据与备份重构：3 Card 布局 + 每次选位置 + 自动重启）
```

---

### TODO 7：总验证

**目标**：跑全套编译 + 测试，确保收尾后无任何回归。

#### 步骤 7.1：Rust 编译检查

```bash
cd src-tauri
cargo check
```

**预期**：`Finished` 状态，0 错误 0 警告（若出现已弃用警告，确认是第三方 crate，可接受）。

#### 步骤 7.2：Rust 单元测试

```bash
cd src-tauri
cargo test --lib
```

**预期**：所有单测通过，包括新增的：
- `utils::fs::copy_dir_all_*` (5 个)
- `backup::zipper::extract_backup_*` + `backup_filename_*` (6 个)
- `commands::backup::restore_*` (5 个)
- `commands::settings::data_dir_change_*` (4 个)

总计新增 ≥ 20 个 Rust 测试。

#### 步骤 7.3：Rust clippy（可选）

```bash
cd src-tauri
cargo clippy -- -D warnings
```

**预期**：0 警告（仅 lib target，不检查 test）。

#### 步骤 7.4：前端 TypeScript 检查

```bash
cd d:\Code\Rust\Vada
pnpm tsc -b
```

**预期**：0 错误。

#### 步骤 7.5：前端 vitest

```bash
pnpm test:run
```

**预期**：所有测试通过，包括新增的：
- `BackupPanel.test.tsx` (14 个)
- `DataBackupSection.test.tsx` (16 个)

总计新增 30 个前端测试。

#### 步骤 7.6：前端 Vite 构建

```bash
pnpm build
```

**预期**：Vite 打包成功，无 TS 错误。

#### 步骤 7.7（可选）：Tauri 完整打包

```bash
pnpm tauri build
```

**预期**：生成 NSIS 安装包（耗时较长，可选）。

---

## 3. 验收标准

满足以下全部条件后视为 TODO 6+7 完成：

- [ ] `tauri.conf.json` 的 `version` 字段 = `"2.12.0"`
- [ ] `Cargo.toml` 的 `package.version` = `"2.12.0"`
- [ ] `docs/ChangeLog.md` 顶部新增 `## [2.12.0] - 2026-07-23` 段（含 Added/Changed/Security 三类）
- [ ] `docs/TASKS.md` 顶部「上次更新」行更新；新增 T-3030 任务卡片
- [ ] `cargo check` 通过（0 错误）
- [ ] `cargo test --lib` 通过（包含 20+ 个新测试）
- [ ] `pnpm tsc -b` 通过（0 错误）
- [ ] `pnpm test:run` 通过（包含 30 个新测试）
- [ ] `pnpm build` 通过（Vite 打包成功）

---

## 4. 风险与边界

### 4.1 已知风险

1. **版本号同步遗漏**：三个文件（tauri.conf.json / Cargo.toml / ChangeLog.md）必须保持完全一致 → 在 TODO 7 验证时 `git grep "2.12.0"` 检查
2. **测试数据时序问题**：`useConfirm` / `openDialog` mock 必须用 `vi.fn().mockResolvedValue` 而非 `mockReturnValue`（Promise 异步场景）

### 4.2 明确不做

- ❌ 不做增量备份（YAGNI）
- ❌ 不做云备份（用户原话未提）
- ❌ 不做定时备份（用户原话未提）
- ❌ 不做备份加密（YAGNI）
- ❌ 不做恢复时部分项目选择（用户原话明确「覆盖当前所有数据」）

---

## 5. 决策记录（收尾部分）

| 决策 | 选择 | 理由 |
|------|------|------|
| 版本号 bump 范围 | MINOR (2.11.13 → 2.12.0) | 向下兼容的功能新增（备份流程重构 + 3 Card UI + 4 个新 IPC 命令） |
| ChangeLog 分组 | Added + Changed + Fixed + Security | Keep a Changelog 1.0.0 标准分类 |
| T-3030 任务卡位置 | 阶段 18.x（最新阶段） | TASKS.md 现有阶段编号已用满，单独给 v2.12.0 起新阶段 |
| 总验证范围 | cargo check/test + pnpm tsc/test/build | 覆盖前后端所有红线，pnpm tauri build 因耗时较长列为可选 |

---

## 6. 执行 TODO 清单

```
[TODO 6: 文档 + 版本]
  ☐ 6.1 改 tauri.conf.json version: 2.11.13 → 2.12.0
  ☐ 6.2 改 Cargo.toml version: 2.11.13 → 2.12.0
  ☐ 6.3 改 docs/ChangeLog.md：在 2.11.13 之前插入 2.12.0 段
  ☐ 6.4 改 docs/TASKS.md：更新顶部 + 新增 T-3030 卡片
  ☐ 6.5 git grep "2.12.0" 验证三个文件同步

[TODO 7: 总验证]
  ☐ 7.1 cargo check
  ☐ 7.2 cargo test --lib
  ☐ 7.3 pnpm tsc -b
  ☐ 7.4 pnpm test:run
  ☐ 7.5 pnpm build
  ☐ 7.6 (可选) pnpm tauri build
```

> **完成 TODO 7 后**：标记整个 T-3030 任务完成，输出最终验收报告。
