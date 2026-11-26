# Vada CLI 教程

> 适用版本：**Vada v2.10.0+**
> 适用范围：Windows / macOS / Linux 桌面端

---

## 1. 概述

Vada CLI 是一个随 Vada 主程序一起发布的**命令行客户端**（Tauri Sidecar 二进制），让你在终端里以编程方式管理项目、任务、标签、备注、复盘、收款节点等核心资源，**无需打开 Vada 图形界面，更无需先启动 Vada 主程序**。

### 1.1 适用场景

| 场景 | 例子 |
| --- | --- |
| 自动化脚本 | CI/CD 流水线、cron 定时任务、shell 脚本 |
| AI 助理集成 | 让 AI 工具直接创建 / 更新任务 |
| 远程 / 批量操作 | 一次性给多个项目添加相同的任务 |
| 服务器 / 无头环境 | 服务器上没有 GUI 也要管理 Vada 数据 |
| 终端党 | 不愿离开命令行，但需要管理 Vada 数据 |

### 1.2 设计原则：完全独立

> **CLI 不依赖 Vada 主程序运行**——直接读写同一个 SQLite 数据库文件。

与 [DIDA CLI](https://www.npmjs.com/package/@suibiji/dida-cli) 走 HTTP API 的方案不同，Vada CLI 采用**直连数据库**方案：

| 维度 | DIDA CLI | Vada CLI |
| --- | --- | --- |
| 数据通路 | HTTP + Bearer Token | 直接 SQLite 读写 |
| 是否需要主程序运行 | **是** | **否** |
| 鉴权 | Token / OAuth | 无（本地数据库） |
| 性能 | 受 HTTP + JSON 序列化影响 | 原生 SeaORM 调用，接近主程序性能 |
| 并发 | 单连接 | 与 Vada.exe 通过 WAL 模式并发 |

> 💡 **为什么这么设计**：Vada 强调「本地优先」和「无服务器」，CLI 是主程序的纯命令行孪生兄弟，**不引入网络层**才能真正独立。

### 1.2.5 时间处理原则：CLI 不参与反 LLM 时间幻觉（v2.13.4 原则 12）

> **CLI 调用方是人 / 脚本 / cron，**没有 LLM 时间幻觉**，因此 CLI 不需要 `get_current_time` 类工具。**
>
> - **典型场景**：`vada task create --due 2026-07-25T12:00:00+08:00` —— 调用方（你 / 脚本）已用 `date` / `node` / `python` 等获取本地时间后直接传 ISO-8601
> - **服务端兜底**：即使你传错时间（如 `2023-10-01T12:00:00+08:00` 误传），`create_task` 也会**软自动修正**（保留时分秒+时区，替换日期），CLI 输出会附 `_warning` 字段告知修正发生
> - **与 MCP 的区别**：MCP 调用方是 LLM（有训练数据时间幻觉），MCP 路径才需要 `get_current_time` 工具。详细设计见 [`docs/MCP.md` §4.2](./MCP.md)

### 1.3 架构

```
┌─────────────────────────────────┐
│  Vada.exe（Tauri 主程序 · 可选）  │  ← 不必运行
│  - 读同一个 vada.db              │
│  - 通过 WAL 模式与 CLI 并发      │
└────────────┬────────────────────┘
             │ 共享 SQLite（WAL 模式）
             │ 5 秒 busy_timeout
             ↓
┌─────────────────────────────────┐
│  vada CLI（sidecar 二进制）      │
│  - 解析 argv（clap）            │
│  - sea-orm 直连 vada.db         │
│  - 调 vada_lib::services::*     │
│  - comfy-table / JSON 输出      │
└─────────────────────────────────┘
```

- **Vada.exe 运行中**：CLI 与主程序通过 SQLite WAL 模式并发（读可并行，写互斥，5 秒超时）
- **Vada.exe 未运行**：CLI 单独工作，毫无影响
- **数据完全一致**：两者操作同一份 `vada.db`

### 1.4 安装目录结构与二进制命名（v2.10.0+ 新约定）

> ✅ **v2.10.0 重大变更**：NSIS 安装器采用 **`perMachine` 模式**（机器级安装），默认安装到 `C:\Program Files\Vada\`，自动把 CLI 放在 `cli/` 子目录。
>
> 🚧 **v2.10.1 重要变更**：**取消自动修改 PATH**！v2.10.0 尝试自动把 `cli/` 加入系统 PATH，但 NSIS 宏参数有 bug 导致部分用户 PATH 被改坏（仅剩 `$0` 和 Vada cli 路径）。从 v2.10.1 起，**NSIS 安装器不再自动修改 PATH**，用户需要按 §1.4.1 手动启用 CLI。

```
C:\Program Files\Vada\            ← perMachine 默认安装路径（v2.10.0+）
├── Vada.exe            # 主程序（Tauri GUI · 由 src-tauri/target/release/vada.exe 复制）
└── cli\
    └── vada.exe        # CLI（Tauri sidecar 重命名 + NSIS hook 复制）
```

**v2.10.1 关键设计**：

- **perMachine 安装**：写到 `C:\Program Files\Vada\`（机器级，UAC 提权一次），所有用户都能用
- **不自动修改 PATH**：安装器只创建 `cli\vada.exe`，**不**写入 `HKLM\...Environment\Path`
- **零冲突**：主程序在安装根，CLI 在 `cli/` 子目录，互不覆盖
- **用户完全可控**：CLI 是否加入 PATH、何时加入、加入机器级还是用户级，全由用户决定

| 阶段 | 名称 | Windows 实际文件 |
| --- | --- | --- |
| Cargo bin 名 | `vada` | — |
| 主程序编译产物 | `vada` | `src-tauri/target/release/vada.exe` |
| 主程序 sidecar（NSIS 来源） | — | `src-tauri/bin/vada-x86_64-pc-windows-msvc.exe` |
| 主程序安装后 | `Vada`（产品名） | `C:\...\Programs\Vada\vada.exe`（Windows FS 大小写不敏感） |
| Cargo bin 名 | `vada-cli` | — |
| CLI 编译产物 | `vada-cli` | `src-tauri/target/release/vada-cli.exe` |
| CLI 安装后（NSIS 复制） | `vada` | `C:\...\Programs\Vada\cli\vada.exe` |
| 用户调用 | `vada` | 用户手动加 PATH 后可省略 `cli\` 前缀 |

> 💡 **为什么用 `cli/` 子目录而不是直接复制到安装根？** 直接在 `$INSTDIR` 下放 `vada.exe` 会与主程序冲突。`cli/` 子目录天然隔离，且容易加 PATH。

### 1.4.1 如何手动启用 CLI（v2.10.1+ · 推荐方式）

> v2.10.1 起，NSIS 安装器**不再自动修改 PATH**。以下是手动启用 CLI 的 3 种方式，按推荐顺序排列：

#### 方式 1：添加到当前用户的 PATH（推荐 · 免管理员）

**优点**：不需要管理员权限；只影响当前用户；容易撤销。

**步骤**：
1. `Win + R` → 输入 `sysdm.cpl` → 回车
2. 切到「高级」选项卡 → 点「环境变量」
3. 在「**用户变量**」列表里找到 `Path`（或 `PATH`），双击打开
4. 点「新建」→ 输入 `C:\Program Files\Vada\cli`（或你实际安装的路径）
5. 一路点「确定」保存
6. **新打开一个终端**（让 PATH 生效）

**验证**：
```powershell
vada --version    # 应输出 vada 2.10.1
vada health       # 应输出 Vada 数据库可访问
```

#### 方式 2：添加到机器级 PATH（所有用户可用 · 需管理员）

**优点**：所有 Windows 用户都能用 `vada`。
**缺点**：需要管理员权限；卸载/修改需要管理员。

**步骤**：
1. `Win + R` → 输入 `sysdm.cpl` → 回车
2. 切到「高级」选项卡 → 点「环境变量」
3. 在「**系统变量**」列表里找到 `Path`，双击打开
4. 点「新建」→ 输入 `C:\Program Files\Vada\cli`
5. 一路点「确定」（中间会弹 UAC 确认）
6. **新打开一个终端**

#### 方式 3：用 PowerShell 脚本追加（开发/批量场景）

**仓库自带脚本**：[scripts/fix-path.ps1](file:///d:/Code/Rust/Vada/scripts/fix-path.ps1)

```powershell
# 以管理员身份运行 PowerShell
Set-ExecutionPolicy -Scope Process Bypass
cd <仓库根目录>\scripts
.\fix-path.ps1 -AddVadaCli     # 仅追加 Vada CLI（不破坏现有 PATH）
```

**高级用法**：
```powershell
.\fix-path.ps1 -Backup                        # 备份当前 PATH 到桌面
.\fix-path.ps1 -RestoreDefault                # 恢复 Windows 11 默认 PATH
.\fix-path.ps1 -RestoreDefault -AddVadaCli    # 恢复 + 追加 Vada CLI
.\fix-path.ps1 -AddVadaCli -VadaCliPath "D:\Apps\Vada\cli"   # 自定义路径
```

#### 不启用 CLI（仅在 Vada 主程序里用）

如果你只在 Vada 主程序里用，不需要 CLI，**完全不用动 PATH**。CLI 二进制仍在 `C:\Program Files\Vada\cli\vada.exe`，需要时可以用绝对路径调用：
```powershell
& "C:\Program Files\Vada\cli\vada.exe" health
```

#### 卸载时

NSIS 卸载器会删除 `cli\vada.exe` 和 `cli/` 目录（Tauri 不感知这些文件，钩子负责清理）。**用户手动加到 PATH 的条目不会被自动移除**——这是设计：避免自动操作导致其他环境变量被误删。如需清理，按上面方式 1/2/3 移除对应条目即可。

### 1.5 多 bin 编译说明（v2.10.0 新增）

`src-tauri/Cargo.toml` 同时声明了两个 bin：

```toml
[package]
default-run = "vada"     # 显式指定默认 bin = 主程序

[[bin]]
name = "vada"            # 主程序（src/main.rs，未显式声明）
                         # → 编译产物 Vada.exe

[[bin]]
name = "vada-cli"        # CLI（src/bin/vada.rs）
                         # → 编译产物 vada-cli.exe
```

> **为什么必须 `default-run = "vada"`**：Cargo 不允许 `cargo run` / `tauri build` 在多 bin 项目里自动猜主 bin，会报 `error: failed to find main binary`。v2.10.0 显式指定后，`cargo run` 默认启动 `Vada.exe`（主程序），`cargo build --bin vada-cli` 单独编译 CLI。

---

## 2. 安装

### 2.1 方式一：从 Vada 安装包（推荐 · 零额外步骤）

Vada v2.10.0+ 的 NSIS 安装包采用 **`perMachine` 模式**，默认安装到 `C:\Program Files\Vada\`，自动配置 CLI，安装后**开箱即用 `vada`**：

```
C:\Program Files\Vada\                ← perMachine 默认路径
├── Vada.exe            # 主程序（Tauri GUI）
└── cli\
    └── vada.exe        # CLI（NSIS 钩子从 vada-cli.exe 复制并改名）
```

**PATH 不再自动配置**（v2.10.1+）：NSIS 安装器**只**创建 `cli\vada.exe`，**不**修改 PATH 环境变量。CLI 是否可用、是否加入 PATH，由用户自己决定（详见 §1.4.1）。这样可以避免安装器误改系统环境变量导致其他程序不可用。

**UAC 提权**：perMachine 安装需管理员权限，NSIS 启动时会弹 UAC 对话框；命令行安装用 `Run as Administrator` 或 `Start-Process -Verb RunAs`。

**验证安装**：

```powershell
# 直接用绝对路径调用（不需要 PATH）
& "C:\Program Files\Vada\cli\vada.exe" --version
# vada 2.10.1

# 如果已经按 §1.4.1 把 cli 目录加到 PATH，可以直接用：
vada --version
# vada 2.10.1

vada health
# ✅ Vada 数据库可访问 ...
```

> 💡 **命名对照**：
> - 主程序：`Vada.exe` / `vada.exe`（Windows FS 大小写不敏感，productName "Vada" 仅影响**安装目录名**）
> - CLI：`cli\vada.exe`（v2.10.1 不再自动加 PATH，需用户手动配置）
> - **零冲突**：CLI 在子目录，主程序在根目录，互相不覆盖

> ⚠️ **v2.10.0 升级到 v2.10.1**：如果之前 v2.10.0 自动加的 PATH 条目还在，可保留也可手动删除（NSIS 卸载器不会动用户 PATH，避免误删）。

### 2.2 方式二：从源码构建（开发者）

前置要求：
- Rust ≥ 1.78
- Node ≥ 20 + pnpm ≥ 9
- Visual Studio Build Tools 2022（C++ workload）—— Windows 必需
- 平台工具链：Windows MSVC / macOS Xcode CLT / Linux gcc + pkg-config + openssl-dev

```bash
# 1. 克隆仓库
git clone https://github.com/tabortao/vada.git
cd vada

# 2. 安装前端依赖（CLI 不需要，但仓库要一致）
pnpm install

# 3. 编译 CLI（仅 sidecar，不构建 Vite / Tauri）
cd src-tauri
cargo build --bin vada-cli

# 4. 产物路径
# Windows: src-tauri\target\debug\vada-cli.exe
# macOS/Linux: src-tauri/target/debug/vada-cli

# 5. （可选）复制到 PATH
cp target/debug/vada-cli /usr/local/bin/vada                # macOS/Linux（可改名 vada）
# Windows: 用 §2.5 短名兼容方案，不要直接复制到 C:\Windows
```

> ⚠️ **注意**：`cargo run`（不带 `--bin`）会启动**主程序 Vada.exe**（因 `default-run = "vada"`）。要单独跑 CLI 必须用 `cargo run --bin vada-cli -- <args>` 或直接执行编译产物。

### 2.3 方式三：Release 构建（发布版）

```bash
cd src-tauri

# Release 构建 CLI（~10 MB）
cargo build --release --bin vada-cli

# 同时构建主程序 + CLI（推荐发布前）
cargo build --release

# 产物
# Windows: src-tauri\target\release\vada.exe        ← 主程序
#           src-tauri\target\release\vada-cli.exe   ← CLI
# macOS/Linux: src-tauri/target/release/vada
#              src-tauri/target/release/vada-cli
```

Release 构建比 Debug 小 ~80%，无调试符号，适合分发。

### 2.4 完整应用打包（Tauri）

```bash
# 一次性构建：前端 + 主程序 + CLI（sidecar）+ NSIS 安装包
pnpm tauri build

# 产物
# src-tauri\target\release\bundle\nsis\Vada_2.10.0_x64-setup.exe
# 安装后：主程序 + CLI 都在安装目录
```

**sidecar 与 cli 子目录**：

`src-tauri/tauri.conf.json` 的 `externalBin` 只包含 CLI sidecar（主程序 `vada.exe` 由 Tauri 自动从 `target/release/vada.exe` 检测，不需要放 bin/）：

```json
"externalBin": ["bin/vada-cli"]
```

构建前需确保 `bin/` 目录有 CLI sidecar 文件：

```
src-tauri/bin/
└── vada-cli-x86_64-pc-windows-msvc.exe    # CLI sidecar（v2.10.0 新增）
```

> ⚠️ **重要**：不要把主程序 `vada.exe` 放到 bin/ 并加 target triple 后缀。如果 `externalBin` 登记了 `bin/vada` 且对应文件是 0 字节空文件，NSIS 模板会生成 `File /a "/oname=vada.exe" "bin/vada-x86_64-pc-windows-msvc.exe"` 指令，**覆盖**主程序为空文件。正确做法是主程序由 Tauri 自动检测，外部 sidecar 只放 CLI 等附加二进制。

> 💡 **如何准备 CLI sidecar**：编译 CLI 后复制到 bin/ 并加 target triple 后缀：
> ```bash
> cargo build --release --bin vada-cli
> cp target/release/vada-cli.exe bin/vada-cli-x86_64-pc-windows-msvc.exe
> ```

NSIS 安装时 `src-tauri/windows/nsis-hooks.nsh` 会自动：
1. 创建 `$INSTDIR\cli\` 目录
2. 把 `vada-cli.exe` 复制为 `cli\vada.exe`
3. 把 `$INSTDIR\cli` 写入 `HKCU\Environment\Path`
4. 广播 `WM_SETTINGCHANGE` 让新进程立即生效

> ⚠️ **新装或升级时**：NSIS 钩子会自动清理旧 `cli\` 目录与旧 PATH 条目（`NSIS_HOOK_PREINSTALL` 检测并重建）。

### 2.5 macOS / Linux 安装

> 🐧 / 🍎 当前 v2.10.0 重点支持 Windows NSIS 路径。macOS / Linux 的 `vada` 短名仍需手动配置（macOS / Linux 没有 NSIS 钩子）：

```bash
# macOS（Homebrew 或自建）
sudo cp target/release/vada-cli /usr/local/bin/vada
# 或仅放到 ~/bin（需自行加入 PATH）
cp target/release/vada-cli ~/bin/vada

# Linux
sudo cp target/release/vada-cli /usr/local/bin/vada
```

> ✅ **优势**：在 macOS / Linux 上没有 Windows 大小写不敏感问题，可以直接重命名 `vada-cli` 为 `vada`。
> 🚧 **未来**：Tauri 2.x macOS / Linux bundle（.dmg / .deb / .AppImage）支持自定义 hook 后，会跟 Windows 一样自动配置。

---

## 3. 快速开始（3 步上手）

### Step 1：确认数据库位置

CLI 默认读 Vada 主程序的数据库：

| 平台 | 默认路径 |
| --- | --- |
| Windows | `C:\Users\<You>\AppData\Local\com.vada.studio\vada.db` |
| macOS | `~/Library/Application Support/com.vada.studio/vada.db` |
| Linux | `~/.local/share/com.vada.studio/vada.db` |

> 用户在 Vada 主程序「设置 → 数据与备份」可修改数据目录；CLI 会自动跟随。

**首次使用**：

1. 先打开一次 Vada 主程序（让主程序自动建表 + 建库）
2. 或运行 `vada health`（CLI 会**只读**打开 DB，不写表；如库不存在会报错）

> ⚠️ 如果 `vada` 提示「不是内部或外部命令」，说明 PATH 还没生效（NSIS 钩子只更新注册表与广播消息，正在运行的终端不会感知）。**新打开一个终端**即可。

### Step 2：验证连通性

```bash
# 必杀技：不需启动 Vada.exe 也能跑
vada health
```

**期望输出**（Vada.exe 未运行）：

```
✅ Vada 数据库可访问
   DB Path:    C:\Users\You\AppData\Local\com.vada.studio\vada.db
   Version:    2.10.0
   Tables:     26
   Mode:       WAL（与 Vada.exe 并发安全）
```

> 💡 **关键差异**：与之前基于 HTTP 的方案不同，`vada health` **不需要** Vada 主程序运行！

### Step 3：第一个业务命令

```bash
# 列出项目
vada project list

# 创建任务
vada task create --title "完成节能评估报告" --priority 1 --project p-001

# 列出今日 P0 任务
vada task list --priority 0

# JSON 模式（脚本用）
vada project list --json
```

---

## 4. 配置

### 4.1 数据库路径解析优先级

CLI 按以下顺序解析数据库路径（**高优先级覆盖低优先级**）：

```
1. --db-path 命令行参数           ← 最高
2. VADA_DB_PATH 环境变量
3. 默认路径（com.vada.studio 数据目录）
```

> 没有配置文件！CLI 是**无状态**的，启动时只读 DB 路径 → 连接 → 干活。

### 4.2 默认数据库路径规则

通过 `dirs` crate 解析：

```rust
// src-tauri/src/cli/db.rs
fn default_db_path() -> PathBuf {
    dirs::data_local_dir()           // %LOCALAPPDATA% / ~/Library/Local / ~/.local/share
        .unwrap_or(PathBuf::from("."))
        .join("com.vada.studio")
        .join("vada.db")
}
```

如果用户在 Vada 设置改了数据目录，CLI **不会自动跟随**——因为 `data_local_dir()` 是系统级常量。此时用 `--db-path` 或 `VADA_DB_PATH` 显式指定。

### 4.3 配置示例

```bash
# 1. 用环境变量（推荐，shell 会话内有效）
export VADA_DB_PATH=/mnt/data/vada-prod.db
vada health

# 2. 用命令行参数（一次性）
vada --db-path "D:\Backup\vada.db" project list

# 3. 多环境切换（PowerShell profile）
function vada-prod { vada --db-path "D:\VadaData\prod.db" @args }
function vada-test { vada --db-path "D:\VadaData\test.db" @args }
```

### 4.4 WAL 模式 + Busy Timeout

CLI 启动时会自动：

```sql
PRAGMA journal_mode = WAL;          -- 启用 WAL（Write-Ahead Logging）
PRAGMA busy_timeout = 5000;         -- 5 秒写锁等待
```

- **WAL 模式**：Vada.exe 运行时，CLI 可并发读；写操作互斥
- **5 秒超时**：CLI 写数据库时若 Vada.exe 持锁，最多等 5 秒后报错
- **完全安全**：两端使用同一份 `vada.db`，数据不会冲突或丢失

> 💡 如果你想验证：先打开 Vada.exe，再开终端跑 `vada project list`，两边都流畅工作。

---

## 5. 全局选项

所有子命令都支持以下全局选项：

| 选项 | 说明 | 默认值 |
| --- | --- | --- |
| `--db-path <PATH>` | 覆盖默认数据库路径 | `data_local_dir()/com.vada.studio/vada.db` |
| `--json` | 输出原始 JSON（覆盖各子命令的默认表格输出） | `false`（人类可读表格） |
| `-h, --help` | 显示帮助 | — |
| `-V, --version` | 显示版本（输出 `vada 2.10.0`） | — |

**位置灵活**：`--json` 和 `--db-path` 可以放在子命令前或后：

```bash
vada --json project list            # ✅ 在子命令前
vada project list --json            # ✅ 在子命令后
vada --db-path /tmp/v.db project list
```

### 5.1 环境变量

| 变量 | 用途 | 覆盖方式 |
| --- | --- | --- |
| `VADA_DB_PATH` | 数据库路径 | `--db-path` 优先 |

> **v2.10.0 移除**：`VADA_API_URL`（HTTP 模式残留）已彻底删除。

---

## 6. 输出格式

CLI 支持**双模式输出**，由 `--json` 切换：

### 6.1 表格模式（默认）

适合人类阅读，带颜色对齐：

```
✅ 任务已创建：xxx-yyy-zzz
   Title:    完成节能评估报告
   Priority: P1 高
   Due:      2026-07-30 18:00:00
   Project:  [绿色建筑评价] 翠湖花园

ID          | Title                | Status | Priority | Due
------------|----------------------|--------|----------|----------------
xxx-yyy-zzz | 完成节能评估报告     | todo   | P1       | 2026-07-30
abc-def-ghi | 与甲方沟通合同细节   | doing  | P0       | 2026-07-22
```

### 6.2 JSON 模式（`--json`）

适合脚本解析（`jq` / `python -c` / `node -e`）：

```bash
vada project list --json | jq '.[0].name'
# "翠湖花园"

vada task get xxx-yyy-zzz --json | python -c "import sys,json; print(json.load(sys.stdin)['title'])"
# 完成节能评估报告
```

JSON 模式输出**与 service 层 DTO 完全一致**（sea-orm Model → serde_json）。

### 6.3 Windows 终端中文乱码

如果表格里中文显示乱码，先执行：

```powershell
chcp 65001    # 切到 UTF-8 代码页
```

推荐使用 [Windows Terminal](https://aka.ms/terminal)（自动 UTF-8）替代老版 `cmd.exe`。

### 6.4 错误输出（stderr，v2.30.8）

错误统一写 **stderr**，成功输出仍写 stdout，两者不混流：

**默认（人类可读）**：

```powershell
PS> vada task get 00000000-0000-0000-0000-000000000000
[vada] DB 路径: C:\Users\<You>\AppData\Roaming\Vada\vada.db
[vada] DB 连接成功
❌ 资源不存在: 任务不存在: 00000000-0000-0000-0000-000000000000
PS> $LASTEXITCODE
4
```

**`--json` 模式（结构化，供脚本 / Agent 解析）**：

```powershell
PS> vada --json task get 00000000-0000-0000-0000-000000000000
{"error":{"code":"not_found","message":"资源不存在: 任务不存在: 00000000-0000-0000-0000-000000000000"},"ok":false}
PS> $LASTEXITCODE
4
```

**`--json` 下 stderr 保证只有一条合法 JSON**（v2.30.8 · P3）：必填参数缺失、参数值非法等**不再**额外输出
`{"level":"warn",...}` 之类的辅助行；脚本可直接 `JSON.parse(stderr)`。

```powershell
# 缺 --title：单条错误（不再有 warn 行）
PS> vada --json task create
{"error":{"code":"invalid_argument","message":"参数错误: --title 必填"},"ok":false}
PS> $LASTEXITCODE
3
```

### 6.5 参数校验（v2.30.8 · P2/P4）

| 参数 | 规则 | 违规时 |
| --- | --- | --- |
| `--priority <0..=3>` | 仅接受 `0` / `1` / `2` / `3` | clap 值校验失败 → `invalid_argument` / 退出码 `3` |
| 所有资源 ID 位置参数（`<id>`） | 必须是合法 UUID（如 `0e4b0fd3-e2af-4ea5-8fa8-e8eafd55ab77`） | 同上 |
| `--project` / `--task` / `--tag` / `--parent` | 必须是合法 UUID | 同上 |
| `project reorder --items` | 每段 `id` 必须是合法 UUID；`order` 必须是整数 | `invalid_argument` / 退出码 `3` |

> 注意：**格式非法**的 ID 返回 `invalid_argument`（退出码 3）；**格式合法但数据库不存在**的 ID 才返回 `not_found`（退出码 4）。
> 其它 clap 用法错误（未知子命令 / 缺少子命令等）仍保持退出码 `2`，与旧版一致。

错误码（`error.code`）：

| code | 含义 |
| --- | --- |
| `not_found` | 资源 / 数据库路径不存在 |
| `invalid_argument` | 参数值非法 |
| `parse_error` | JSON / ISO-8601 等解析失败 |
| `storage` | SQLite 读写失败 |
| `internal` | 其它服务错误 |
| `conflict` | 乐观锁版本冲突（v2.30.8） |
| `interrupted` | 用户中断（Ctrl+C） |

> 说明：`--json` 模式下不再打印 `[vada] DB 路径 / DB 连接成功`，保证 stderr 只包含可解析的错误 JSON。

---

## 7. 退出码

> v2.30.8 起按实际实现校正（旧文档的 2/3/4 映射与代码不一致）。

| 退出码 | 含义 | 例子 |
| --- | --- | --- |
| `0` | 成功 | 正常完成 |
| `1` | 通用错误 | 非 `CliError` 的内部错误兜底（`code = internal`） |
| `2` | 用法错误 / DB 路径不可用 | clap 用法错误（未知子命令、缺少子命令等）；无法创建 / 打开 DB 文件（`code = not_found`） |
| `3` | 参数值非法 | 命令内校验失败 + clap 值校验失败（必填缺失、enum 非法、`--priority` 越界、非法 UUID）（`code = invalid_argument`） |
| `4` | 资源不存在 | 任务 / 项目 ID 查不到（`code = not_found`） |
| `5` | 数据库 / 服务错误 | 连接失败、写失败、业务错误、被用户中断（`code = storage` / `internal` / `interrupted`） |
| `6` | 解析错误 | JSON / ISO-8601 解析失败（`code = parse_error`） |
| `7` | 版本冲突 | 乐观锁 `base_version` 与服务端不一致（`code = conflict`，v2.30.8 新增） |

**脚本里使用**：

```bash
if vada task create --title "test" 2>/dev/null; then
  echo "创建成功"
else
  case $? in
    2) echo "用法 / 数据库路径问题";;
    3) echo "参数值非法，检查 --title 等必填项";;
    4) echo "任务 ID 不存在";;
    6) echo "JSON / 日期解析失败";;
    7) echo "版本冲突，请刷新后重试";;
    *) echo "其他错误";;
  esac
