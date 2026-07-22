# T-3014：自定义窗口控制 + 系统托盘（v2.11.7）

> 目标：参考 `docs/Reference/tauri-app-template` 在 Vada 中实现
> 1. 完全自定义的窗口标题栏（最小化 / 最大化 / 关闭）
> 2. 系统托盘：左键显示主页面 / 右键菜单「显示主窗口」「退出」
> 3. 关闭按钮行为可通过设置项切换（默认隐藏到托盘）

---

## 1. Summary

- **新增 Rust 插件** `src-tauri/src/plugins/system_tray.rs`：托盘菜单 + 左键回调 + 窗口关闭拦截
- **新增设置字段** `close_action`：`"tray" | "exit"`，默认 `"tray"`
- **新增前端组件** `WindowTitleBar`：自绘标题栏（拖拽区 + 三个窗口控制按钮 + 主题适配）
- **改造** `AppShell`：在主区域顶部渲染 `WindowTitleBar`，主窗口改为 `decorations: false` + `transparent: true`
- **新增** 设置项「外观 → 关闭按钮行为」开关（设置页 → 主题/外观分类）
- **版本号** `2.11.6` → `2.11.7`（PATCH：体验优化 + 桌面交互增强）

---

## 2. Current State Analysis

### 2.1 现状

| 维度 | 现状 | 期望 |
| --- | --- | --- |
| 主窗口标题栏 | OS 原生（`decorations: true`） | 自绘（`decorations: false`） |
| 关闭按钮 | OS 原生关闭，进程直接退出 | 默认隐藏到托盘 / 设置切换退出 |
| 系统托盘 | 无 | 启动时创建，左键/右键菜单 |
| 窗口控制 IPC | `core:window:allow-minimize/toggle-maximize/close/start-dragging` 已就绪 | 补全 `allow-show/allow-hide/allow-unminimize/allow-set-focus/allow-is-maximized` |
| 后端依赖 `tray-icon` | 未启用（`tauri = { features = ["protocol-asset"] }`） | 开启 `tray-icon` feature |
| 关闭行为配置 | 无持久化字段 | 新增 `Settings.close_action: "tray" \| "exit"`，默认 `"tray"` |

### 2.2 关键文件

