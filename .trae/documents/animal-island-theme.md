# 新增 animal-island（动森风格）主题

## Context（背景）

用户希望参考 `docs/Reference/ThinkFlow` 的 UI 设计，为 Vada 增加一套「动森风格」(animal-island) 主题。要求：
1. **保留现有主题**（浅色 / 深色 / 跟随系统），新增一套独立风格
2. **图标也使用动森图标**（非仅配色变更）
3. 图标替换范围：主导航 + 任务侧边栏 + 设置侧栏

ThinkFlow 的动森风格核心要素（来自 [docs/Reference/ThinkFlow/CLAUDE.md](file:///d:/Code/Rust/Vada/docs/Reference/ThinkFlow/CLAUDE.md) 与 [thinkflow/src/index.css](file:///d:/Code/Rust/Vada/docs/Reference/ThinkFlow/thinkflow/src/index.css)）：
- 暖色调配色：背景 `#f8f8f0` 暖白 / 前景 `#725d42` 暖棕 / 主色 `#19c8b9` 青绿 / 卡片奶油色 / 边框木色
- 大圆角：12-24px
- 圆润字体：Nunito / Zen Maru Gothic
- 自定义光标：PNG 光标（arrow / pointer / text / cursor-sm）
- 动森图标：来自 npm 包 `animal-island-ui`（`icon-chat` / `icon-variant` / `icon-miles` 等 11 个命名图标 + 海量 item-*.png）

**关键事实**：`animal-island-ui@1.4.0` 的 peerDependencies 为 `react: >=17.0.0`、`react-dom: >=17.0.0`、`classnames: ^2.5.1` — **兼容本项目 React 18**。但该包为 Tailwind v4 构建，其全局样式 (`animal-island-ui/style`) 与本项目 Tailwind v3 冲突，**不得全局导入**。

## Approach（推荐方案）

采用「CSS 变量主题 + 局部动森图标」混合方案，不替换组件库：

1. **CSS 主题层**：在 [src/styles/globals.css](file:///d:/Code/Rust/Vada/src/styles/globals.css) 新增 `.theme-animal-island` class，用 HSL 格式覆盖全部 CSS 变量（与现有 `:root` / `.dark` 同机制），并应用大圆角、圆润字体、自定义光标。
2. **主题状态**：扩展 [src/stores/ui.ts](file:///d:/Code/Rust/Vada/src/stores/ui.ts) 的 `theme` 类型加 `"animal-island"`，`applyThemeClass` 处理新 class 的增删。
3. **动森图标**：安装 `animal-island-ui` + `classnames`，新建 `ThemedNavIcon` 包装组件，按当前主题在 lucide 图标与动森 `<Icon>` 之间切换。
4. **光标资源**：从参考项目复制 4 个 PNG 光标到 `public/cursors/`，CSS 中按主题应用。
5. **设置入口**：[AppearanceSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/AppearanceSection.tsx) 主题选择器从 3 项扩为 4 项（加「动森」）。

后端 `settings.theme` 字段已是 `String`，且主题实际由前端 Zustand 管理（非后端驱动），**无需后端 schema 变更**。

## 详细步骤

### Step 1：安装依赖

```bash
pnpm add animal-island-ui classnames
```

- `animal-island-ui` peer dep 仅 react >=17 / react-dom >=17 / classnames，与 React 18 兼容
- **不**导入 `animal-island-ui/style`（避免 Tailwind v4 全局 CSS 污染）
- 仅使用 `Icon` 组件与 `IconName` 类型

### Step 2：复制光标资源

从 `docs/Reference/ThinkFlow/thinkflow/public/cursors/` 复制 4 个文件到 `public/cursors/`：
- `cursor-sm.png`（默认光标，1365 B）
- `pointer.png`（手型，209 B）
- `text.png`（文本光标，126 B）
- `arrow.png`（箭头，225 B）

### Step 3：CSS 主题（[src/styles/globals.css](file:///d:/Code/Rust/Vada/src/styles/globals.css)）

在 `@layer base` 的 `.dark { ... }` 块之后，新增 `.theme-animal-island` 块。所有色值由 ThinkFlow hex/rgb 换算为 HSL（与现有变量格式一致 `H S L`）：

| 变量 | HSL 值 | 来源 |
|---|---|---|
| `--background` | `60 36% 96%` | `#f8f8f0` 暖白 |
| `--foreground` | `34 27% 35%` | `#725d42` 暖棕 |
| `--card` / `--popover` | `50 60% 92%` | `rgb(247,243,223)` 奶油 |
| `--primary` / `--ring` | `175 78% 44%` | `#19c8b9` 青绿 |
| `--secondary` / `--muted` | `40 44% 89%` | `#f0e8d8` 浅棕 |
| `--muted-foreground` | `37 15% 56%` | `#9f927d` 灰棕 |
| `--accent` | `220 47% 81%` | `#B7C6E5` 浅蓝 |
| `--destructive` | `0 68% 62%` | `#e05a5a` 红 |
| `--border` / `--input` | `41 24% 69%` | `#c4b89e` 木色 |
| `--sidebar` | `50 60% 92%` | 同 card |
| `--sidebar-foreground` | `34 27% 35%` | 同 foreground |
| `--sidebar-accent` | `40 44% 89%` | 同 secondary |
| `--sidebar-border` | `41 24% 69%` | 同 border |
| `--radius` | `1rem` (16px) | 大圆角（原 0.5rem） |

状态色（`--status-todo` 等）复用现有 `:root` 浅色值（莫兰迪色系在暖底上协调，无需重写）。

字体覆盖（仅 sans，不动 serif/mono）：
```css
.theme-animal-island {
  font-family: 'Nunito', 'Segoe UI Rounded', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
```
> Windows 自带 `Segoe UI Rounded`，无需联网加载字体（遵循 CLAUDE.md「避免远程加载 Google Fonts」）。`Nunito` 列首位以便未来本地打包。

光标（在 `@layer base` 内）：
```css
.theme-animal-island,
.theme-animal-island * {
  cursor: url('/cursors/cursor-sm.png') 2 0, auto !important;
}
.theme-animal-island button,
.theme-animal-island a,
.theme-animal-island [role="button"] {
  cursor: url('/cursors/pointer.png') 2 0, pointer !important;
}
.theme-animal-island input,
.theme-animal-island textarea {
  cursor: url('/cursors/text.png') 2 0, text !important;
}
```

### Step 4：主题 store（[src/stores/ui.ts](file:///d:/Code/Rust/Vada/src/stores/ui.ts)）

- `theme` 类型：`"light" | "dark" | "system"` → `"light" | "dark" | "system" | "animal-island"`
- `applyThemeClass` 扩展：
  ```ts
  export function applyThemeClass(theme: Theme) {
    const root = document.documentElement;
    if (theme === "animal-island") {
      root.classList.remove("dark");
      root.classList.add("theme-animal-island");
      return;
    }
    root.classList.remove("theme-animal-island");
    const isDark = theme === "dark" ||
      (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    root.classList.toggle("dark", isDark);
  }
  ```
- 默认值 `theme: "dark"` 不变

### Step 5：ThemedNavIcon 包装组件（新建 [src/components/ui/ThemedNavIcon.tsx](file:///d:/Code/Rust/Vada/src/components/ui/ThemedNavIcon.tsx)）

```tsx
import { Icon, type IconName } from "animal-island-ui";
import type { LucideIcon } from "lucide-react";
import { useUIStore } from "@/stores/ui";

interface Props {
  lucide: LucideIcon;
  /** 动森图标名；不传则始终用 lucide */
  acName?: IconName;
  /** lucide 图标的 className（如 "h-5 w-5"） */
  className?: string;
  /** 动森图标尺寸 px（默认 20） */
  acSize?: number;
}

export function ThemedNavIcon({ lucide: Lucide, acName, className, acSize = 20 }: Props) {
  const isAnimal = useUIStore((s) => s.theme === "animal-island");
  if (isAnimal && acName) {
    return <Icon name={acName} size={acSize} />;
  }
  return <Lucide className={className} />;
}
```

> **风险兜底**：若 `<Icon name=...>` 在未导入 `animal-island-ui/style` 时无法正常渲染（依赖其全局 CSS），则改为从 `node_modules/animal-island-ui/` 提取图标资源（PNG/SVG）到 `public/icons/animal-island/`，用 `<img src=... width={acSize} height={acSize} />` 渲染，彻底脱离包的 React 组件与 CSS。

### Step 6：三个导航组件接入

每个组件的 items 数组新增可选 `acName` 字段，渲染处用 `<ThemedNavIcon>` 替换原 `<Icon className=... />`。

**[PrimaryNav.tsx](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx)**（[L54-62](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx#L54-L62) items 数组 + [L166](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx#L166) 渲染 + [L188](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx#L188) AI + [L202](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx#L202) 搜索 + [L131](file:///d:/Code/Rust/Vada/src/components/layout/PrimaryNav.tsx#L131) 设置菜单）：

| 项 | lucide | acName |
|---|---|---|
| 工作台 | LayoutDashboard | icon-map |
| 任务台 | CheckSquare | icon-variant |
| 项目 | Folder | icon-diy |
| 日历 | Calendar | icon-design |
| 复盘 | Brain | icon-critterpedia |
| 报告 | FileText | （无，保留 lucide） |
| AI助理 | Bot | icon-chat |
| 搜索 | Search | （无，保留 lucide） |
| 设置（菜单） | Settings | icon-critterpedia |

**[TasksSecondaryPanel.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx)**（[L35-48](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx#L35-L48) items + bottomItems + [L93](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx#L93) / [L177](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx#L177) 渲染）：

| 项 | lucide | acName |
|---|---|---|
| 全部任务 | ListTodo | icon-variant |
| 今天 | Calendar | icon-design |
| 收件箱 | Inbox | icon-shopping |
| 本周 | CalendarDays | icon-design |
| 进行中 | PlayCircle | icon-miles |
| 已完成 | CheckCheck | （无） |
| 垃圾桶 | Trash2 | （无） |

**[SettingsSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx)**（[L62-83](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx#L62-L83) CATEGORIES + [L113](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx#L113) 渲染）：

| 项 | lucide | acName |
|---|---|---|
| 通用 | SlidersHorizontal | （无） |
| 个人资料 | UserCircle | （无） |
| 数据与备份 | Database | （无） |
| AI 配置 | Sparkles | icon-chat |
| 任务状态 | ListChecks | icon-variant |
| 专注计时 | Timer | icon-miles |
| 快捷键 | Keyboard | （无） |
| 通知 | Bell | （无） |
| 外观 | Palette | icon-design |
| API 接入 | Plug | （无） |
| CLI 工具 | Terminal | （无） |
| AI 助理 | Bot | icon-chat |
| MCP 工具 | Cable | （无） |
| 关于 | Info | icon-critterpedia |

> 动森图标为彩色（自带配色，非单色），不受 `text-primary` / `text-muted-foreground` 影响。激活态改由 `bg-primary/15` 背景传达，符合动森美学。

### Step 7：AppearanceSection 增加「动森」选项（[AppearanceSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/AppearanceSection.tsx)）

- `Props.theme` 类型加 `"animal-island"`；`onThemeChange` 同步
- 主题按钮 grid 由 `grid-cols-3` 改 `grid-cols-2`（2×2 布局 4 个按钮）
- 第 4 个按钮：标签「动森」，`onClick={() => onThemeChange("animal-island")}`
- [Settings.tsx L194-204](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx#L194-L204) 无需改（`theme`/`setTheme` 已从 useUIStore 来）

### Step 8：测试（先写测试，CLAUDE.md 原则 3）

1. **新建** [src/stores/__tests__/ui.test.ts](file:///d:/Code/Rust/Vada/src/stores/__tests__/ui.test.ts)：
   - `applyThemeClass("animal-island")` → html 含 `.theme-animal-island`、不含 `.dark`
   - `applyThemeClass("dark")` → html 含 `.dark`、不含 `.theme-animal-island`
   - `applyThemeClass("light")` → 两者都不含
2. **新建** [src/components/ui/__tests__/ThemedNavIcon.test.tsx](file:///d:/Code/Rust/Vada/src/components/ui/__tests__/ThemedNavIcon.test.tsx)：
   - 默认主题渲染 lucide 图标（传 `lucide={LayoutDashboard}`）
   - `theme="animal-island"` 且传 `acName` → 渲染 `animal-island-ui` 的 Icon
   - `theme="animal-island"` 但未传 `acName` → 仍渲染 lucide（兜底）
3. **新建** [src/components/features/settings/__tests__/AppearanceSection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/AppearanceSection.test.tsx)：
   - 渲染 4 个主题按钮（浅色/深色/跟随系统/动森）
   - 点击「动森」→ `onThemeChange("animal-island")` 被调用
4. **更新现有 mock**：[Tasks.test.tsx L190](file:///d:/Code/Rust/Vada/src/routes/__tests__/Tasks.test.tsx#L190) 与 [ProjectDetail.test.tsx L217](file:///d:/Code/Rust/Vada/src/routes/__tests__/ProjectDetail.test.tsx#L217) 的 `setTheme: () => {}` mock 若 TS 报类型错则同步加 `"animal-island"` 联合类型。

### Step 9：验证

```bash
pnpm tsc -b                    # 0 错误
pnpm test:run                  # 含新增测试全绿
cargo check                    # 后端无变更，确认无回归
pnpm tauri dev                 # 手动验证：
# 1. 设置 → 外观 → 点「动森」→ 配色变暖、圆角变大、光标变 PNG
# 2. 主导航图标变为动森图标（工作台=地图、任务台=变体、AI=对话等）
# 3. 任务侧栏 + 设置侧栏图标同步切换
# 4. 切回浅色/深色 → 图标恢复 lucide、配色恢复
# 5. 重启应用 → 主题持久（Zustand persist）
pnpm tauri build               # 生产打包
```

### Step 10：文档与版本号（CLAUDE.md 原则 7/10）

- 版本 `2.27.1` → `2.28.0`（MINOR，新功能），同步 3 处：
  - [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) `version`
  - [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) `package.version`
  - [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 新增 `## [2.28.0]` 条目
- [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) 新增任务条目（T-3102 动森主题）
- [docs/PLAN.md](file:///d:/Code/Rust/Vada/docs/PLAN.md) §七 新增决策记录 **D-148：animal-island 主题（CSS 变量 + 局部动森图标）**
- README.md 检查：若提及主题数需同步（当前未提及，无需改）

## 风险与兜底

| 风险 | 等级 | 兜底 |
|---|---|---|
| `animal-island-ui` 的 `<Icon>` 依赖其全局 CSS 才能渲染 | 中 | Step 5 兜底：从 node_modules 提取图标资源用 `<img>` 渲染，脱离包的 React 组件 |
| 动森图标为彩色，与 nav 激活态 `text-primary` 不联动 | 低 | 激活态由 `bg-primary/15` 背景传达，可接受 |
| `classnames` 未安装导致包运行时报错 | 低 | Step 1 一并安装 `classnames` |
| 光标 `!important` 全局覆盖影响交互 | 低 | 仅在 `.theme-animal-island` 作用域内生效；切回其他主题自动失效 |
| 动森主题下子窗口（QuickAdd/Reminder/FloatingBall）透明背景 | 低 | 透明背景规则基于 `html.floating-ball-window` 等 class，与主题 class 正交，不冲突 |

## 关键文件清单

**新增**：
- `public/cursors/{cursor-sm,pointer,text,arrow}.png`
- `src/components/ui/ThemedNavIcon.tsx`
- `src/stores/__tests__/ui.test.ts`
- `src/components/ui/__tests__/ThemedNavIcon.test.tsx`
- `src/components/features/settings/__tests__/AppearanceSection.test.tsx`

**修改**：
- `package.json`（+animal-island-ui, +classnames）
- `src/styles/globals.css`（+.theme-animal-island 块 + 光标）
- `src/stores/ui.ts`（theme 类型 + applyThemeClass）
- `src/components/layout/PrimaryNav.tsx`（items +acName + ThemedNavIcon）
- `src/components/features/tasks/TasksSecondaryPanel.tsx`（items +acName + ThemedNavIcon）
- `src/components/features/settings/SettingsSidebar.tsx`（CATEGORIES +acName + ThemedNavIcon）
- `src/components/features/settings/AppearanceSection.tsx`（4 主题按钮）
- `docs/ChangeLog.md` / `docs/TASKS.md` / `docs/PLAN.md` / `src-tauri/tauri.conf.json` / `src-tauri/Cargo.toml`