fi
```

---

## 8. 命令参考

> **当前状态**：v2.10.0 已实现 **8 资源**的完整 CRUD + 业务命令：
> `health` / `project` / `task` / `tag` / `sub-task` / `note` / `review` / `payment`。
>
> 业务逻辑通过复用主程序的 `vada_lib::services::*` 实现，与 Vada.exe 行为完全一致。

### 8.1 `vada health` — 健康检查

无需任何参数。读取 `vada.db` 元信息（PRAGMA、版本号、表数量）。

```bash
$ vada health
✅ Vada 数据库可访问
   DB Path:    C:\Users\You\AppData\Local\com.vada.studio\vada.db
   Version:    2.10.0
   Tables:     26
   Mode:       WAL（与 Vada.exe 并发安全）

$ vada health --json
{
  "status": "ok",
  "db_path": "C:\\Users\\You\\AppData\\Local\\com.vada.studio\\vada.db",
  "version": "2.10.0",
  "tables": 26,
  "wal_mode": true,
  "busy_timeout_ms": 5000
}
```

---

### 8.2 `vada project` — 项目管理（7 命令）

| 命令 | 说明 |
| --- | --- |
| `vada project list [--include-archived] [--search <text>]` | 列出项目 |
| `vada project get <id>` | 项目详情 |
| `vada project create --name <text>` | 创建项目（支持 `--client` / `--color` / `--notes`） |
| `vada project update <id>` | 更新项目 |
| `vada project delete <id> [--yes]` | 删除项目 |
| `vada project archive <id>` | 归档项目 |
| `vada project unarchive <id>` | 取消归档 |

**Table 行**（list）：ID | Name | Color | Client | Status | Created

**示例**：

```bash
$ vada project list
ID          | Name             | Color   | Client      | Status
------------|------------------|---------|-------------|--------
p-001       | 翠湖花园         | #5B5BD6 | 万科地产    | active
p-002       | 海绵城市试点     | #F59E0B | 市政设计院  | active

