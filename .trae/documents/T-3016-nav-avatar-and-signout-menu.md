# T-3016 计划：导航栏 UI 重构（Logo 替换为头像 + 退出登录菜单）

> **状态**：📋 计划中
> **创建日期**：2026-07-23
> **目标版本**：v2.11.9（PATCH，UI 重构无 API 变更）
> **关联任务**：T-3014（自定义窗口控制 + 系统托盘） / T-3015（标题栏 Logo 移除 + 导航栏 Logo 改图标）

---

## Context（背景）

T-3015（v2.11.8）已完成：标题栏 Logo + 标题文字移除，导航栏顶部改为 `/icons/vada-logo.png` 真实图标（h-10 w-10 rounded-lg）。

当前 PrimaryNav 仍有以下遗留结构问题：
- **顶部**：静态项目 logo（`/icons/vada-logo.png`）
- **底部**：用户头像（h-9 w-9 rounded-full circle），点击直接 `NavLink to="/settings"`

用户希望统一到"以用户为中心"的设计：
1. 顶部 logo 改为用户头像（h-10 w-10 rounded-lg 方形圆角，与原 logo 视觉重量一致）
2. 无头像时 fallback 显示项目 logo（`/icons/vada-logo.png`）
3. 点击头像弹出 DropdownMenu：「设置」（navigate to /settings）+「退出登录」（退出 Vada 应用）
4. 底部头像区域删除

由于项目无真实多用户登录机制，"退出登录"按用户确认 = **调用 `app.exit(0)` 关闭整个应用**。

---

## 目标（User Requirements）

| # | 需求 | 验收点 |
| --- | --- | --- |
| 1 | 取消左侧导航栏顶部 logo 图标 | 顶部不再渲染 `<img src="/icons/vada-logo.png">` |
| 2 | 顶部 logo 位置替换为用户头像 | 顶部渲染头像组件，testid=`nav-avatar-top` |
| 3 | 头像为方形圆角（h-10 w-10 rounded-lg） | DOM 含 `rounded-lg h-10 w-10`，非 rounded-full |
| 4 | 未设置头像时显示项目 logo | `settings.avatar_path` 为空时显示 `/icons/vada-logo.png` |
| 5 | 点击头像弹出菜单：设置 + 退出登录 | DropdownMenu 触发；两菜单项都有前置图标 |
| 6 | 设置菜单：导航到 `/settings` | 点击后 `navigate("/settings")` |
| 7 | 退出登录：退出 Vada 应用 | 点击后调 `app_exit` IPC → `app.exit(0)`；有二次确认 |
| 8 | 取消底部头像区域 | 底部工具区只剩 AI 助理 + 搜索两个按钮 |

---

## 设计决策（Design Decisions）

| ID | 决策 | 理由 |
| --- | --- | --- |
| **D1** | "退出登录"语义 = 整个应用退出 | 用户明确选择「退出 Vada 应用」选项 |
| **D2** | 退出登录用 `useConfirm()` 二次确认 | 防误操作；项目已有 `useConfirm` 全局 hook + `<ConfirmHost />` |
| **D3** | 头像用 Radix `DropdownMenu` 触发 | 项目已有 DropdownMenu 标准用法（见 `src/routes/Projects.tsx:192-239`） |
| **D4** | 头像尺寸 h-10 w-10 rounded-lg | 用户明确选择；与原顶部 logo 视觉重量一致 |
| **D5** | 无头像 fallback = `/icons/vada-logo.png` | 用户明确选择；保留品牌一致性 |
| **D6** | 两个菜单项都加图标（`Settings` / `LogOut` from lucide-react） | 用户明确要求"前面都需要有图标" |
| **D7** | 新增 `app_exit` Rust IPC 命令 | Tauri 2 `@tauri-apps/api/app` 不暴露 `exit()`，需自定义命令调 `AppHandle.exit(0)` |
| **D8** | 不在 DropdownMenu 内放「账号信息 / 用户名」Label | 用户未要求；保持菜单极简（设置 + 退出登录） |
| **D9** | `convertFileSrc` 仍用于真实头像 | Tauri 2 本地资源协议；mock 模式同 T-3015 测试 |
| **D10** | 版本 PATCH 升级 2.11.8 → 2.11.9 | 仅 UI 重构，无 API / 数据格式变更 |

