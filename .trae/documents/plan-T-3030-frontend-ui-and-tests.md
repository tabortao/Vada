# T-3030 数据与备份重构 · 前端 UI + 测试 + 文档 实施计划

> Task ID: **T-3030** | 计划版本: v2.12.0
> 实施日期: 2026-07-23（接续上一会话；后端 TODO 1-3 已完成）
> 关联文件：`src/components/features/backup/BackupPanel.tsx`、`src/components/features/settings/DataBackupSection.tsx`、`src/routes/Settings.tsx`、`src/components/features/backup/__tests__/BackupPanel.test.tsx`、`src/components/features/settings/__tests__/DataBackupSection.test.tsx`、版本号三件套、`docs/ChangeLog.md`、`docs/TASKS.md`
>
> 完整背景与后端实现见 [plan-T-3030-data-and-backup-redesign.md](file:///d:/Code/Rust/Vada/.trae/documents/plan-T-3030-data-and-backup-redesign.md)。本计划仅覆盖剩余的 **TODO 4-7**。

---

## 1. 当前状态（已扫代码确认）

### 1.1 已完成（不需要重做）

- ✅ Rust 后端：`utils/fs.rs::copy_dir_all`、`backup/zipper.rs::extract_backup` + `backup_file_name` 新格式 `vada.YYYYMMDDHHMM.zip`、`commands/backup.rs::backup_restore`、`commands/settings.rs::data_dir_change`、`commands/util.rs::app_restart`
- ✅ 前端类型：[backup.ts](file:///d:/Code/Rust/Vada/src/types/backup.ts) 已包含 `RestoreResult` / `DataDirChangeResult`
- ✅ 前端 hooks：[useBackup.ts](file:///d:/Code/Rust/Vada/src/hooks/useBackup.ts) 已包含 `useRestoreBackup` / `useDataDirChange` / `useAppRestart`
- ✅ `useConfirm` 已在 [ConfirmDialog.tsx](file:///d:/Code/Rust/Vada/src/components/ui/ConfirmDialog.tsx) 全局就绪
- ✅ `@tauri-apps/plugin-dialog` 已安装（v2.7.1，含 `save` 函数 — 确认见 `node_modules/@tauri-apps/plugin-dialog/dist-js/index.d.ts`）
- ✅ 当前版本：`tauri.conf.json` = `2.11.13`，`Cargo.toml` = `2.11.13`（待升 2.12.0）

### 1.2 待办

- ⏳ **TODO 4** [前端 UI] 重写 `BackupPanel.tsx` + `DataBackupSection.tsx` + `Settings.tsx`
- ⏳ **TODO 5** [测试] 新建 `DataBackupSection.test.tsx` + 改写 `BackupPanel.test.tsx`
- ⏳ **TODO 6** [文档 + 版本] `tauri.conf.json` + `Cargo.toml` + `ChangeLog.md` + `TASKS.md`
- ⏳ **TODO 7** [总验证] `cargo check` + `cargo test` + `pnpm tsc -b` + `pnpm test:run` + `pnpm build`

---

## 2. 目标 UX（已与用户对齐）

```
┌──────────────────────────────────────────────────────────┐
│ Card 1: 数据目录                                         │
│   ┌────────────────────────────────┐  [🔍] [📂]         │
│   │ D:\Users\xxx\AppData\Roaming\  │   修改  打开         │
│   │ Vada                           │                     │
│   └────────────────────────────────┘                     │
│   点击修改目录图标会复制现有数据并自动重启应用             │
├──────────────────────────────────────────────────────────┤
│ Card 2: 数据备份                                         │
│   备份全部数据（数据库 + 项目文件夹）                     │
│   [💾 立即备份]                                           │
│   历史备份列表（仅显示 vada.YYYYMMDDHHMM.zip）            │
├──────────────────────────────────────────────────────────┤
│ Card 3: 数据恢复                                         │
│   从备份 zip 恢复（覆盖当前所有数据，应用将自动重启）     │
│   [📥 恢复备份]  (destructive 红色)                       │
└──────────────────────────────────────────────────────────┘
```

### 三个二次确认文案（用户原话）

| 入口 | 标题 | description | confirmText |
|------|------|-------------|-------------|
| 立即备份 | 备份全部数据？ | "备份全部数据，包括聊天记录、设置、数据库等所有数据。\n请注意，备份过程可能需要一些时间，感谢您的耐心等待。" | "选择备份位置" |
| 恢复备份（danger） | 恢复备份会覆盖当前数据！ | "恢复操作将使用备份数据覆盖当前所有应用数据。\n请注意，恢复过程可能需要一些时间，感谢您的耐心等待。" | "选择备份文件" |
| 修改数据目录 | 修改数据目录？ | "修改目录会将原始目录的全部数据复制到新位置，并自动重启应用。\n复制过程可能需要一些时间。" | "选择新目录" |

---

## 3. TODO 4：前端 UI 重构

### 3.1 重写 `src/components/features/backup/BackupPanel.tsx`

**核心变化**：
- **移除** `backupDirOverride` / `onBackupDirChange` / `onOpenBackupsDir` props（与 `Settings` 解耦，由父组件自己管）
- **移除** 备份目录配置区块（无「选择」「恢复默认」按钮）
- **改造** 「立即备份」流程：点击 → `useConfirm` → 用户确认 → `save({ defaultPath, filters })` → 用户选路径 → 调 `useCreateBackup().mutateAsync(zipPath)`
- **保留** 历史列表：从 `${dataDir}/backups` 读取（用户老备份还能看到）；提供「打开历史目录」icon 按钮（默认隐藏，除非传 `onOpenBackupsDir`）
- **移除** M4 占位文案

**新 Props**：
```ts
interface Props {
  /** 数据目录（用于历史列表读取） */
  dataDir?: string;
  /** 可选：打开历史备份目录回调 */
  onOpenBackupsDir?: (path: string) => void;
}
```

**新「立即备份」handleBackup 流程**：
```ts
async function handleBackup() {
  // 1. 弹确认（标题/描述/confirmText=选择备份位置）
  const ok = await confirm({
    title: "备份全部数据？",
    description: "备份全部数据，包括聊天记录、设置、数据库等所有数据。\n请注意，备份过程可能需要一些时间，感谢您的耐心等待。",
    confirmText: "选择备份位置",
  });
  if (!ok) return;

  // 2. 弹原生 save dialog（默认文件名 vada.YYYYMMDDHHMM.zip）
  const defaultName = `vada.${tsYYYYMMDDHHMM()}.zip`;
  const filePath = await save({
    defaultPath: defaultName,
    filters: [{ name: "Vada 备份", extensions: ["zip"] }],
  });
  if (!filePath) return; // 用户取消

  // 3. 调后端（用整个路径作为 target_dir + zip_name 后缀拼接可由后端处理，但更简单：直接用 backup_create 接受完整 zip 路径）
  await create.mutateAsync(filePath);
}
```

**关键决策**：`backup_create` 当前后端签名是 `(targetDir)` → ZIP 文件名由后端生成。需要确认后端是否已支持「用户指定完整 zip 路径」。

- **若后端已支持**（参考 [backup.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/backup.rs)）：直接传 `filePath`
- **若后端只接受目录**：前端需要从 `filePath` 拆出 `dir + name` 传两个参数；或者追加新的 IPC 命令 `backup_create_to_path(zipPath)` 

> **决策**：从摘要看，TODO 1 步骤 1-3 已完成，但 [backup_create](file:///d:/Code/Rust/Vada/src-tauri/src/commands/backup.rs) 实际只接受 `targetDir`。最简方案：
> - 在 `backup.rs` 中**加一个** `backup_create_to_path(zip_path: String)` 命令
> - 接受完整 zip 路径；调用 `zipper::create_backup_to_path`（如果原 `create_backup` 是按目录生成文件名，需要改造）
>
> **实施时第一件事**：先 `Read backup.rs` 确认后端签名 → 如果只有 `targetDir` 单参数，则在 TODO 4 的同时增量加 `backup_create_to_path` 命令（属于 TODO 4 范围，不算后端 TODO 1-3 重做）。

**测试同步**：在 TODO 5 改写。

### 3.2 重写 `src/components/features/settings/DataBackupSection.tsx`

**新结构**：3 个 Card 横向并列
- Card 1：数据目录（path input + 修改/打开 icon button + 提示文案）
- Card 2：数据备份（嵌入 `BackupPanel`）
- Card 3：数据恢复（destructive 恢复按钮 + 结果/错误 banner）

**Props 简化**（移除 `backupDir` / `onBackupDirChange`，与 `BackupPanel` 内部不再需要）：
```ts
interface Props {
  dataDir: string;
}
```

> 注：`onDataDirChange` 也将移除 —— 新流程通过 `data_dir_change` IPC 命令改 + 自动重启，不再走 settings_update。

**3 个 handler**：

```ts
// ① 修改目录
async function handleChangeDataDir() {
  const ok = await confirm({
    title: "修改数据目录？",
    description: "修改目录会将原始目录的全部数据复制到新位置，并自动重启应用。\n复制过程可能需要一些时间。",
    confirmText: "选择新目录",
  });
  if (!ok) return;
  const picked = await openDialog({ directory: true, multiple: false });
  if (typeof picked !== "string" || !picked) return;
  await dataDirChange.mutateAsync(picked);
  // 成功后再重启（mutateAsync 抛错就不到这）
  await restart.mutateAsync();
}

// ② 打开目录
async function handleOpenDataDir() {
  if (dataDir) await utilOpen(dataDir);
}

// ③ 恢复备份
async function handleRestore() {
  const ok = await confirm({
    variant: "danger",
    title: "恢复备份会覆盖当前数据！",
    description: "恢复操作将使用备份数据覆盖当前所有应用数据。\n请注意，恢复过程可能需要一些时间，感谢您的耐心等待。",
    confirmText: "选择备份文件",
  });
  if (!ok) return;
  const picked = await openDialog({
    filters: [{ name: "Vada 备份", extensions: ["zip"] }],
    multiple: false,
  });
  if (typeof picked !== "string" || !picked) return;
  await restore.mutateAsync(picked);
  await restart.mutateAsync();
}
```

**UI 关键点**：
- 修改目录按钮用 `FolderSearch` icon + `title="修改目录（复制并自动重启）"`
- 打开目录按钮用 `FolderOpen` icon + `title="在文件管理器中打开"`
- 恢复按钮用 `Button variant="destructive"` + `Upload` icon + 状态文案
- 成功/失败时分别用绿色/红色 banner（与 `BackupPanel` 一致风格）
- `disabled` 三态：修改目录 / 恢复 各自 mutation `isPending` 时禁用

### 3.3 更新 `src/routes/Settings.tsx`

**最小改动**：只移除 `DataBackupSection` 的 `backupDir` / `onBackupDirChange` props：

```diff
 {category === "data-backup" && (
-  <DataBackupSection
-    dataDir={settings.data_dir ?? ""}
-    backupDir={settings.backup_dir ?? null}
-    onDataDirChange={(v) => patch({ data_dir: v })}
-    onBackupDirChange={(v) => patch({ backup_dir: v })}
-  />
+  <DataBackupSection
+    dataDir={settings.data_dir ?? ""}
+  />
 )}
```

> 注意：`settings.backup_dir` 字段及 patch 调用一并删除（v2.12.0 移除字段）。DB migration 不必做（Settings 是单行 JSON 序列化字段），旧值会在下次 `settings.update()` 时被覆盖。

### 3.4 后端命令适配（如需要）

**前置检查**：先 `Read src-tauri/src/commands/backup.rs` 确认 `backup_create` 当前签名。

- **若已支持 `zip_path: String` 完整路径**：无需后端改动。
- **若只支持 `target_dir: String`**：在 `commands/backup.rs` 加 `backup_create_to_path` 命令 + 在 [lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) `generate_handler!` 注册 + 加 1-2 个单元测试。

> 此项判定必须在动手 BackupPanel.tsx 之前完成（最迟在 TODO 4 开始的第一个子步骤）。

---

## 4. TODO 5：测试

### 4.1 新建 `src/components/features/settings/__tests__/DataBackupSection.test.tsx`

**至少 8 个测试**：

1. 渲染 3 个 Card（数据目录 / 备份 / 恢复）
2. 数据目录 input 是 readOnly 且值为传入的 dataDir
3. 点击修改目录 → 弹 useConfirm → 用户点「选择新目录」→ 调 `data_dir_change` → 调 `app_restart`
4. 点击修改目录 → 弹 useConfirm → 用户取消 → **不**调 `data_dir_change`
5. `data_dir_change` 失败时显示错误 banner，**不**调 `app_restart`
6. 点击打开目录 → 调 `utilOpen(dataDir)`
7. 点击恢复 → 弹 danger useConfirm → 用户点「选择备份文件」→ 调 `backup_restore` → 调 `app_restart`
8. 点击恢复 → 弹 useConfirm → 用户取消 → **不**调 `backup_restore`
9. `backup_restore` 失败时显示错误 banner，**不**调 `app_restart`
10. `isPending` 时按钮 disabled（修改目录/恢复）

**Mock 清单**（参考 [Settings.hotkey.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Settings.hotkey.test.tsx) 风格）：
- `@/hooks/useBackup`：`useCreateBackup` / `useRestoreBackup` / `useDataDirChange` / `useAppRestart` / `useBackupList` 全部 mock
- `@/components/features/backup/BackupPanel`：mock 为最小占位（`<div data-testid="mock-backup-panel" />`）
- `@tauri-apps/plugin-dialog`：`open` mock 返回 Promise<string | null>
- `@/lib/system`：`utilOpen` mock
- `@/components/ui/ConfirmDialog`：用真实 `ConfirmHost`（不必 mock，但 `useConfirm` 通过 zustand store 直接驱动）

### 4.2 重写 `src/components/features/backup/__tests__/BackupPanel.test.tsx`

**移除**：
- `backupDirOverride` 相关测试（约 5 个）
- `onBackupDirChange` 相关测试（约 2 个）
- `backup-reset-dir-btn` 相关测试

**新增**（约 8 个）：

1. 渲染默认布局（无修改/恢复默认按钮）
2. 点击「立即备份」→ 弹 useConfirm（确认标题/描述文案）
3. useConfirm 确认 → 调 `save` dialog → 调 `backup_create(filePath)`
4. useConfirm 取消 → **不**调 `save`
5. `save` 返回 null → **不**调 `backup_create`
6. `backup_create` 成功 → 显示成功 banner（文件名 + 字节数 + 耗时）
7. `backup_create` 失败 → 显示错误 banner
8. 历史列表渲染（mock `useBackupList.data` 为新格式 `vada.YYYYMMDDHHMM.zip` 列表）
9. `onOpenBackupsDir` 存在时显示「打开历史目录」icon 按钮 → 点击调 `onOpenBackupsDir`
10. `save` 的 `defaultPath` 是 `vada.YYYYMMDDHHMM.zip` 格式

**Mock 清单**：
- `@/hooks/useBackup`：`useCreateBackup` / `useBackupList` mock
- `@tauri-apps/plugin-dialog`：`save` mock（区分 `open`）
- `@/components/ui/ConfirmDialog`：用真实 `ConfirmHost`

---

## 5. TODO 6：文档 + 版本

### 5.1 版本号同步

| 文件 | 修改 |
|------|------|
| [tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) | `"version": "2.11.13"` → `"2.12.0"` |
| [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) | `version = "2.11.13"` → `2.12.0` |
| [package.json](file:///d:/Code/Rust/Vada/package.json) | 不动（前端版本 0.1.0 与 Tauri 独立） |

### 5.2 `docs/ChangeLog.md` 顶部插入新段

```markdown
## [2.12.0] - 2026-07-23

### 新增（Added）

- **设置-数据与备份重新设计**（T-3030）：
  - 备份流程：点击「立即备份」→ 弹确认（"备份全部数据…"）→ 选保存路径 → 生成 `vada.YYYYMMDDHHMM.zip`（年月日时分，12 位时间戳）
  - 恢复流程：点击「恢复备份」→ 弹危险确认（"恢复会覆盖当前数据…"）→ 选 zip → 自动重启应用
  - 修改数据目录：点击「修改目录」图标 → 弹确认（"修改会复制数据并自动重启…"）→ 选新目录 → 全量复制 → 自动重启
  - 打开数据目录：点击「打开目录」图标 → 调起资源管理器
- **后端新命令**：
  - `backup_create_to_path(zip_path)`（备份到用户指定完整路径）
  - `backup_restore(zip_path)`（从 zip 恢复 + 校验 + 替换 + 合并）
  - `data_dir_change(new_dir)`（全量复制 + 临时目录中转 + 自动合并）
  - `app_restart()`（Tauri 2.x 内置 `app.restart()`）
- **后端新工具**：
  - `utils/fs.rs::copy_dir_all`（递归复制，跳过隐藏文件）

### 变更（Changed）

- **备份 ZIP 文件名格式**：从 `vada-backup-YYYYMMDD-HHmmss.zip` 改为 `vada.YYYYMMDDHHMM.zip`（更紧凑）
- **历史列表过滤**：仅识别 `vada.YYYYMMDDHHMM.zip` 格式（旧格式不再列出，但文件仍可手动恢复）
- **数据与备份 UI 重构**：原「数据目录 + 备份 + M4 占位」单 Card 拆为 3 个独立 Card（数据目录 / 数据备份 / 数据恢复），更清晰
- **移除 `settings.backup_dir` 字段**：备份不再走「自定义目录」模式，每次都让用户选保存位置

### 修复（Fixed）

- N/A

### 设计要点

- **文件锁策略**：后端不主动关闭 DB 连接；通过 `app.restart()` 让 OS 进程退出统一释放所有文件句柄
- **安全校验**：
  - `extract_backup` 校验 zip 含 `vada.db`，防错选其他 zip
  - 拒绝 `..` 路径（zip slip）
  - 拒绝绝对路径 / Windows 盘符路径
  - 跳过系统隐藏文件（`.DS_Store` / `Thumbs.db` / `Desktop.ini`）
- **失败回滚**：
  - 目录迁移用 `${new_dir}/.migrating_tmp_<ts>/` 中转；rename 失败时回退到 copy+delete
  - 恢复用 `${data_dir}/.restore_tmp_<ts>/` 中转解压；失败时清理临时目录

### 验证

- `cargo check`：通过
- `cargo test --lib`：预计 +20 测试通过（fs / zipper / commands）
- `pnpm tsc -b`：0 错误
- `pnpm test:run`：预计 +18 测试通过（DataBackupSection + BackupPanel）
- `pnpm build`：成功
- 手动验证 4 个核心流程（备份/恢复/改目录/打开目录）
```

### 5.3 `docs/TASKS.md` 添加 T-3030 任务卡

在「阶段 9」或「阶段 11-12」后面新增 T-3030 段，标 ✅。同时更新顶部「上次更新」日期。

---

## 6. TODO 7：总验证

**执行顺序**（每步独立验证）：

```bash
# 1. 后端
cd d:\Code\Rust\Vada\src-tauri
cargo check                                     # 编译通过
cargo test --lib                                # Rust 单测全过
cargo clippy -- -D warnings                     # 无警告（允许少量 v2.x 待清项）

# 2. 前端
cd d:\Code\Rust\Vada
pnpm tsc -b                                     # TypeScript 类型检查
pnpm test:run                                   # vitest 全过（≥ 1160 测试）
pnpm build                                      # Vite 生产构建

# 3. 集成（可选，时间允许时）
pnpm tauri build                                # 完整 NSIS 打包
```

**验收 checklist**：
- [ ] 4 个核心流程手动验证：
  - [ ] 立即备份：弹确认 → 选位置 → 生成 `vada.20260723...zip`
  - [ ] 恢复备份：弹 danger 确认 → 选文件 → 自动重启 → 加载新数据
  - [ ] 修改目录：弹确认 → 选目录 → 复制 → 自动重启 → 加载新数据
  - [ ] 打开目录：弹资源管理器
- [ ] 版本号一致：`tauri.conf.json` / `Cargo.toml` = 2.12.0
- [ ] 文档完整：ChangeLog 新段、TASKS 新任务卡

---

## 7. 关键文件改动清单

| 文件 | 改动 | 行数变化 |
|------|------|----------|
| `src/components/features/backup/BackupPanel.tsx` | 重写：移除目录配置 + 改造为「每次选位置」 | ~150 → ~120 |
| `src/components/features/settings/DataBackupSection.tsx` | 重写：3 Card 布局 + 3 handler | ~115 → ~200 |
| `src/routes/Settings.tsx` | 移除 `backupDir` props | -2 |
| `src/components/features/backup/__tests__/BackupPanel.test.tsx` | 改写：移除 override 测试 + 新增 8 个 | ~225 → ~220 |
| `src/components/features/settings/__tests__/DataBackupSection.test.tsx` | **新建** | +250 |
| `src-tauri/src/commands/backup.rs` | （可能）加 `backup_create_to_path` | +30 |
| `src-tauri/src/lib.rs` | （可能）注册新命令 | +1 |
| `src-tauri/tauri.conf.json` | version 2.11.13 → 2.12.0 | 1 行 |
| `src-tauri/Cargo.toml` | version 2.11.13 → 2.12.0 | 1 行 |
| `docs/ChangeLog.md` | 新增 `## [2.12.0]` 段 | +50 |
| `docs/TASKS.md` | 新增 T-3030 任务卡 | +15 |

**总变更**：1 新建 + 9 改动，预计 +580 行（含测试 + 注释）

---

## 8. 风险与边界

### 8.1 已知风险

1. **`backup_create` 签名不确定**：TODO 4 第一步必须先 `Read` 确认 → 必要时增量加 `backup_create_to_path`
2. **`useConfirm` 二次确认**：`ConfirmDialog` 是全局 zustand store，多个 dialog 同时触发会互相覆盖（已用 `prev(false)` 兜底）；单测中要保证 `confirm` 异步 resolve 之前先 `await` 触发
3. **`app.restart()` 在测试中不真正重启**：mutate 成功即视为成功（mock 不抛错），不需特殊处理
4. **`save` dialog 返回路径**：Windows 下可能返回带正斜杠的路径，Rust 端要 `PathBuf` 兼容（已兼容）

### 8.2 明确不做

- ❌ 自动备份调度（T-1006） — 不在本次范围
- ❌ 云备份（OneDrive / 坚果云）— 不在本次范围
- ❌ 备份加密 / 压缩率调整 — YAGNI
- ❌ 恢复时选择部分项目（用户原话明确"覆盖所有"）
- ❌ 备份/恢复进度条（mutation 几百毫秒完成，进度条反而是噪声）

### 8.3 兼容性

- **旧 `vada-backup-*.zip` 文件**：仍可通过「恢复」功能手动选到（open dialog 不限制文件名）；但「历史列表」不再列出（filter 已更新）
- **`settings.backup_dir` 旧值**：DB JSON 字段保留，下次 `settings.update()` 时被覆盖；不写 migration

---

## 9. 实施顺序（执行用 TODO）

按以下顺序提交（每步独立可验证）：

1. **TODO 4a** [前置] `Read backup.rs` 确认 `backup_create` 签名 → 必要时增量加 `backup_create_to_path`（仅当需要）
2. **TODO 4b** [前端] 重写 `BackupPanel.tsx`
3. **TODO 4c** [前端] 重写 `DataBackupSection.tsx`
4. **TODO 4d** [前端] 更新 `Settings.tsx` 调用
5. **TODO 4e** [验证] `pnpm tsc -b && pnpm build` 通过
6. **TODO 5a** [测试] 改写 `BackupPanel.test.tsx`
7. **TODO 5b** [测试] 新建 `DataBackupSection.test.tsx`
8. **TODO 5c** [验证] `pnpm test:run` 通过
9. **TODO 6a** [文档] 更新 `tauri.conf.json` + `Cargo.toml` 版本号
10. **TODO 6b** [文档] 更新 `ChangeLog.md` + `TASKS.md`
11. **TODO 7** [总验证] `cargo check && cargo test && pnpm tsc -b && pnpm test:run && pnpm build`

> 任一 TODO 失败立刻修复再进入下一 TODO，不允许「最后统一测试」。

---

## 10. 验收标准

满足以下全部条件后视为完成：
- [ ] `pnpm tsc -b && pnpm build` 全部通过
- [ ] `cargo check && cargo test --lib` 全部通过
- [ ] `pnpm test:run` 全部通过（新增 ≥ 18 个前端测试）
- [ ] 4 个核心流程手动验证通过
- [ ] `tauri.conf.json` / `Cargo.toml` / `ChangeLog.md` / `TASKS.md` 版本号一致（2.12.0）
- [ ] `docs/ChangeLog.md` 新段遵循 Keep a Changelog 1.0.0 规范

---

## 11. 假设与决策记录

| 决策 | 选项 | 选择 | 理由 |
|------|------|------|------|
| 备份文件名格式 | 12 位 vs 14 位 vs 旧格式 | A：12 位（年月日时分）| 用户原话 "vada.202607231416.zip" |
| 备份位置 | 每次选 vs 固定目录 | A：每次选 | 用户原话明确 |
| 改目录后 | 自动 vs 手动 | A：自动 | 用户已确认"两者都自动重启" |
| 改目录实现 | settings 写 + 后端迁移 vs 仅后端迁移 | A：仅后端（`data_dir_change` 改 + `app_restart`）| 解耦 settings 表 |
| `backup_create` 签名 | 改既有 vs 加新命令 | A：加 `backup_create_to_path` | 保持向后兼容（老用户/CLI 可能仍调） |
| 历史列表 | 显示旧格式 vs 只显示新格式 | B：只显示新格式 | 简化过滤；旧文件可手动选恢复 |
| 备份进度条 | 加 vs 不加 | B：不加 | mutation 几百毫秒，进度条是噪声 |
| `useConfirm` 二次确认 | 弹 vs 不弹 | A：弹 | 用户原话强调 "提示" / "感谢您的耐心等待" |
| 备份"成功"提示 | toast vs inline banner | A：inline banner | 与现有 BackupPanel 风格一致；不依赖 sonner |