$ vada project create --name "节能评估-翠湖花园" --client "万科地产" --color "#10B981"
✅ 项目已创建：p-003
```

---

### 8.3 `vada task` — 任务管理（11 命令 · 最常用）

| 命令 | 说明 |
| --- | --- |
| `vada task list` | 列出任务（支持 `--project` / `--status` / `--priority` / `--tag` / `--inbox` / `--search` / `--trash`） |
| `vada task get <id>` | 任务详情 |
| `vada task create --title <text>` | 创建任务 |
| `vada task update <id>` | 更新任务 |
| `vada task complete <id>` | 标记完成 |
| `vada task reopen <id>` | 重新打开 |
| `vada task delete <id> [--yes]` | 删除任务（v2.18.0：软删除，进垃圾桶可恢复） |
| `vada task purge <id> [--yes]` | **v2.18.0 新增** — 永久删除（不可逆，从数据库物理删除） |
| `vada task restore <id>` | **v2.18.0 新增** — 恢复软删除任务（从垃圾桶还原） |
| `vada task empty-trash [--yes]` | **v2.18.0 新增** — 清空垃圾桶（永久删除所有软删除任务） |
| `vada task set-status <id> <status>` | 设置状态 |
| `vada task move <id> --project <new_id>` | 跨项目移动 |

> **v2.18.0 软删除说明**：`task delete` 改为软删除（UPDATE `deleted_at`），任务进入垃圾桶可恢复；如需永久删除，使用 `task purge`；如需恢复，使用 `task restore`；如需一键清空垃圾桶，使用 `task empty-trash`。`task list --trash` 仅查看垃圾桶中的任务。

**Table 行**（list）：ID | Title | Status | Priority | Due | Project

**示例**：

```bash
# 列出所有 P0 紧急任务
$ vada task list --priority 0
ID          | Title              | Status | Priority | Due
------------|--------------------|--------|----------|----------------
t-001       | 与甲方确认合同     | doing  | P0       | 2026-07-22 18:00

