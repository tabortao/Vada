# 悬浮球 tooltip 截断 + 任务右键菜单智能翻转（v2.25.1）

> 制定日期：2026-07-28 14:52
> 作者：MiniMax-M3
> 关联 issue：用户反馈 2 项 UI 体验问题

---

## Context（背景与目标）

### 问题 1：任务悬浮球（FloatingBall）长任务名显示滚动条

**复现路径**：启动任意任务的专注（番茄钟或自由计时）→ 悬浮球子窗口弹出 → 鼠标 hover 悬浮球 → 弹出 "正在计时：{任务名}" tooltip → 当任务名超过 ~10 个中文字符时，**悬浮球子窗口周边出现水平/垂直滚动条**

**根因**（[`src/routes/FloatingBall.tsx:386`](file:///d:/Code/Rust/Vada/src/routes/FloatingBall.tsx#L386)）：

- tooltip 使用 `whitespace-nowrap`（强制单行）+ `absolute left-full`（球体右侧展开）
- 悬浮球子窗口固定为 **240x240**（[`src-tauri/src/commands/floating_ball.rs:35`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/floating_ball.rs#L35) `inner_size(240.0, 240.0)`）
- 任务名过长 → tooltip 横向溢出 240px 窗口边界 → OS / Tauri webview 显示水平滚动条
- 同样的问题也会在垂直方向（任务名含换行符时）

**用户原话**：「悬浮球周边不能显示别的，多的信息内容是不是可以新的窗口来显示？」

**设计决策**：
- 悬浮球定位为"极简计时器"，新开窗口会破坏其轻量定位
- 解决方案：**限制 tooltip 宽度 + 单行截断**（`max-w-[200px] truncate`），完整任务名通过 `title` 属性展示
- 任务详情本身已有 `TaskDetailPanel`（点击标题打开），无需重复窗口

### 问题 2：任务台右下角任务右键菜单被遮挡

**复现路径**：任务台（/tasks）滚动到列表底部 → 右键点击最底部的任务 → 右键菜单向下展开 → 菜单下半部分被视口底/任务列表边界**遮挡**

**根因**（[`src/components/features/tasks/TaskContextMenu.tsx:234-242`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskContextMenu.tsx#L234-L242)）：

- `TaskContextMenu` 用 `position: fixed` + 鼠标坐标 `pos.x, pos.y` 定位（自定义 `handleContextMenu`）
- 菜单**顶部**对齐 `pos.y`（向下展开）
- 鼠标在视口下半部时，菜单高度 ~340px 会超出 `window.innerHeight` 底部
- Radix `avoidCollisions` 默认行为**未生效**（因为我们用 inline style 覆盖了 Radix 的定位）
- 该问题影响所有 5 个使用 `TaskContextMenu` 的视图（任务台列表 / 看板 / 项目 Tab / 项目详情 / 日程）

**设计决策**：
- 保留 `pos` 自定义定位（不破坏 5 个视图的交互一致性）
- 新增"智能翻转"：在 `handleContextMenu` 计算 pos 时，根据视口空间动态决定 `top` 方向
- 估算菜单高度 ~360px（10 个菜单项 × 32px + 2 分割线 + 12px padding）

---

## 实施方案

### T-3085：悬浮球 tooltip 截断修复

**目标文件**：[`src/routes/FloatingBall.tsx`](file:///d:/Code/Rust/Vada/src/routes/FloatingBall.tsx#L383-L390)

**改动**：tooltip 元素加宽度限制 + 截断 + 完整名 `title` 属性

```tsx
{state.task_title && (
  <div
    data-testid="floating-ball-task-title"
    title={`正在计时：${state.task_title}`}  // 完整任务名（hover tooltip 元信息）
    className="pointer-events-none absolute left-full top-1/2 z-40 ml-2 -translate-y-1/2 max-w-[200px] truncate whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-[11px] font-medium text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100"
  >
    正在计时：{state.task_title}
  </div>
)}
```

**关键 className 变化**：
- 新增 `max-w-[200px]`：最大 200px 宽度（240 窗口 - 40 边距）
- 新增 `truncate`：单行截断 + 省略号（与 `whitespace-nowrap` 协同工作）
- `whitespace-nowrap` 保留：tooltip 不换行

**测试**（[`src/routes/__tests__/FloatingBall.test.tsx`](file:///d:/Code/Rust/Vada/src/routes/__tests__/FloatingBall.test.tsx)）：
- 用例 1：长任务名（>10 中文字符）→ 渲染时包含 `max-w-[200px] truncate` class
- 用例 2：长任务名 → `title` 属性为完整任务名

### T-3086：任务右键菜单智能翻转

**目标文件**：[`src/components/features/tasks/TaskContextMenu.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskContextMenu.tsx#L145-L150)

**改动 1**：抽出菜单高度估算常量 + flip 计算函数

```tsx
/** 菜单高度估算（10 项 × 32px + 2 分割线 × 1px + p-1.5 × 2 × 4px = ~340px，含余量 360px） */
const MENU_ESTIMATED_HEIGHT = 360;

/** v2.25.1：根据视口空间决定菜单 top（智能翻转避免底部遮挡）
 * - 鼠标 y + 菜单高度 > 视口高度 → 改为向上展开（top = y - 菜单高度）
 * - 翻转后 top < 0 → 截断到 0（避免顶部遮挡）
 */
function computeMenuTop(clientY: number, menuHeight = MENU_ESTIMATED_HEIGHT): number {
  const viewportHeight = window.innerHeight;
  const spaceBelow = viewportHeight - clientY;
  if (spaceBelow >= menuHeight) return clientY;
  // 空间不足：向上展开
  return Math.max(0, clientY - menuHeight);
}
```

**改动 2**：`handleContextMenu` 使用 computeMenuTop

```tsx
const handleContextMenu = useCallback((e: React.MouseEvent) => {
  e.preventDefault();
  e.stopPropagation();
  setPos({
    x: e.clientX,
    y: computeMenuTop(e.clientY),  // v2.25.1：智能翻转
  });
  setOpen(true);
}, []);
```

**测试**（[`src/components/features/features/tasks/__tests__/TaskContextMenu.test.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskContextMenu.test.tsx)）：
- 用例 1：右键 y=200（视口高 800）→ 菜单 top=200（向下展开）
- 用例 2：右键 y=700（视口高 800）→ 菜单 top=700-360=340（向上翻转）
- 用例 3：右键 y=100（视口高 800，但视口上方空间小）→ 仍 top=100（向下展开，因 100+360=460 < 800）
- 用例 4：纯函数 test（不渲染组件）：`computeMenuTop(700, 360, 800) === 340`

**测试 1-3 的挑战**：jsdom 默认 `window.innerHeight=768`，需在测试中 mock
- `Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })`

**测试 4 的位置**：纯函数抽到 `src/lib/contextMenuPosition.ts` 单测更清晰

**备选（未选）**：
- 改用 Radix `DropdownMenuTrigger` 让 avoidCollisions 自动翻转 → 改动面大（5 个调用方 + 兼容性回归），不推荐
- ResizeObserver 测实际菜单高度 → 异步、复杂度高、不必要（估算值已足够）

### T-3087：文档同步（v2.25.1）

**目标文件**：
1. `docs/ChangeLog.md` 新增 `## [2.25.1]` 段
2. `docs/TASKS.md` 新增「阶段 46」段（T-3085 / T-3086 任务清单）
3. `tauri.conf.json` + `Cargo.toml` 版本号更新为 `2.25.1`

---

## 兼容性

- **PATCH 版本**（v2.25.1）：完全向后兼容
- 无 API / IPC / CLI / MCP / 数据库 schema 变更
- 纯前端 UI 修复，影响 5 个使用 TaskContextMenu 的视图

---

## 关键文件清单

| 文件 | 改动 |
|---|---|
| [src/routes/FloatingBall.tsx](file:///d:/Code/Rust/Vada/src/routes/FloatingBall.tsx#L383-L390) | T-3085：tooltip 加 max-w + truncate + title |
| [src/components/features/tasks/TaskContextMenu.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskContextMenu.tsx#L145-L150) | T-3086：智能翻转 computeMenuTop |
| [src/lib/contextMenuPosition.ts](file:///d:/Code/Rust/Vada/src/lib/contextMenuPosition.ts) (新建) | T-3086：纯函数 computeMenuTop |
| [src/lib/__tests__/contextMenuPosition.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/contextMenuPosition.test.ts) (新建) | T-3086：纯函数单测 |
| [src/routes/__tests__/FloatingBall.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/FloatingBall.test.tsx) | T-3085：新增 2 用例 |
| [src/components/features/tasks/__tests__/TaskContextMenu.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/__tests__/TaskContextMenu.test.tsx) | T-3086：新增 1 用例（mock innerHeight 验证 top 翻转） |
| [docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) | T-3087：新增 v2.25.1 段 |
| [docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) | T-3087：新增「阶段 46」段 |
| [src-tauri/tauri.conf.json](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) | T-3087：version → 2.25.1 |
| [src-tauri/Cargo.toml](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml) | T-3087：version → 2.25.1 |

---

## 验证流程

```bash
# 1. 编写新测试（先 RED）
pnpm test:run src/lib/__tests__/contextMenuPosition.test.ts  # 新增
pnpm test:run FloatingBall  # 新增 2 用例
pnpm test:run TaskContextMenu  # 新增 1 用例

# 2. 实现修复（GREEN）
# 3. 验证
pnpm tsc -b                  # TypeScript 0 error
pnpm test:run                # 全部测试通过
pnpm build                   # Vite 构建通过
cargo check                  # Rust 0 错误
pnpm tauri build             # Release 构建（可选，时间长）
```

**手动验证**（开发模式）：
```bash
pnpm tauri dev
```

- **问题 1 验证**：启动一个长任务名的专注 → hover 悬浮球 → 确认 tooltip 截断显示 `...` 且 240x240 窗口**无滚动条**；鼠标 hover 到 tooltip 上 → 浏览器原生 tooltip 显示完整任务名
- **问题 2 验证**：任务台滚动到底部 → 右键点击最底部任务 → 确认菜单**向上展开**且完整可见
