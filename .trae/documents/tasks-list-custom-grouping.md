# 任务台列表 — 自定义分组功能

## Context（背景）

任务台列表视图当前**硬编码按项目分组**（[src/routes/Tasks.tsx:180](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx#L180) 调 `groupByProject`，555-576 行定义），用户无法切换其它分组维度，也无法取消分组看扁平列表。

**目标**：取消默认按项目分组，新增分组下拉选择器（无分组 / 项目 / 状态 / 优先级），记住用户选择，后续默认显示上一次的分类，**默认无分组**。分组选择器仅在「列表」视图模式显示（看板/项目视图保留各自原有组织方式）。

## 设计要点

- **后端**：复用 Settings JSON blob 存储，新增 `task_list_group_by` 字段，`#[serde(default)]` 兜底旧数据 → **无需 DB migration**（与 `default_route` / `close_action` 同模式，已被 [settings.rs:534-542](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs#L534-L542) 测试验证过）。
- **前端纯函数**：新建 `src/lib/groupBy.ts`，把 Tasks.tsx 内联的 `groupByProject` 抽出并泛化为 4 种模式，便于单测（遵循铁律 3 测试先行 + 铁律 4 功能解耦）。
- **UI 组件**：新建 `GroupSelector.tsx`，镜像 [SortSelector.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/SortSelector.tsx) 的 DropdownMenu 风格，保持视觉一致。
- **持久化**：Tasks 页面挂载时读 `useSettings()`，初始化 `groupBy` 状态；用户切换时调 `useUpdateSettings()` 写回（patch 整个 Settings 对象，与 Settings 页改 `default_route` 同模式）。
- **DnD 兼容**：现有每个 project group 一个 DndContext（同组内拖拽）。改造后：`none` 模式 = 单个 DndContext 包裹扁平列表；其它模式 = 每分组一个 DndContext，保持「同组内拖拽」语义不变。
- **作用域**：仅 `viewMode === "list"` 且 `view` 非 `completed/trash` 时显示选择器并应用分组；分组只作用于 `activeSorted`（活跃任务），已完成/已取消折叠区不变。

## 实施步骤

### 1. 后端 Settings 新增字段（src-tauri/src/db/models/settings.rs）
- 在 `Settings` struct 加 `task_list_group_by: String`，标注 `#[serde(default = "default_task_list_group_by")]`
- 新增 `fn default_task_list_group_by() -> String { "none".to_string() }`
- `Default` impl 中加 `task_list_group_by: "none".to_string()`
- 加 2 个测试（镜像 `close_action_serde_default_is_tray` / `close_action_default_impl_is_tray`）：旧 JSON 缺字段 → "none"；Default impl → "none"

### 2. 前端 Settings 类型（src/types/settings.ts）
- `Settings` interface 末尾加 `task_list_group_by: string;`（附 JSDoc 说明取值 "none"|"project"|"status"|"priority"，默认 "none"）

### 3. 纯函数 + 测试（先写测试 RED → 再实现 GREEN）
- 新建 `src/lib/groupBy.ts`：
  - `export type TaskGroupKey = "none" | "project" | "status" | "priority";`
  - `export interface TaskGroup { key: string; label: string; tasks: Task[]; }`
  - `export function groupByTasks(tasks, key, opts: { projects, statusOptions }): TaskGroup[]`
    - `none`：返回单个分组 `{ key: "_all", label: "全部任务", tasks }`（渲染时不显示 header，见步骤 5）
    - `project`：复用现有 `groupByProject` 逻辑（收件箱置顶，其余按名 localeCompare）
    - `status`：按 statusOptions 顺序分桶（标准状态优先，自定义追加），空桶过滤
    - `priority`：P0→P3 顺序，label 用 `PRIORITY_LABELS`，空桶过滤
- 新建 `src/lib/__tests__/groupBy.test.ts`：覆盖 4 种模式 + 空列表 + 收件箱置顶 + 状态顺序 + 优先级顺序 + 空桶过滤（沿用 [sort.test.ts](file:///d:/Code/Rust/Vada/src/lib/__tests__/sort.test.ts) 的 `makeTask` 工厂模式）

### 4. UI 组件（src/components/features/tasks/GroupSelector.tsx）
- 镜像 [SortSelector.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/SortSelector.tsx)：`DropdownMenu` + `Button variant="outline" size="sm"` + `Group` 图标
- 4 个 `DropdownMenuCheckboxItem`：无分组 / 项目 / 状态 / 优先级
- 受控 `value: TaskGroupKey` + `onChange: (k) => void`
- 触发器文案：`分组 · {当前标签}` 或 `无分组`

### 5. Tasks.tsx 集成（src/routes/Tasks.tsx）
- import `useSettings`, `useUpdateSettings`, `GroupSelector`, `groupByTasks`, `TaskGroupKey`
- 新增状态：`const [groupBy, setGroupBy] = useState<TaskGroupKey>("none");`
- 挂载时从 settings 初始化：
  ```ts
  const { data: settings } = useSettings();
  const updateSettings = useUpdateSettings();
  useEffect(() => {
    const v = settings?.task_list_group_by;
    if (v === "none" || v === "project" || v === "status" || v === "priority") {
      setGroupBy(v);
    }
  }, [settings?.task_list_group_by]);
  ```
- 切换时持久化：
  ```ts
  const handleGroupChange = (next: TaskGroupKey) => {
    setGroupBy(next);
    if (settings) updateSettings.mutate({ ...settings, task_list_group_by: next });
  };
  ```
- 替换 `const groups = groupByProject(activeSorted, projects);` → `const groups = groupByTasks(activeSorted, groupBy, { projects, statusOptions });`
- TopBar `right` 区在 `ViewSwitcher` 后、`SortSelector` 前插入 `<GroupSelector value={groupBy} onChange={handleGroupChange} />`（仅 `viewMode==="list"` 且非 completed/trash 时渲染；可复用现有 `view === "completed" || view === "trash" ? null : (...)` 分支内加条件）
- 列表渲染分支（346-388 行）改造：
  - `groupBy === "none"`：渲染扁平列表（单个 DndContext + SortableContext 包裹全部 activeSorted，无分组 header）
  - 其它：保留现有 `groups.map(...)` 结构（每组 sticky header + 独立 DndContext），header 文案用 `g.label`，数量用 `g.tasks.length`
- 删除 Tasks.tsx 末尾的内联 `groupByProject` 函数（555-576 行），已被 lib/groupBy.ts 取代

### 6. 文档同步（铁律 7）
- `docs/ChangeLog.md`：新增 `[2.27.0] - 2026-07-30` 版本，Added 段记录任务台自定义分组功能
- `src-tauri/tauri.conf.json` version → `2.27.0`
- `src-tauri/Cargo.toml` version → `2.27.0`
- `docs/TASKS.md`：追加 T-3100 任务条目并勾选完成

## 验证

```bash
# 后端
cd src-tauri && cargo check && cargo test task_list_group_by

# 前端
pnpm tsc -b && pnpm build && pnpm test:run -- groupBy

# 完整构建
pnpm tauri build
```

手动验证：打开任务台 → 列表视图 → 默认无分组（扁平列表）→ 切换「项目/状态/优先级」→ 任务按对应维度分组显示 → 切到看板/项目视图无分组下拉 → 切回列表 → 上次分组选择被记住 → 重启应用 → 仍是上次分组选择。

## 不在范围内（YAGNI）

- 标签分组（任务可多标签，需决定归属规则，暂不做）
- 看板/项目视图的分组支持
- 排序/筛选的持久化（用户仅要求分组记住）