# 创建任务
$ vada task create --title "完成节能评估报告" --priority 1 --due 2026-07-30T18:00:00+08:00 --project p-001
✅ 任务已创建：t-002

# 完成任务
$ vada task complete t-001
✅ 任务已标记完成
```

**优先级映射**：`--priority 0` = P0 紧急 / `1` = P1 高 / `2` = P2 中（默认）/ `3` = P3 低。

---

### 8.4 `vada tag` — 标签管理（4 命令）

| 命令 | 说明 |
| --- | --- |
| `vada tag list` | 列出所有标签 |
| `vada tag create --name <text>` | 创建标签 |
| `vada tag update <id>` | 更新标签 |
| `vada tag delete <id> [--yes]` | 删除标签 |

**Table 行**（list）：ID | Name | Color | Parent | Pinned

**示例**：

```bash
$ vada tag create --name "紧急" --color "#EF4444" --pinned
✅ 标签已创建：tag-005
```

---

### 8.5 `vada sub-task` — 子任务管理（5 命令）

| 命令 | 说明 |
| --- | --- |
| `vada sub-task list --task <id>` | 列出任务的子任务 |
| `vada sub-task create --task <id> --title <text>` | 创建子任务 |
| `vada sub-task update <id>` | 更新子任务 |
| `vada sub-task toggle <id>` | 切换完成状态 |
| `vada sub-task delete <id> [--yes]` | 删除子任务 |

> 命令名用连字符 `sub-task`（与 DIDA CLI 一致）；Rust 内部模块用下划线 `sub_task`。

**示例**：

```bash
$ vada sub-task list --task t-001
ID       | Title             | Completed | Sort
---------|-------------------|-----------|------
st-001   | 收集能耗数据      | false     | 0
st-002   | 撰写报告初稿      | true      | 1
```

---

### 8.6 `vada note` — 项目备注管理（5 命令）

| 命令 | 说明 |
| --- | --- |
| `vada note list --project <id>` | 列出项目备注 |
| `vada note get <id>` | 备注详情 |
| `vada note create --project <id> --content <text>` | 创建备注 |
| `vada note update <id>` | 更新备注 |
| `vada note delete <id> [--yes]` | 删除备注 |

**Table 行**（list）：ID | Project | Content (前 50 字) | Created

---

### 8.7 `vada review` — 项目复盘管理（5 命令）

| 命令 | 说明 |
| --- | --- |
| `vada review list [--project <id>]` | 列出复盘 |
| `vada review get <id>` | 复盘详情 |
| `vada review create --project <id> --title <text> --content <text>` | 创建复盘 |
| `vada review update <id>` | 更新复盘 |
| `vada review delete <id> [--yes]` | 删除复盘 |

**示例**：

```bash
$ vada review create --project p-001 --title "阶段复盘：节能评估" --content "本期完成能耗数据收集..." --mood "progress"
✅ 复盘已创建：rv-003
```

---

### 8.8 `vada payment` — 合同收款节点管理（8 命令）

| 命令 | 说明 |
| --- | --- |
| `vada payment list [--project <id>] [--status <s>]` | 列出收款节点 |
| `vada payment get <id>` | 节点详情 |
| `vada payment create --project <id> --name <text> --amount <cents> --due-date <iso>` | 创建节点 |
| `vada payment update <id>` | 更新节点 |
| `vada payment delete <id> [--yes]` | 删除节点 |
| `vada payment receive <id> --amount <cents> --date <iso>` | 标记已收款 |
| `vada payment summary --project <id>` | 项目收款汇总（应收 / 已收 / 待收） |
| `vada payment overdue [--limit <N>]` | 跨项目逾期提醒 |

> `--amount` 以**分为单位**（避免浮点），如 100.00 元 = `10000` 分。

**Table 行**（list）：ID | Name | Amount | Status | Due Date | Received Date

**示例**：

```bash
# 创建 5 万元的合同首付款节点
$ vada payment create --project p-001 --name "首付款" --amount 50000 --due-date 2026-08-01
✅ 收款节点已创建：pay-001