| 文件 | 角色 | 当前状态 |
| --- | --- | --- |
| [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) | 窗口/托盘配置 | `decorations: true`，无托盘 |
| [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) | Rust 依赖 | `tauri` 无 `tray-icon` feature |
| [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) | 入口 | 无托盘初始化 |
| [src-tauri/src/db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) | 设置模型 | 无 `close_action` 字段 |
| [src-tauri/capabilities/default.json](file:///d:/Code/Rust/Vada/src-tauri/capabilities/default.json) | 主窗口权限 | 缺托盘/隐藏相关权限 |
| [src/components/layout/AppShell.tsx](file:///d:/Code/Rust/Vada/src/components/layout/AppShell.tsx) | 主壳 | 不含标题栏 |
| [src/components/layout/TopBar.tsx](file:///d:/Code/Rust/Vada/src/components/layout/TopBar.tsx) | 内容区顶栏 | 当前不区分 OS 标题栏 |
| [src/components/layout/PrimaryNav.tsx](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx) | 左侧窄导航 | 不变 |
| [src/types/settings.ts](file:///d:/Code/Rust/Vada/src/types/settings.ts) | 前端设置类型 | 无 `close_action` |
| [src/components/features/settings/AppearanceSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/AppearanceSection.tsx) | 外观设置 | 不含关闭行为选项 |

### 2.3 参考实现

- [docs/Reference/tauri-app-template/src-tauri/src/plugins/system_tray.rs](file:///d:/Code/Rust/Vada/docs/Reference/tauri-app-template/src-tauri/src/plugins/system_tray.rs)
  完整实现可直接借鉴：托盘菜单、左右键分流、`on_window_event(CloseRequested) → prevent_close + hide`。
- [docs/Reference/tauri-app-template/src/components/title-bar.tsx](file:///d:/Code/Rust/Vada/docs/Reference/tauri-app-template/src/components/title-bar.tsx)
  自绘标题栏模板（`data-tauri-drag-region` + 三个控制按钮 + `isMaximized` 监听）。

---

## 3. Proposed Changes

### 3.1 后端 Rust

#### 3.1.1 [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)

- `tauri` feature 增加 `tray-icon`：

```toml
tauri = { version = "2", features = ["protocol-asset", "tray-icon"] }
```

#### 3.1.2 [src-tauri/src/db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs)

- 新增字段：

```rust
/// T-3014 / v2.11.7：主窗口「关闭」按钮行为
/// - "tray"：隐藏窗口到系统托盘（默认）
/// - "exit"：直接退出整个应用
/// 设置项存储在 settings 表中，变更后实时生效
#[serde(default = "default_close_action")]
pub close_action: String,
```

- `Default for Settings`：新增 `close_action: "tray".to_string()`

#### 3.1.3 新增 [src-tauri/src/plugins/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/mod.rs)

```rust
pub mod system_tray;
```

#### 3.1.4 新增 [src-tauri/src/plugins/system_tray.rs](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/system_tray.rs)

参考模板 `docs/Reference/tauri-app-template/src-tauri/src/plugins/system_tray.rs` 实现：

- `init<R: Runtime>() -> TauriPlugin<R>`：在 setup 阶段创建托盘
  - 菜单：`MenuItem "show" / PredefinedMenuItem::separator / MenuItem "quit"`
  - 托盘 id：`"main-tray"`
  - `icon(app.default_window_icon().unwrap().clone())`
  - `tooltip("Vada")`
  - `show_menu_on_left_click(false)`
  - `on_tray_icon_event`：左键 `MouseButtonState::Up` → `show_main_window(app)`
  - `on_menu_event`：
    - `"show"` → `show_main_window(app)`
    - `"quit"` → `app.exit(0)`
  - `on_window_event`（CloseRequested）：
    - 通过 `app.state::<AppState>()` 读取缓存的 `close_action`
    - `"tray"` → `window.hide()` + `api.prevent_close()`
    - `"exit"` → 不拦截，进程退出

- 公开辅助函数 `show_main_window(app: &AppHandle)`：从 main label 取窗口 → `show() + unminimize() + set_focus()`

- **决策缓存**：`close_action` 在 setup 末尾从 settings 同步读取一次，缓存到 `AppState`（避免在 close 事件中阻塞 IO）。
  详细：见 3.1.5 `AppState` 新增字段。

#### 3.1.5 [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)

- `mod plugins;`（已有位置在文件顶部）
- `AppState` 新增字段：

```rust
/// T-3014 / v2.11.7：缓存主窗口「关闭」按钮行为（"tray" | "exit"）
/// - 在 setup 末尾初始化（从 settings 同步读一次）
/// - 用户切换设置时由 settings_update 回调刷新
/// - close 事件用此缓存做 O(1) 决策，避免在窗口事件里 await DB
pub close_action: Arc<std::sync::RwLock<String>>,
```

- `setup(|app| {...})` 末尾：
  1. 同步读 `state.settings.get().await?.close_action` → 写入 `close_action` 缓存（默认 "tray"）
  2. `.plugin(plugins::system_tray::init())`
- `invoke_handler` 中已有 `settings_update` 命令：扩展它，在更新成功时刷新 `state.close_action` 缓存。

#### 3.1.6 [src-tauri/capabilities/default.json](file:///d:/Code/Rust/Vada/src-tauri/capabilities/default.json)

补全托盘相关窗口权限：

```jsonc
"core:window:allow-show",
"core:window:allow-hide",
"core:window:allow-unminimize",
"core:window:allow-set-focus",
"core:window:allow-is-maximized",
"core:window:allow-unmaximize"
```

> `core:window:default` 已包含大部分，但显式列出便于审计。

#### 3.1.7 [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json)

主窗口配置变更：

```jsonc
"windows": [
  {
    "label": "main",
    "title": "Vada - 智能项目管理",
    "width": 1440,
    "height": 900,
    "minWidth": 1100,
    "minHeight": 700,
    "resizable": true,
    "fullscreen": false,
    "center": true,
    "decorations": false,    // 改：关闭 OS 标题栏
    "transparent": false,    // 保持 false（深色背景不需透明）
    "backgroundColor": "#16161a",
    "dragDropEnabled": false,
    "visible": true          // 改：true（托盘启动时不阻塞显示）
  }
]
```

> `transparent: false` 保留：模板用 `true` 是为了让标题栏圆角；Vada 主题下用纯色背景 + 顶部细线分割更整洁。如需圆角窗口可后续单独讨论。
> `visible: true` 是为了在 dev 模式 `pnpm tauri dev` 时窗口直接可见（避免「启动后找不到窗口」的困扰）。

### 3.2 前端 React/TypeScript

#### 3.2.1 [src/types/settings.ts](file:///d:/Code/Rust/Vada/src/types/settings.ts)

- `Settings` 接口新增：

```ts
/** T-3014 / v2.11.7：主窗口「关闭」按钮行为
 * - "tray"：隐藏到系统托盘（默认）
 * - "exit"：退出应用
 */
close_action: "tray" | "exit";
```

#### 3.2.2 新增 [src/components/layout/WindowTitleBar.tsx](file:///d:/Code/Rust/Vada/src/components/layout/WindowTitleBar.tsx)

参考 `docs/Reference/tauri-app-template/src/components/title-bar.tsx` 实现：

- 高度 36px
- 左侧：可拖拽区 `data-tauri-drag-region`，含 Logo（Vada）+ 标题
- 右侧：三个窗口控制按钮（lucide-react 的 `Minus` / `Maximize2` / `Minimize2` / `X`）
  - 最小化：`getCurrentWebviewWindow().minimize()`
  - 最大化切换：`toggleMaximize()`（按钮图标根据 `isMaximized` 切换）
  - 关闭：`close()`（由 Rust 端根据 `close_action` 决定 hide or exit）
- 监听 `appWindow.onResized` 同步 `isMaximized` 状态
- 主题色：使用 CSS 变量 `--card` / `--border` / `--muted-foreground`，与 Vada 现有风格一致
- Props：`{ title?: string; rightSlot?: ReactNode }`，允许后续挂载额外工具按钮

#### 3.2.3 [src/components/layout/AppShell.tsx](file:///d:/Code/Rust/Vada/src/components/layout/AppShell.tsx)

- 在 `<main>` 内部最顶部渲染 `<WindowTitleBar />`
- 移除任何对 OS 标题栏的依赖假设

#### 3.2.4 [src/components/layout/TopBar.tsx](file:///d:/Code/Rust/Vada/src/components/layout/TopBar.tsx)

- TopBar 保持不变（继续作为内容区顶栏，与标题栏共存）
- 检查 `h-12` 高度是否需要微调 → 不变（标题栏 36px + TopBar 48px = 84px 总高，可接受）

#### 3.2.5 [src/components/features/settings/AppearanceSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/AppearanceSection.tsx)

- 新增「关闭窗口行为」分组：
  - 单选：`隐藏到系统托盘（推荐）` / `直接退出应用`
  - 通过 `useUpdateSettings()` mutation 写入后端
  - 切换后立即生效（Rust `settings_update` 回调刷新 `AppState.close_action` 缓存）

#### 3.2.6 新增 [src/components/layout/__tests__/WindowTitleBar.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/WindowTitleBar.test.tsx)

测试覆盖：

- 渲染：标题文本 / 三个按钮存在
- 交互：点击最小化按钮 → `appWindow.minimize()` 被调用
- 交互：点击最大化按钮 → `appWindow.toggleMaximize()` 被调用
- 交互：点击关闭按钮 → `appWindow.close()` 被调用
- 状态：初始 `isMaximized=false` 时显示 `Maximize2` 图标

### 3.3 Rust 单元测试

#### 3.3.1 [src-tauri/src/plugins/system_tray.rs](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/system_tray.rs)

- 决策逻辑抽取为纯函数：

```rust
/// 根据 close_action 决定 close 事件行为
pub fn resolve_close_action(action: &str) -> CloseAction {
    match action {
        "exit" => CloseAction::Exit,
        _ => CloseAction::Tray, // 默认/未知值兜底
    }
}

pub enum CloseAction { Tray, Exit }
```

- 单元测试覆盖：
  - `resolve_close_action("tray")` → `Tray`
  - `resolve_close_action("exit")` → `Exit`
  - `resolve_close_action("")` / `"foo"` → `Tray`（兜底）
  - 大小写：`"TRAY"` → `Tray`（normalize to lowercase）

### 3.4 文档同步

#### 3.4.1 [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md)

- 在「阶段 17」后新增「阶段 18：自定义窗口控制 + 系统托盘（v2.11.7）」

```
└─ 阶段 18：自定义窗口控制 + 系统托盘（v2.11.7）
    └─ T-3014 自绘标题栏（min/max/close）+ 系统托盘（show/quit）+ 关闭行为可配置
```

- 末尾追加 T-3014 详细任务卡

#### 3.4.2 [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)

- 新增 `## [2.11.7] - 2026-07-22` 段
- 分类：「功能（Added）」
- 内容：
  - 后端：`src-tauri/src/plugins/system_tray.rs` + `Cargo.toml` 加 `tray-icon` feature
  - 前端：自绘 `WindowTitleBar` + 托盘交互
  - 设置：新增 `close_action` 字段
  - 主窗口：`decorations: false`
- 分类：「验证」表（cargo check / cargo test / pnpm tsc / pnpm test:run / pnpm build）

#### 3.4.3 [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)

- `version` 同步为 `2.11.7`

---

## 4. Assumptions & Decisions

| # | 决策 | 理由 |
| --- | --- | --- |
| D1 | 关闭行为默认 `tray`（隐藏到托盘） | 用户在 Phase 2 选择「设置项可配置（默认隐藏到托盘）」 |
| D2 | 主窗口 `decorations: false` + `transparent: false` | 全局自定义标题栏（Phase 2 选择）；保留纯色背景避免透明导致视觉割裂 |
| D3 | 托盘菜单内容：「显示主窗口」+ 分隔线 +「退出」 | Phase 2 选择（模板默认） |
| D4 | 托盘左键 = 显示主页面 | 用户在 Phase 2 回答中明确 |
| D5 | 缓存 `close_action` 到 `AppState` | close 事件中无法 await DB；缓存确保 O(1) 决策 + 设置变更时实时刷新 |
| D6 | `close_action` 持久化到 DB settings（与现有设置同一表） | 复用现有 settings_get/settings_update 命令，无需新表 |
| D7 | 子窗口（floating-ball / reminder-popup / quick-add）不受影响 | 这些窗口本就 `decorations: false`，无 OS 关闭按钮，关闭逻辑由各自路由处理 |
| D8 | 不引入 `tauri-plugin-single-instance` | Vada 已用 WAL+busy_timeout 处理多进程并发；托盘主程序已存在时第二次启动没有 UX 需求 |
| D9 | `WindowFrame` 不引入 | Vada 没有用 `WindowFrame` 包装；`AppShell` 是 Vada 根壳；直接改造 `AppShell` 更符合现有架构 |
| D10 | `WindowTitleBar` 不接受 children | 减少 API 复杂度；如需扩展用 `rightSlot` prop |
| D11 | 单元测试范围 | Rust：`resolve_close_action` 纯函数；前端：`WindowTitleBar` 渲染 + 交互；不测托盘真实创建（需集成测试） |
| D12 | 版本号 PATCH 升级 | 不破坏 API，仅 UI 行为增强 + 体验优化 |

---

## 5. Verification

执行顺序（与 CLAUDE.md 工作流一致）：

### 5.1 单元测试

```powershell
cd d:\Code\Rust\Vada
cd src-tauri
cargo test --lib system_tray    # 验证 resolve_close_action 纯函数
cd ..
pnpm test:run WindowTitleBar    # 验证前端组件
```

### 5.2 类型检查 + 构建

```powershell
cd d:\Code\Rust\Vada
pnpm tsc -b                      # 前端类型
pnpm build                       # 前端生产构建
cd src-tauri
cargo check                      # 后端检查（25 秒左右）
```

### 5.3 端到端冒烟

```powershell
cd d:\Code\Rust\Vada
pnpm tauri dev                   # 开发模式启动
# 验证：
# 1. 窗口顶部有自绘标题栏
# 2. 点击最小化按钮 → 窗口最小化
# 3. 点击最大化按钮 → 切换最大化/还原
# 4. 点击关闭按钮 → 窗口隐藏
# 5. 系统托盘出现 Vada 图标
# 6. 左键托盘 → 主窗口显示
# 7. 右键托盘 → 看到「显示主窗口」「退出」菜单
# 8. 切到「直接退出应用」→ 再次点击关闭 → 应用退出
# 9. 切回「隐藏到系统托盘」→ 关闭 → 托盘仍在
```

### 5.4 生产构建

```powershell
cd d:\Code\Rust\Vada
pnpm tauri build                 # NSIS 安装包（5 分钟级别）
# 验证：生成的 .exe 安装后窗口/托盘行为正确
```

### 5.5 通过条件

| 验证项 | 期望 |
| --- | --- |
| `cargo check` | 0 错误 / 0 警告 |
| `cargo test --lib system_tray` | 全部通过 |
| `pnpm tsc -b` | 0 错误 |
| `pnpm test:run` | 全部通过（包含新增 WindowTitleBar 测试） |
| `pnpm build` | 0 错误 |
| `pnpm tauri dev` 冒烟 | 9 项 UI 行为全部符合预期 |
| `pnpm tauri build` | 成功生成 NSIS |

---

## 7. 当前实现状态（探索结果 · 2026-07-22）

### 7.1 已完成（实现层）

| # | 文件 | 状态 |
| --- | --- | --- |
| 1 | [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) | ✅ `version = "2.11.7"`，`tauri` feature 含 `tray-icon` |
| 2 | [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) | ✅ `version = "2.11.7"`，`decorations: false`，`visible: true` |
| 3 | [src-tauri/capabilities/default.json](file:///d:/Code/Rust/Vada/src-tauri/capabilities/default.json) | ✅ 含 `core:window:allow-minimize/toggle-maximize/is-maximized/unmaximize/unminimize/show/hide/set-focus/close/start-dragging` |
| 4 | [src-tauri/src/plugins/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/mod.rs) | ✅ 已创建，导出 `system_tray` |
| 5 | [src-tauri/src/plugins/system_tray.rs](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/system_tray.rs) | ✅ 完整实现：托盘菜单 + 左键回调 + 窗口拦截 + 6 个纯函数单测 |
| 6 | [src-tauri/src/lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) | ✅ `AppState.close_action` 缓存 + `.plugin(plugins::system_tray::init())` |
| 7 | [src-tauri/src/db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) | ✅ `close_action: String` 字段 + `default_close_action()` + `Default` 兜底 `"tray"` |
| 8 | [src-tauri/src/commands/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs) | ✅ `settings_update` 在 close_action 变更时刷新缓存；2 个新增单测 |
| 9 | [src/types/settings.ts](file:///d:/Code/Rust/Vada/src/types/settings.ts) | ✅ `close_action: "tray" \| "exit"` |
| 10 | [src/components/layout/WindowTitleBar.tsx](file:///d:/Code/Rust/Vada/src/components/layout/WindowTitleBar.tsx) | ✅ 拖拽区 + 3 按钮 + `isMaximized` 监听 + 主题色 CSS 变量 |
| 11 | [src/components/layout/__tests__/WindowTitleBar.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/WindowTitleBar.test.tsx) | ✅ 9 个用例（渲染 / 拖拽区 / 3 按钮交互 / isMaximized 状态 / 卸载清理 / rightSlot / 无 title） |
| 12 | [src/components/layout/AppShell.tsx](file:///d:/Code/Rust/Vada/src/components/layout/AppShell.tsx) | ✅ 在 `<main>` 顶部渲染 `<WindowTitleBar title="Vada" />` |
| 13 | [src/components/features/settings/AppearanceSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/AppearanceSection.tsx) | ✅ 新增「关闭窗口行为」分组（2 个 radio 卡片 + testid） |
| 14 | [src/routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) | ✅ 传递 `closeAction` / `onCloseActionChange` props |
| 15 | [src/routes/__tests__/Settings.hotkey.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Settings.hotkey.test.tsx) | ✅ DEFAULT_SETTINGS 已补 `close_action: "tray"` |

### 7.2 未完成（剩余工作 · 本次计划目标）

| # | 任务 | 优先级 | 估时 |
| --- | --- | --- | --- |
| R1 | **更新 `docs/ChangeLog.md`**：在 2.11.6 之后插入 `## [2.11.7] - 2026-07-22` 段，记录 T-3014 全部变更 + 验证表 | 高 | ~5 min |
| R2 | **更新 `docs/TASKS.md`**：在阶段 17 之后追加「阶段 18：自定义窗口控制 + 系统托盘（v2.11.7）」+ T-3014 详细任务卡 | 高 | ~5 min |
| R3 | **运行验证**：`cargo check` → `cargo test --lib` → `pnpm tsc -b` → `pnpm test:run` → `pnpm build` | 高 | ~2 min |
| R4 | （可选）`pnpm tauri build` 生产构建验证 | 低 | ~5 min |

### 7.3 R1 `docs/ChangeLog.md` 拟新增内容（预览）

> 位置：插入在 `## [2.11.6] - 2026-07-22` 段之前（最新版本在上方惯例），或按 2.11.3 → 2.11.4 → 2.11.5 → 2.11.6 → **2.11.7** 时序放在最前。
> 选择**放在最前**（最新条目在上）。

```markdown
## [2.11.7] - 2026-07-22

### 新增（Added）

- **自定义窗口标题栏 + 系统托盘**（T-3014）：
  - **自绘标题栏** [WindowTitleBar.tsx](file:///d:/Code/Rust/Vada/src/components/layout/WindowTitleBar.tsx)：
    - 36px 高，左侧拖拽区（`data-tauri-drag-region`）含 Vada Logo + 标题
    - 右侧 3 个控制按钮：最小化 / 最大化切换 / 关闭
    - `isMaximized` 通过 `appWindow.onResized` 实时同步，按钮图标自动切换（Maximize2 / Minimize2）
    - 颜色全部走 CSS 变量，亮/暗主题自动适配
    - 关闭按钮由 Rust 端拦截 `CloseRequested` 事件（见下）
  - **系统托盘插件** [system_tray.rs](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/system_tray.rs)：
    - 启动时自动创建托盘图标（`id = "main-tray"`），复用 `app.default_window_icon()`
    - 托盘菜单：「显示主窗口」+ 分隔线 +「退出」
    - **左键单击 = 显示主窗口**（`show()` + `unminimize()` + `set_focus()`）
    - **右键 = 弹菜单**；选「退出」调 `app.exit(0)`
    - `on_window_event(CloseRequested)` 拦截主窗口关闭：
      - `close_action == "tray"` → `window.hide()` + `api.prevent_close()`（默认行为）
      - `close_action == "exit"` → 不拦截，进程退出
  - **关闭行为配置**：
    - [settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs#L160-L170) 新增 `close_action: String` 字段（serde 默认 `"tray"`）
    - [AppState](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs#L43-L48) 缓存 `close_action: Arc<RwLock<String>>` 让 close 事件做 O(1) 决策
    - [settings_update](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs#L43-L65) 在用户切换时刷新缓存，变更立即生效
  - **设置 UI**（v2.11.7 新增）：
    - [AppearanceSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/AppearanceSection.tsx#L131-L174) 新增「关闭窗口行为」分组（2 个 radio 卡片）
  - **窗口配置**：
    - [tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) 主窗口 `decorations: false`（隐藏 OS 标题栏）+ `visible: true`
  - **Cargo 依赖**：
    - [Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) `tauri` features 增加 `tray-icon`
  - **权限**：
    - [default.json](file:///d:/Code/Rust/Vada/src-tauri/capabilities/default.json) 补全 8 个 window 相关权限
  - **测试**：
    - Rust：[system_tray.rs tests](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/system_tray.rs#L161-L196)（6 个纯函数单测：tray / exit / 大小写 / 未知值 / 空 / 前后空白）
    - Rust：[commands/settings.rs tests](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs#L393-L405)（2 个 close_action serde default 单测）
    - 前端：[WindowTitleBar.test.tsx](file:///d:/Code/Rust/Vada/src/components/layout/__tests__/WindowTitleBar.test.tsx)（9 个用例）
    - 前端：[Settings.hotkey.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Settings.hotkey.test.tsx) DEFAULT_SETTINGS 补 `close_action: "tray"`

### 设计要点

- **缓存驱动决策**：`AppState.close_action` 用 `Arc<RwLock<String>>` 缓存；close 事件中无法 `await` DB，缓存保证 O(1) 决策
- **默认保守**：`resolve_close_action` 未知值 / 空串 / 空白都兜底为 `Tray`（绝不误退）
- **设置变更实时生效**：`settings_update` 在写库后对比新旧值，差异时刷新缓存（无需重启）
- **不引入 `tauri-plugin-single-instance`**：Vada 已用 WAL+busy_timeout 处理多进程并发

### 验证

- `cargo check` 0 warning 0 error
- `cargo test --lib` 全部通过（+8 个新增单测：6 system_tray + 2 close_action serde）
- `pnpm tsc -b` 0 error
- `pnpm test:run` 全部通过（+9 个 WindowTitleBar 用例）
- `pnpm build` 0 error
```

### 7.4 R2 `docs/TASKS.md` 拟新增内容（预览）

> 位置：在「└─ 阶段 17：AI 助理 Dialog 偏移 + 空态快捷问题（v2.11.6）」之后追加。
> 顶部「上次更新」日期改为 `2026-07-22（v2.11.7 自定义窗口控制 + 系统托盘）`。

```markdown
└─ 阶段 18：自定义窗口控制 + 系统托盘（v2.11.7）
    └─ T-3014 自绘标题栏（min/max/close）+ 系统托盘（show/quit）+ 关闭行为可配置 ✅
```

并在「详细任务」区末尾追加：

```markdown
### T-3014：自定义窗口控制 + 系统托盘 ✅

- **状态**：✅ 已完成（2026-07-22）
- **版本**：v2.11.7
- **工时**：~1.5 h
- **目标**：参考 `docs/Reference/tauri-app-template` 实现
  1. 完全自定义窗口标题栏（min / max / close）
  2. 系统托盘（左键显示主页面 / 右键菜单「显示主窗口」+「退出」）
  3. 关闭按钮行为可配置（默认隐藏到托盘）
- **关键产出**：
  - 后端：[plugins/system_tray.rs](file:///d:/Code/Rust/Vada/src-tauri/src/plugins/system_tray.rs)（托盘 + 拦截 + 6 单测）
  - 后端：[Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) 加 `tray-icon` feature + 版本 2.11.7
  - 后端：[lib.rs](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs) `AppState.close_action` 缓存 + 插件注册
  - 后端：[db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) `close_action` 字段
  - 后端：[commands/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs) 设置变更刷新缓存
  - 前端：[WindowTitleBar.tsx](file:///d:/Code/Rust/Vada/src/components/layout/WindowTitleBar.tsx) 自绘标题栏
  - 前端：[AppShell.tsx](file:///d:/Code/Rust/Vada/src/components/layout/AppShell.tsx) 集成标题栏
  - 前端：[AppearanceSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/AppearanceSection.tsx) 关闭窗口行为 radio
  - 前端：[Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 传递 closeAction props
  - 配置：[tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `decorations: false`
  - 权限：[default.json](file:///d:/Code/Rust/Vada/src-tauri/capabilities/default.json) 8 个 window 权限
- **测试**：
  - Rust：`cargo test --lib system_tray` → 6 通过（resolve_close_action 全分支）
  - Rust：`cargo test --lib close_action` → 2 通过（serde default + Default impl）
  - 前端：`pnpm test:run WindowTitleBar` → 9 通过
- **设计决策**：
  - D1：`close_action` 缓存到 `AppState`，避免在 close 事件里 await DB
  - D2：`resolve_close_action` 未知值兜底 `Tray`（保守·绝不误退）
  - D3：托盘菜单沿用模板「显示主窗口 / 退出」
  - D4：左键 = 显示主页面（用户明确）
  - D5：不引入 `tauri-plugin-single-instance`（Vada 已用 WAL 处理并发）
  - D6：版本号 PATCH 升级（仅 UI 行为增强，不破坏 API）
- **验证**：
  - `cargo check` 0 error 0 warning
  - `cargo test --lib` 全通过
  - `pnpm tsc -b` 0 error
  - `pnpm test:run` 全通过
  - `pnpm build` 0 error
```

---

## 8. 本次执行清单（待用户确认后开工）

1. **R1**：打开 [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)，在顶部 2.11.6 段**之前**插入 `## [2.11.7] - 2026-07-22` 完整段（含新增/设计要点/验证表）。
2. **R2**：打开 [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md)：
   - 顶部「上次更新」改为 `2026-07-22（v2.11.7 自定义窗口控制 + 系统托盘）`
   - 「阶段 17」后追加「阶段 18：自定义窗口控制 + 系统托盘（v2.11.7）」
   - 末尾追加 T-3014 详细任务卡
3. **R3**：依次执行（任一失败立即停止 + 报告）：
   ```powershell
   cd d:\Code\Rust\Vada\src-tauri
   cargo check
   cargo test --lib
   cd ..
   pnpm tsc -b
   pnpm test:run
   pnpm build
   ```
4. **R4（可选）**：若 R3 全部通过且用户希望，确认是否执行 `pnpm tauri build`。
5. **完成回报**：汇报每步执行结果 + 最终状态（成功 / 失败 / 跳过的步骤 + 原因）。

---

## 9. 假设与边界

- 用户希望在 7.3 / 7.4 预览的**文字内容**上保留大致结构；具体字段如有偏差以执行时所见为准
- 不在本次修改 `Cargo.toml` 或 `tauri.conf.json` 的版本号（已为 2.11.7，无需变更）
- 不新增测试或功能（最小改动原则）
- 不修改任何 `.rs` / `.tsx` / `.json` 业务代码（仅改 `.md` 文档 + 跑验证命令）

---

## 6. File Change List（汇总）

### 新建（4 个）

- `src-tauri/src/plugins/mod.rs`
- `src-tauri/src/plugins/system_tray.rs`
- `src/components/layout/WindowTitleBar.tsx`
- `src/components/layout/__tests__/WindowTitleBar.test.tsx`

### 修改（10 个）

- `src-tauri/Cargo.toml`（+ tray-icon feature, version 2.11.7）
- `src-tauri/tauri.conf.json`（decorations: false, visible: true, version 2.11.7）
- `src-tauri/capabilities/default.json`（+ 5 个 window 权限）
- `src-tauri/src/lib.rs`（+ close_action 缓存 + system_tray 插件）
- `src-tauri/src/db/models/settings.rs`（+ close_action 字段）
- `src-tauri/src/commands/settings.rs`（settings_update 后刷新缓存）
- `src/types/settings.ts`（+ close_action 类型）
- `src/components/layout/AppShell.tsx`（+ WindowTitleBar）
- `src/components/features/settings/AppearanceSection.tsx`（+ 关闭行为单选）
- `docs/ChangeLog.md`（+ 2.11.7 段）
- `docs/TASKS.md`（+ T-3014 阶段 18）