---

## 实施计划

### Step 1：后端 — 新增 `app_exit` IPC 命令

**文件**：[`src-tauri/src/commands/util.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/util.rs)

新增 Tauri 命令：

```rust
/// T-3016 / v2.11.9：退出整个 Vada 应用
///
/// - 前端「设置 / 退出登录」菜单触发
/// - 与系统托盘「退出」行为一致（见 `plugins::system_tray`）
/// - 二次确认由前端 `useConfirm()` 处理，此处不再校验
#[tauri::command]
pub fn app_exit(app: tauri::AppHandle) -> CmdResult<()> {
    tracing::info!("app_exit: 用户主动退出应用");
    app.exit(0);
}
```

注意：
- 用 `AppHandle`（非 `Manager` trait 直接拿），因为 `app: AppHandle` 是 `#[tauri::command]` 推荐签名
- 退出码 `0`（正常退出），与系统托盘 `app.exit(0)` 一致
- 不需要返回 `Result<()>`，但保留 `CmdResult<()>` 统一错误类型

**文件**：[`src-tauri/src/lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)

在 `.invoke_handler(tauri::generate_handler![...])` 中注册：
```rust
commands::util::app_exit,
```

放在 `cli_get_info` 后面（util 模块命令分组）。

**Rust 测试**（在 `util.rs` 末尾 `#[cfg(test)] mod tests`）：
- 不需要单测（`app.exit(0)` 是 Tauri 内置 API，mock 复杂；系统托盘 `quit` 已隐式验证）

### Step 2：前端 — 重构 `PrimaryNav.tsx`

**文件**：[`src/components/layout/PrimaryNav.tsx`](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx)

#### 2.1 删除的内容
- 删除 `VADA_LOGO_URL` 常量顶部渲染（v2.11.8 加的；现在 fallback 改到内部常量）
- 删除顶部 `<div className="mb-4 flex h-10 w-10 ..."><img src={VADA_LOGO_URL} ... /></div>` 整个 Logo 块
- 删除底部工具区中的「用户头像」NavLink 整块

#### 2.2 新增的内容
- 引入 `useNavigate` from `react-router-dom`（点击「设置」导航）
- 引入 `DropdownMenu` 系列 from `@/components/ui/dropdown-menu`
- 引入 `useConfirm` from `@/components/ui/ConfirmDialog`
- 引入 `LogOut`, `Settings` icons from `lucide-react`
- 引入 `call` from `@/lib/tauri`（调 `app_exit` IPC）

#### 2.3 顶部头像组件（替换原 Logo 块）

```tsx
// 顶部：用户头像（h-10 w-10 方形圆角；T-3016 / v2.11.9）
const FALLBACK_LOGO_URL = "/icons/vada-logo.png";
const { data: settings } = useSettings();
const avatarSrc = settings?.avatar_path
  ? convertFileSrc(settings.avatar_path)
  : null;

<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <button
      data-testid="nav-avatar-top"
      aria-label="用户菜单"
      className="mb-4 flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-border bg-card transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {avatarSrc ? (
        <img src={avatarSrc} alt="用户头像" className="h-full w-full object-cover" />
      ) : (
        <img src={FALLBACK_LOGO_URL} alt="Vada" className="h-full w-full object-contain p-1" />
      )}
    </button>
  </DropdownMenuTrigger>
  <DropdownMenuContent align="start" side="right" sideOffset={8} className="min-w-[160px]">
    <DropdownMenuItem
      data-testid="nav-menu-settings"
      onSelect={() => navigate("/settings")}
    >
      <Settings className="mr-2 h-3.5 w-3.5" />
      设置
    </DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem
      data-testid="nav-menu-signout"
      className="text-destructive focus:text-destructive"
      onSelect={async () => {
        const ok = await confirm({
          title: "退出登录",
          description: "确认退出 Vada？应用将被关闭。",
          variant: "danger",
          confirmText: "退出登录",
        });
        if (!ok) return;
        try {
          await call<void>("app_exit");
        } catch (e) {
          console.error("[PrimaryNav] app_exit 失败:", e);
        }
      }}
    >
      <LogOut className="mr-2 h-3.5 w-3.5" />
      退出登录
    </DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>
```

关键点：
- `align="start" side="right"`：菜单向右侧弹出（不挡左侧导航栏）
- 头像 trigger 是 `<button>`（非 NavLink）— 因为菜单是"点开动作"，不是"导航"
- 无头像 fallback 用项目 logo `<img src={FALLBACK_LOGO_URL}>` + `object-contain p-1`（小内边距避免贴边）
- 退出登录用 `variant: "danger"` 红色按钮

#### 2.4 底部工具区（删头像，留 AI + 搜索）

```tsx
{/* 底部工具区：AI 助理 → 搜索（T-3016 / v2.11.9 移除原头像） */}
<div className="mt-2 flex w-full flex-col items-center gap-1">
  <button onClick={toggleAiPanel} ...> {/* AI 助理，不变 */}
  <button onClick={openGlobalSearch} ...> {/* 全局搜索，不变 */}
  {/* 原 NavLink to="/settings" 头像块删除 */}
</div>
```

#### 2.5 文件头注释更新
- 添加 T-3016 / v2.11.9 变更说明
- 头部注释说明「顶部 = 头像菜单」「底部 = AI 助理 + 搜索」

### Step 3：前端 — 更新 `PrimaryNav.test.tsx`

**文件**：[`src/components/layout/__tests__/PrimaryNav.test.tsx`](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/PrimaryNav.test.tsx)

需要新增 / 修改的测试：

| 旧用例 | 新用例 |
| --- | --- |
| "T-3015：Logo 渲染为 <img> 指向 /icons/vada-logo.png" | 删除（不再有顶部 logo） |
| "T-3015：主导航区不再包含字符 V Logo" | 删除 |
| 「渲染 6 个主导航项 + 底部 3 个工具按钮」 | 改为「渲染 6 个主导航项 + 底部 2 个工具按钮 + 顶部头像」 |
| 「用户头像：无 avatar_path 时回退 User 图标」 | 改为「T-3016：顶部头像无 avatar_path 时回退项目 logo」 |
| 「用户头像：有 avatar_path 时用 <img> 渲染真实头像」 | 改为「T-3016：顶部头像有 avatar_path 时用 <img> 渲染真实头像」 |
| （新增） | 「T-3016：顶部头像为方形圆角 h-10 w-10 rounded-lg，非 rounded-full」 |
| （新增） | 「T-3016：底部不再渲染 nav-settings 头像」 |
| （新增） | 「T-3016：点击顶部头像弹出 DropdownMenu（含 设置 + 退出登录 两项）」 |
| （新增） | 「T-3016：点击「设置」菜单项触发 navigate('/settings')」 |
| （新增） | 「T-3016：点击「退出登录」菜单项先弹 confirm，确认后调 app_exit」 |

需要新增的 mock：
- `vi.mock("@tauri-apps/api/core", ...)` 已有（convertFileSrc）
- `vi.mock("@/components/ui/ConfirmDialog", ...)`：mock `useConfirm` 返回可控 Promise
- `vi.mock("@/lib/tauri", ...)`：mock `call`（用于验证 `app_exit` 被调用）
- `vi.mock("react-router-dom", ...)` 已有部分（`MemoryRouter`），需要补 `useNavigate` mock

预期测试数：9 → 12（+3 个新用例，删除 2 个旧用例）

### Step 4：版本号同步

| 文件 | 变更 |
| --- | --- |
| [`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) | `"version": "2.11.8"` → `"2.11.9"` |
| [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) | `version = "2.11.8"` → `"2.11.9"` |

### Step 5：文档同步

#### 5.1 [`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)

在 2.11.8 之上新增 `## [2.11.9] - 2026-07-23` 段，结构：

```markdown
## [2.11.9] - 2026-07-23

### 变更（Changed）

- **左侧导航栏 UI 重构**（T-3016）：
  - **顶部 logo 替换为用户头像** [PrimaryNav.tsx](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx)：
    - 顶部渲染头像组件（h-10 w-10 rounded-lg 方形圆角）
    - 有 `settings.avatar_path` 时用真实头像
    - 无头像时回退项目 logo `/icons/vada-logo.png`（object-contain + p-1）
  - **顶部头像 = DropdownMenu 触发器**：
    - 菜单内容：「设置」（`Settings` 图标 + navigate /settings）+ 分隔线 +「退出登录」（`LogOut` 图标，红色）
    - 「退出登录」二次确认（`useConfirm`，`variant: "danger"`），确认后调 `app_exit` IPC
  - **底部删除原头像 NavLink**：底部工具区只保留 AI 助理 + 搜索两个按钮
  - **新增 `app_exit` IPC 命令** [util.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/util.rs)：
    - 调用 `AppHandle.exit(0)` 关闭整个 Vada 应用
    - 与系统托盘「退出」行为一致

### 设计要点

- **以用户为中心**：原先双 Logo（标题栏已移除，导航栏改图标），现仅 1 个用户头像
- **菜单而非跳转**：点击头像不再直接进设置页，改为弹菜单（设置 + 退出登录），符合 macOS / Windows 标准 UX
- **极简菜单**：只有两项（设置 + 退出登录），不显示用户名 / 邮箱（用户未要求）

### 测试

- 前端 [PrimaryNav.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/PrimaryNav.test.tsx)：
  - 12 个用例（+5 个 T-3016 新用例，-2 个 T-3015 旧用例）
  - mock `useConfirm` + `call` + `useNavigate` 验证菜单交互

### 验证

- `pnpm tsc -b` 0 error
- `pnpm test:run` 全通过
- `pnpm build` 0 error
- `cargo check` 0 error
```

#### 5.2 [`docs/TASKS.md`](file:///d:/Code/Rust/Vada/docs/TASKS.md)

1. 顶部「上次更新」：`2026-07-23（v2.11.8 标题栏/导航栏 Logo UI 调整）` → `2026-07-23（v2.11.9 导航栏 UI 重构：Logo 改头像 + 退出登录）`
2. 阶段总览新增：
   ```markdown
   └─ 阶段 20：导航栏 UI 重构（v2.11.9）
       └─ T-3016 顶部 Logo 替换为用户头像 + 头像菜单（设置 / 退出登录） + 删除底部头像
   ```
3. 文档末尾新增「T-3016」任务卡 + 「阶段 20 验收清单」（参考 T-3014 / T-3015 模板）

---

## 关键文件清单

### 修改

| 文件 | 行数估算 |
| --- | --- |
| [`src/components/layout/PrimaryNav.tsx`](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx) | +50 / -30（净 +20 行） |
| [`src/components/layout/__tests__/PrimaryNav.test.tsx`](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/PrimaryNav.test.tsx) | +90 / -30（净 +60 行，含 mock） |
| [`src-tauri/src/commands/util.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/util.rs) | +15（仅 app_exit） |
| [`src-tauri/src/lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) | +1（注册 app_exit） |
| [`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) | 1 行（version） |
| [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) | 1 行（version） |
| [`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) | +35 行（2.11.9 段） |
| [`docs/TASKS.md`](file:///d:/Code/Rust/Vada/docs/TASKS.md) | +50 行（T-3016 卡片 + 阶段 20 清单） |

### 不需要修改

- `src-tauri/capabilities/default.json` — 自定义 IPC 命令无需 capability 权限条目
- `src/types/settings.ts` — `avatar_path` 字段已存在
- `src/hooks/useSettings.ts` — `useSettings` 已支持
- `src/components/features/settings/PersonalProfileSection.tsx` — 设置页不变
- `src/routes/Settings.tsx` — 路由不变

---

## 复用的现有工具

| 工具 | 路径 | 用途 |
| --- | --- | --- |
| `DropdownMenu` 系列 | `@/components/ui/dropdown-menu` | 头像菜单 |
| `useConfirm()` | `@/components/ui/ConfirmDialog` | 退出登录二次确认 |
| `convertFileSrc` | `@tauri-apps/api/core` | 头像本地资源 → Web URL |
| `call<T>` | `@/lib/tauri` | 调 `app_exit` IPC |
| `useNavigate` | `react-router-dom` | 跳转到 /settings |
| `LogOut` / `Settings` | `lucide-react` | 菜单图标 |
| `app.exit(0)` | `tauri::AppHandle` | 关闭应用（与系统托盘一致） |

---

## 验证（Verification）

按 AGENTS.md 5 条原则（逐步验证）：

```bash
# 1. 后端编译
cd src-tauri
cargo check                           # 应 0 error
cargo test --lib util::               # 验证 util 模块无回归

# 2. 前端类型 + 测试 + 构建
cd ..
pnpm tsc -b                           # 应 0 error
pnpm test:run                         # 应 1140/1140 通过
pnpm build                            # 应 0 error
```

**手动验证清单**（用户可在 IDE 中确认）：

- [ ] 启动 `pnpm tauri dev`
- [ ] 顶部头像显示（h-10 w-10 rounded-lg）
- [ ] 有头像时显示真实图片，无头像时显示 V 项目 logo
- [ ] 点击头像弹菜单（位置：头像右侧，向上弹出）
- [ ] 菜单有「设置」+ 分隔线 +「退出登录」三项
- [ ] 菜单项前有图标（齿轮 / 退出）
- [ ] 点击「设置」跳转到 /settings 页面
- [ ] 点击「退出登录」先弹红色确认对话框
- [ ] 确认后整个应用退出
- [ ] 取消则菜单关闭，应用保持运行
- [ ] 底部工具区只剩 AI 助理 + 搜索两个按钮（无头像）

---

## 风险与回退

| 风险 | 缓解 |
| --- | --- |
| `app.exit(0)` 在开发模式可能不优雅退出 | 用 `useConfirm` 二次确认；与系统托盘退出行为一致 |
| DropdownMenu 在 jsdom 中需要 mock | 已有 `Projects.tsx:192-239` DropdownMenu 实际使用案例，参考 mock 模式 |
| 头像尺寸调整后视觉重量与 nav 图标不匹配 | 用户已确认 h-10 w-10 rounded-lg（与原 logo 一致） |
| 退出登录误操作 | `useConfirm` 二次确认 + 红色 `variant: "danger"` 按钮 |

---

## 不在本次范围

- ❌ 真实多用户登录系统（项目目前是单用户本地应用）
- ❌ 头像上传 UI 改动（设置页 `PersonalProfileSection` 不变）
- ❌ 菜单里加用户名 / 邮箱显示（用户未要求）
- ❌ 头像加边框 / 状态点（保持极简）
- ❌ 修改系统托盘「退出」行为（已存在，无需变更）

---

**文件位置**：`docs/TASKS.md`（T-3016）+ `docs/ChangeLog.md`（2.11.9）
**实施顺序**：Step 1（后端）→ Step 2-3（前端）→ Step 4-5（版本 + 文档）→ 验证