# 标记已收款
$ vada payment receive pay-001 --amount 50000 --date 2026-07-30
✅ 已标记收款

# 项目收款汇总
$ vada payment summary --project p-001
Project    | Receivable | Received | Pending
-----------|------------|----------|--------
p-001      | ¥200,000   | ¥50,000  | ¥150,000

# 跨项目逾期
$ vada payment overdue --limit 10
ID       | Project | Name      | Amount   | Due
---------|---------|-----------|----------|------------
pay-005  | p-002   | 阶段款    | ¥30,000  | 2026-07-15
```

---

## 9. 常见问题（FAQ）

### Q1：必须先启动 Vada.exe 才能用 CLI 吗？

**A**：**不需要**。v2.10.0 的 CLI 直接读写 SQLite，不依赖主程序：
- Vada.exe 未运行 → CLI 单独工作（独占写锁）
- Vada.exe 运行中 → CLI 与主程序通过 WAL 并发（5 秒 busy_timeout）

> 这是 v2.10.0 相对 v2.9.0 的**重大改进**——v2.9.0 的 CLI 走 HTTP API，必须先启动 Vada.exe。

### Q2：CLI 与 Vada.exe 同时操作同一份数据，会冲突吗？

**A**：不会。SQLite WAL 模式下：
- **读操作**两端完全并发，互不阻塞
- **写操作**互斥，先抢到锁的执行，另一端最多等 5 秒（`busy_timeout`）
- 5 秒内拿不到锁 → CLI 返回退出码 `5`（数据库/服务错误，`code = storage`），不会损坏数据

实测：同时 `vada project list` + Vada.exe 编辑项目，列表会立即反映 Vada.exe 的修改。

### Q3：CLI 写的数据，Vada.exe 能看到吗？

**A**：能，且**实时**。两者操作同一份 `vada.db`，Vada.exe 通过 TanStack Query 监听 DB 变化，CLI 写入后 1~2 秒内 UI 自动刷新。

### Q4：数据库路径在哪里？怎么改？

**A**：默认在 `%LOCALAPPDATA%\com.vada.studio\vada.db`。三种方式指定：

```bash
# 1. 命令行（一次性）
vada --db-path "D:\Backup\vada.db" project list

# 2. 环境变量（推荐）
export VADA_DB_PATH=/mnt/data/vada.db
vada health

# 3. 跟随 Vada 设置（不推荐，需要重启）
# 在 Vada 主程序「设置 → 数据与备份」改目录，CLI 不会自动跟随
```

> 💡 **小技巧**：在 PowerShell profile 里定义别名，给生产/测试库起不同名字：
> ```powershell
> function vada-prod { vada --db-path "D:\VadaData\prod.db" @args }
> function vada-test { vada --db-path "D:\VadaData\test.db" @args }
> ```

### Q5：Windows 上 `vada health` 不工作，只有 `vada-cli health` 行？

**A**：v2.10.0 已经**彻底解决**——NSIS 安装钩子会自动把 `cli\vada.exe` 加入 PATH。直接用 `vada health` 即可。

- **如果已升级 v2.10.0+ 但 PATH 仍不生效**：新开一个终端（PATH 在已运行的进程中不会自动更新）
- **如果之前是手动方案**（v2.10.0 前的 PS 函数 / .cmd 包装）：可以删除了，新结构已覆盖

详见 [§1.4 安装目录结构](#14-安装目录结构与二进制命名v2100-新约定) 与 [§2.1](#21-方式一从-vada-安装包推荐--零额外步骤)。

**快速验证**（无需任何配置）：

```powershell
vada --version
# vada 2.10.0
vada health
# ✅ Vada 数据库可访问 ...
```

### Q6：中文乱码

**A**：老版 cmd.exe 默认 GBK 编码。两种方案：
- 切到 [Windows Terminal](https://aka.ms/terminal)（推荐，自动 UTF-8）
- 老版 cmd：`chcp 65001` 后再执行命令

### Q7：如何批量创建任务？

**A**：用 shell 循环 + `vada task create`：

```bash
for title in "周报" "月报" "年报"; do
  vada task create --title "$title" --project p-001 --priority 2
done
```

CLI 直连 DB 比 HTTP 快得多，批量 100 条任务约 2~3 秒。

### Q8：如何列出某项目的所有任务？

**A**：`vada task list --project <项目ID>`。

### Q9：删除操作前要确认吗？

**A**：默认**会提示确认**（输入 `y` 回车）。批量脚本可加 `--yes` 跳过：

```bash
vada project delete p-001 --yes
```

### Q10：与 DIDA CLI 的差异？

**A**：

| 差异 | 说明 |
| --- | --- |
| **不实现** `auth login` | Vada CLI 无网络鉴权（直连本地 DB） |
| **不实现** `habit` / `focus` / `countdown` | Vada 无这些业务模型 |
| **`task move` 简化** | Vada 用 `move <id> --project`，比 DIDA 的 `--from/--to` 更直观 |
| **`task get` 简化** | Vada 的 `task.id` 自带 `project_id` 引用，无需传 `projectId` |
| **架构差异** | Vada 直连 DB（无需主程序），DIDA 走 HTTP（必须主程序） |

### Q11：如何调试 CLI？

**A**：

```bash
# 1. 用健康检查看 DB 状态
vada health

# 2. JSON 模式看原始数据
vada project list --json | jq '.'

# 3. Rust 日志（设置 RUST_LOG=debug）
RUST_LOG=debug vada project list
# 开启 tracing-subscriber 输出，会看到 sea-orm 的 SQL 语句
```

### Q12：编译时报 `failed to find main binary`？

**A**：v2.10.0 之前的多 bin 项目常见错误。`src-tauri/Cargo.toml` 已修复：

```toml
[package]
default-run = "vada"    # 显式指定默认 bin
```

如你 fork 的版本仍有此问题，手动加上 `default-run = "vada"` 即可。

### Q13：vada-cli 与 vada 有什么区别？

**A**：

| 维度 | `vada`（主程序） | `vada-cli`（CLI） |
| --- | --- | --- |
| 类型 | `[[bin]]` 默认 bin | `[[bin]]` 显式声明 |
| 入口 | `src/main.rs` | `src/bin/vada.rs` |
| 用途 | Tauri GUI 应用 | 终端命令行 |
| 调用 | 双击 / `cargo run` | 终端 / sidecar |
| 共享代码 | `vada_lib::*` | `vada_lib::cli::*` + `vada_lib::services::*` |

---

## 10. 附录

### 10.1 任务状态字符串（v2.10.0）

| 状态 | 含义 |
| --- | --- |
| `todo` | 待办（默认） |
| `doing` | 进行中 |
| `done` | 已完成 |
| `cancelled` | 已取消 |
| 自定义状态 | 用户在「任务状态设置」中配置 |

### 10.2 优先级映射

| API 值 | CLI 参数 | 标签 |
| --- | --- | --- |
| `0` | `--priority 0` | P0 紧急 |
| `1` | `--priority 1` | P1 高 |
| `2` | `--priority 2` | P2 中（默认） |
| `3` | `--priority 3` | P3 低 |

### 10.3 收款状态

| 状态 | 含义 |
| --- | --- |
| `pending` | 待收款 |
| `received` | 已收款 |
| `overdue` | 已逾期 |

### 10.4 与 DIDA CLI 的命令对照表

| DIDA | Vada | 说明 |
| --- | --- | --- |
| `dida auth login` | — | Vada 不支持 OAuth（直连 DB） |
| `dida auth token <t>` | — | Vada 无需 Token |
| `dida auth logout` | — | Vada 无需 Token |
| `dida project list` | `vada project list` | 一致 |
| `dida project get <pid>` | `vada project get <id>` | 命名一致 |
| `dida task get <pid> <tid>` | `vada task get <id>` | Vada 简化（task.id 自带 project） |
| `dida task create` | `vada task create` | 一致 |
| `dida task complete <pid> <tid>` | `vada task complete <id>` | Vada 简化 |
| `dida task move --from --to` | `vada task move <id> --project` | Vada 简化 |
| `dida task filter` | `vada task list --xxx` | Vada 用 query 风格 |
| `dida tag list` | `vada tag list` | 一致 |
| `dida habit/focus/countdown` | — | Vada 不支持 |

### 10.5 关键源码文件

| 文件 | 作用 |
| --- | --- |
| `src-tauri/Cargo.toml` | bin 声明 + `default-run = "vada"` |
| `src-tauri/src/bin/vada.rs` | CLI 入口（`#[tokio::main] fn main`） |
| `src-tauri/src/cli/mod.rs` | clap 派生的 `Command` 枚举 + `run()` 调度 |
| `src-tauri/src/cli/db.rs` | sea-orm 连接 + 路径解析 |
| `src-tauri/src/cli/output.rs` | 表格 / JSON 双模式输出 |
| `src-tauri/src/cli/error.rs` | `CliError` + 退出码 + `From<AppError>` |
| `src-tauri/src/cli/commands/*.rs` | 8 资源子命令实现（health/project/task/...） |

### 10.6 相关文档

- [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) — 版本变更日志
- [DIDA CLI](https://www.npmjs.com/package/@suibiji/dida-cli) — CLI 设计参考

---

**最后更新**：2026-07-21（v2.10.0 · 新增 Windows 短名 `vada` 兼容方案）
**编制**：皮皮战士 协助 T 先生
