# 任务标签功能开发（v2.6.23）— 实施计划

> 制定日期：2026-07-16
> 关联需求：用户口头需求（5 个子需求）
> 关联变更：[`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)（待 T-1078 收尾后写入）
> 关联任务编号：T-1075 / T-1076 / T-1077 / T-1078

---

## 一、需求拆解（来自用户原话）

1. **左侧导航栏**加标签功能；点击标签右侧 `+` 图标，**支持添加二级标签**
2. **标签属性**：
   - 图标（emoji，左侧可点击唤起 emoji-mart 选择器）
   - 名称（禁用字符 `\ / " # : * ? > < |` 与空格）
   - 颜色（8 默认 + 多色系下拉：马卡龙 / 莫兰迪 / 洛可可 / 经典 / 孟菲斯等）
   - 上级标签（一级 = null；二级 = 父标签 id）
3. **一级标签菜单**（三个点）：编辑 / 置顶 / 添加子标签 / 删除
4. **二级标签菜单**（三个点）：编辑 / 置顶 / 删除
5. **任务输入框**：
   - 输入 `#` 弹出浮层
   - 输入 `#Code 编程任务` + 回车 → 创建任务「编程任务」、标签 = `Code`（已存在则用其 id，否则自动创建）
   - **任务卡片**显示与标签颜色一致底纹的标签徽章

## 二、决策与约定（Phase 2 已确认）

- **D-TAG-1**：标签**仅二级**（`parent_id` 可空；不为空时必须指向一级标签）
- **D-TAG-2**：emoji 选择器**引入 `emoji-mart-react`**（用户偏好，体验最完善；牺牲 bundle 体积，符合"必要时引入"的 hard constraint 例外）
- **D-TAG-3**：本次**一次性完成**（T-1075 → T-1076 → T-1077 → T-1078 连续 4 个原子任务）
- **D-TAG-4**：复用现有 `tags` / `task_tags` 两张表，**schema 升级用 migration `0014_tags_v2.sql`**（不重置老数据；用 `ALTER TABLE ADD COLUMN` 兼容）
- **D-TAG-5**：标签**只对任务生效**（`scope='task'`；`scope='project'` 保留预留字段但 UI 暂不展示）
- **D-TAG-6**：标签选中走 URL `?tag=<id>`，与现有 `?view=xxx` 正交；未选 = 全部
- **D-TAG-7**：版本号 v2.6.23（与 v2.6.22 任务状态字典改进同源；同日合并）

## 三、当前现状（基于 Phase 1 探索）

### 后端（已就绪）
- [`db/entities/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/tag.rs) — `id, name, color, scope, created_at`
- [`db/entities/task_tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/task_tag.rs) — 复合主键
- [`services/tag_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/tag_service.rs) — `list/create/delete`（缺 update/reorder/pin）
- [`commands/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/tag.rs) — `tag_list/tag_create/tag_delete`（缺 update/reorder）
- [`db/models/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/tag.rs) — `Tag, TagInput`（缺 icon/parent_id/sort_order/pinned 字段）
- `Task.tag_ids: Vec<String>` + `TaskService.create/update` **已支持** `task_tags` 增删
- `TaskFilter.tag_id` 已存在

### 前端（部分就绪）
- [`types/tag.ts`](file:///d:/Code/Rust/Vada/src/types/tag.ts) — `Tag {id,name,color,scope,created_at}` / `TagInput {name,color,scope?}`
- [`hooks/useTags.ts`](file:///d:/Code/Rust/Vada/src/hooks/useTags.ts) — `useTags/useCreateTag/useDeleteTag`（缺 update/reorder/pin/查询 hook）
- [`components/features/tasks/TasksSecondaryPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx) — **5 个视图项**（全部任务/今天/收件箱/本周/进行中），**无标签区域**
- [`components/features/tasks/TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx) — 仅 title + project；**无 `#` 解析**
- [`components/features/tasks/TaskItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx) — 渲染 status badge + 项目色点；**不显示 tag**
- [`components/features/tasks/KanbanView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx) / [`ProjectView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/ProjectView.tsx) / [`TaskDetailPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx) — **均不显示 tag 徽章**
- [`components/features/tasks/TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx) — **无标签编辑字段**
- 项目色板 [`lib/projectColors.ts`](file:///d:/Code/Rust/Vada/src/lib/projectColors.ts) — `PROJECT_COLOR_PALETTE` 10 色（可作为「经典色系」基底）
- 无 emoji 选择器组件（待引入 `emoji-mart-react`）

## 四、目标产物（按原子任务拆分）

### T-1075：tags schema 升级 + 后端 service/command + 单测（不涉及 UI）
**目标**：后端可正确支持"二级标签 + 置顶 + emoji + 5 色系"，且向后兼容老数据

#### 4.1 数据库升级
- 新建 [`src-tauri/migrations/0014_tags_v2.sql`](file:///d:/Code/Rust/Vada/src-tauri/migrations/0014_tags_v2.sql)
  - `ALTER TABLE tags ADD COLUMN icon TEXT`（emoji 字符串，可空）
  - `ALTER TABLE tags ADD COLUMN parent_id TEXT REFERENCES tags(id) ON DELETE CASCADE`（二级标签的父 id；一级 = null）
  - `ALTER TABLE tags ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0`
  - `ALTER TABLE tags ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0`
  - **唯一约束重建**：`DROP INDEX idx_tags_name_scope; CREATE UNIQUE INDEX idx_tags_name_parent_scope ON tags(name, COALESCE(parent_id, ''), scope)` — 同一父标签下名字唯一；不同父标签允许重名
  - 新索引：`idx_tags_parent (parent_id)`、`idx_tags_pinned (pinned DESC, sort_order ASC)`
  - 老数据迁移：所有现有 tag 的 `parent_id=NULL / pinned=0 / sort_order=0 / icon=NULL`（`ALTER TABLE ADD COLUMN` 默认 NULL 即可）

#### 4.2 Rust 模型升级
- [`src-tauri/src/db/entities/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/entities/tag.rs)：
  - `Model` 增加 `icon: Option<String>, parent_id: Option<String>, sort_order: i32, pinned: i32`
  - `Relation`：增加 `Relation::SelfRef`（`belongs_to` 自引用）
  - `Related<Entity>` 实现（便于后续 join query）
- [`src-tauri/src/db/models/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/tag.rs)：
  - `Tag` DTO 增加 `icon, parent_id, sort_order, pinned, child_count`（`child_count` 仅 list 时计算）
  - `TagInput` 增加同名可选字段
  - `TagUpdate`（新结构）支持部分更新

#### 4.3 service 升级
- [`src-tauri/src/services/tag_service.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/services/tag_service.rs)：
  - `list()`：按 `pinned DESC, sort_order ASC, name ASC` 排序，**一次性返回**所有一级与二级标签（前端在内存构建树）；每项 `child_count` = `SELECT COUNT(*) FROM tags WHERE parent_id = ?`
  - `create(input)`：校验 name 不含禁用字符；**校验 parent_id**：若 `parent_id.is_some()`，必须指向 `parent_id.parent_id IS NULL` 的标签（不允许三级）；一级（`parent_id=None`）正常创建
  - `update(id, input)`：支持改 `label/icon/color/pinned/sort_order/parent_id`；校验同上
  - `delete(id)`：级联删除（`ON DELETE CASCADE` 已设）+ 清理 `task_tags`（`CASCADE` 已设）；删除时若有子标签或任务引用 → 报错
  - `reorder(items: Vec<(id, sort_order)>)`：批量更新 sort_order（仅同父下重排）
  - `set_pinned(id, pinned: bool)`：快捷方法
  - 错误类型统一用 `AppError::Invalid` / `AppError::NotFound`
  - **unit tests**（in-memory SQLite）：
    - `create_root_and_child`、`child_cannot_become_root_via_update`、`name_disallowed_chars_rejected`、`list_orders_pinned_first`、`update_changes_label_color_icon`、`delete_root_with_child_errors`、`reorder_preserves_pinned`、`set_pinned_round_trip`

#### 4.4 command 升级
- [`src-tauri/src/commands/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/commands/tag.rs)：
  - 新增 `tag_update`、`tag_reorder`、`tag_set_pinned`
  - 保留 `tag_list / tag_create / tag_delete`（参数 + 行为微调）
- [`src-tauri/src/lib.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/lib.rs)：在 `invoke_handler!` 中注册 3 个新命令

#### 4.5 验证
- `cd src-tauri && cargo check` ✓
- `cd src-tauri && cargo test tag_service` ✓（至少 8 个新单测）
- `pnpm tsc -b` ✓（前端 DTO 与后端对齐，未引入新前端口）

---

### T-1076：前端 hooks + TagManageDialog + TagTreeItem + 任务台左侧导航改造
**目标**：左侧出现可折叠的标签树；每个标签可编辑 / 置顶 / 添加子标签 / 删除；颜色与图标立刻可见

#### 4.6 类型 / Hook 升级
- [`src/types/tag.ts`](file:///d:/Code/Rust/Vada/src/types/tag.ts)：
  - `Tag` 增加 `icon?, parent_id?, sort_order, pinned, child_count?`
  - `TagInput` / 新 `TagUpdate` 同上
  - 导出 `TAG_NAME_FORBIDDEN_CHARS` 常量（用于前端即时校验）
  - 导出 `TAG_PALETTE_GROUPS` 字典（5 个色系，每系 8 色 = 共 40 预设色；前端可查表）
- [`src/hooks/useTags.ts`](file:///d:/Code/Rust/Vada/src/hooks/useTags.ts)：
  - `useTags()` 保留；自动返回完整列表（后端已排序）
  - 新增 `useTagTree()`：把扁平 list 转成 `{root: TagNode, children: TagNode[]}`（`TagNode = Tag & { children: TagNode[] }`）
  - 新增 `useUpdateTag / useReorderTags / useSetTagPinned`
  - 全部走 `["tags"]` queryKey；onSuccess 失效 `["tags"]`
- 新建 [`src/lib/tags.ts`](file:///d:/Code/Rust/Vada/src/lib/tags.ts)：
  - 纯函数 `buildTagTree(list: Tag[]): TagNode[]`（**先写单测**）
  - 纯函数 `isValidTagName(s: string): boolean`（校验禁用字符 + 长度 1-32，**先写单测**）
  - 纯函数 `colorPaletteGroups`：导出 5 色系 × 8 色（马卡龙 / 莫兰迪 / 洛可可 / 经典 / 孟菲斯）
  - 纯函数 `lightenColor(hex, alpha=0.18)`：标签底纹色（**先写单测**）

#### 4.7 新增组件
- [`src/components/features/tags/EmojiPicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/EmojiPicker.tsx)：
  - 包装 `emoji-mart-react` 的 `Picker` 组件，弹窗形式打开
  - Props: `value?: string, onChange: (emoji: string) => void, onClose: () => void`
  - 仅暴露 `Png` / `Twemoji` 之外的 **native emoji**（`emoji-mart` 默认就是 native）
  - 中文搜索 + 分类导航；点击外侧关闭；Esc 关闭
- [`src/components/features/tags/ColorPalettePicker.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/ColorPalettePicker.tsx)：
  - 5 色系下拉（左下角 select）+ 当前色系 8 色网格
  - 受控 value + onChange
  - 复用 [`lib/tags.ts::colorPaletteGroups`](file:///d:/Code/Rust/Vada/src/lib/tags.ts)
- [`src/components/features/tags/TagManageDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tags/TagManageDialog.tsx)：
  - Props: `open, onOpenChange, initialTag?: Tag | null, defaultParentId?: string | null, onSaved?: (tag: Tag) => void`
  - 字段：emoji 按钮（点击开 EmojiPicker） + name Input + ColorPalettePicker + parent Select（仅一级编辑时；二级不可改 parent） + 错误提示 + 保存/取消
  - 实时校验 `isValidTagName`
  - 新建 vs 编辑：调用 `useCreateTag` / `useUpdateTag`
- [`src/components/features/tasks/TagTreeItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagTreeItem.tsx)：
  - 单行：缩进 + emoji + name（按色点为 3px 左侧色条） + child 折叠 chevron（仅一级有 children） + `+` 按钮（添加子标签，**仅一级可见**） + `⋯` 菜单按钮
  - 菜单（一级）：编辑 / 置顶 / 添加子标签 / 删除
  - 菜单（二级）：编辑 / 置顶 / 删除
  - 选中态：`bg-primary/15 text-primary`
  - 点击行 → 设置 `?tag=<id>` URL 参数（与现有 `?view=xxx` 正交）
  - 折叠状态持久化到 `localStorage["tags.tree.collapsed"]`

#### 4.8 TasksSecondaryPanel 改造
- [`src/components/features/tasks/TasksSecondaryPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TasksSecondaryPanel.tsx)：
  - 在 5 个视图项下方新增分组「标签」
  - 分组标题右侧：全局 `+` 按钮（添加一级标签，打开 TagManageDialog）
  - 分组内容：`TagTreeItem` 渲染（root 缩进 0；child 缩进 12px）
  - 标签空态：「暂无标签，点击 + 创建」
  - 选中态：高亮 + 右侧任务数（`tasks.filter(t => t.tag_ids.includes(id)).length`，从 `useTasks()` 派生）

#### 4.9 Tasks.tsx 联调
- [`src/routes/Tasks.tsx`](file:///d:/Code/Rust/Vada/src/routes/Tasks.tsx)：
  - 新增 searchParam 读取：`const tagParam = searchParams.get("tag")`
  - `useTasks(filter)` 的 `filter` 增加 `tag_id: tagParam ?? undefined`（**复用现有后端 filter**）
  - 顶部右侧增加「标签已筛选：[emoji] [name] ✕」提示条（点击 ✕ 清掉 tag param）

#### 4.10 验证
- `pnpm tsc -b` ✓
- `pnpm test:run` 现有 800 个测试不挂；新增 `lib/__tests__/tags.test.ts`（≥ 6 个单测）
- 新增 `__tests__/TagsSecondaryPanel.test.tsx`：标签树渲染 / 选中态 / `+` 按钮 / `⋯` 菜单
- `pnpm build` ✓

---

### T-1077：TaskInputBar `#` 输入解析 + TagSuggestPopover + 任务卡片徽章
**目标**：任务可快速打标签；任务卡片 / 看板 / 项目 Tab / 详情 4 处显示带色底纹徽章

#### 4.11 TaskInputBar 升级
- [`src/components/features/tasks/TaskInputBar.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskInputBar.tsx)：
  - 状态：`title: string, detectedTagName: string | null, suggestedTags: Tag[], popoverOpen: boolean`
  - 监听 `onChange`：用正则 `/(?:^|\s)#(\S*)$/` 提取 `detectedTagName`；若非空，弹窗打开
  - 解析时若输入为空 `#` 或 `#xxx`（不完整）→ 仍弹窗（提示"选择已有标签或继续输入"）
  - **回车行为**（核心）：
    1. 拆分输入为「tag 部分」与「title 部分」：
       - 匹配 `/^\s*#(\S+)\s+([\s\S]+)$/` → `tag = $1, title = $2`
       - 匹配 `/^\s*#(\S+)\s*$/` → `tag = $1, title = ""`（拒绝；提示"标签后需要任务标题"）
       - 匹配 `/^\s*([\s\S]+)$/`（无 `#`）→ 老行为（无 tag）
    2. 查找 tag：`tags.find(t => t.name === tag)`
       - 命中 → 复用其 id
       - 未命中 → `await useCreateTag.mutateAsync({ name: tag, color: <default macaron>, scope: "task", parent_id: null })`（**静默创建**，不动 UI）
    3. 调用 `onCreate({ title, project_id, priority, inbox, tag_ids: [tagId] })`
  - `popoverOpen=false` 时：恢复原样（placeholder + 项目 + 添加按钮）

#### 4.12 TagSuggestPopover
- 新建 [`src/components/features/tasks/TagSuggestPopover.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagSuggestPopover.tsx)：
  - Props: `open, onClose, query: string, anchorEl: HTMLElement | null, onSelect: (tag: Tag) => void, onCreate: (name: string) => Promise<Tag>`
  - 内容：
    - 顶部：输入框（query 回显，可改）
    - 中部：已有标签列表（按 query 过滤；显示 emoji + 色点 + name）
    - 底部：「创建「#新标签」」按钮（仅当 query 非空且未命中现有标签时显示）
  - 定位：使用 Radix Popover（已存在 [`@radix-ui/react-popover`](file:///d:/Code/Rust/Vada/package.json)）
  - 键盘：`↑/↓` 切换，`Enter` 选中，`Esc` 关闭
- 集成到 `TaskInputBar`：`popoverOpen=true` 时挂在 input 下方（与 input 同宽，max-height 240px）

#### 4.13 TagBadge 组件
- 新建 [`src/components/features/tasks/TagBadge.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagBadge.tsx)：
  - Props: `tag: Tag, size?: "sm" | "md", onClick?, onRemove?`
  - 渲染：`bg = color + 1A`（10% alpha）+ `text = color`（饱和度保留）；emoji + name
  - `data-testid="tag-badge-{id}"` + 内部包含 `data-testid="tag-badge-name"`
- 新建 [`src/components/features/tasks/TagBadgeList.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TagBadgeList.tsx)：
  - Props: `tagIds: string[], tags: Tag[], maxVisible?: number = 3, onTagClick?`
  - 解析顺序：按 `tags` 数组顺序（保序），截前 `maxVisible`，剩余 `+N` 折叠
  - 点击单个 tag → 跳转任务台 `?tag=<id>`

#### 4.14 4 处显示徽章
- [`src/components/features/tasks/TaskItem.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx)：在状态 badge 旁 / 项目名 下方插入 `TagBadgeList`（max 2 个，+N 折叠）
- [`src/components/features/tasks/KanbanView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx) / [`ProjectView.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/ProjectView.tsx) / [`TaskDetailPanel.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskDetailPanel.tsx) 同步
- 详情面板：详情 Tab 的「任务信息」下方新增「标签」行（用 TagBadgeList，可点击删除单个 tag — 调用 `task_update({ tag_ids: tag_ids.filter(id !== removed) })`）

#### 4.15 验证
- `pnpm tsc -b` ✓
- `pnpm test:run`：
  - 新增 `__tests__/TagBadge.test.tsx` + `__tests__/TagBadgeList.test.tsx`
  - 新增 `__tests__/TagInputParser.test.ts`（**纯函数**：拆分 `#Code 编程任务` → `{tag: "Code", title: "编程任务"}`，**先写单测**）
  - 现有 800 个测试不挂

---

### T-1078：emoji-mart 集成 + 联调 + 全链路验证 + 文档
**目标**：端到端可演示；build 通过；docs 更新

#### 4.16 依赖集成
- [`package.json`](file:///d:/Code/Rust/Vada/package.json)：
  - 新增 `"@emoji-mart/data": "^1.2.1"`、`"@emoji-mart/react": "^1.1.1"`
  - `pnpm install`
  - 在 `EmojiPicker` 入口处 `import data from '@emoji-mart/data'; import { Picker } from '@emoji-mart/react';` 并 import `@emoji-mart/react/css.css`

#### 4.17 集成测试
- 路由级 jsdom 集成测试 [`src/routes/__tests__/Tasks.test.tsx`](file:///d:/Code/Rust/Vada/src/routes/__tests__/Tasks.test.tsx)：
  - mock `tag_list` → 1 个一级 + 2 个二级
  - 断言：左侧标签树渲染 + 选中态 + 点击 `+` 弹 `TagManageDialog`（`getByTestId("tag-manage-dialog")`）
  - 断言：任务输入框输入 `#` 后 popover 出现 + 输入 `#Code 编程任务` + Enter → 触发 `task_create`（mock 验证传入 `tag_ids=[codeTagId], title="编程任务"`）
  - 断言：任务卡片显示 `TagBadge`

#### 4.18 TaskFormDialog 增强（**最小改动**：补 tag 编辑入口）
- [`src/components/features/tasks/TaskFormDialog.tsx`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskFormDialog.tsx)：
  - 状态新增 `tagIds: string[]`；编辑时初始化为 `task.tag_ids`
  - 提交时 `onSubmit({ ..., tag_ids: tagIds })`
  - 布局：在「状态」下方加一行「标签」+ TagBadgeList（可点击 ✕ 删 / 点击 `+` 弹出 mini TagSuggestPopover 加）

#### 4.19 全链路验证
- `pnpm tsc -b` ✓
- `pnpm test:run` **≥ 815 个测试通过**（新增 15+ 用例；允许 1 个 pre-existing 失败）
- `pnpm build` ✓
- `cd src-tauri && cargo check` ✓
- `pnpm tauri build` ✓ → 生成 `Vada_2.6.23_x64-setup.exe`
- **手工验证清单**（在 `pnpm tauri dev` 中）：
  1. 任务台左侧 → 5 视图 + 「标签」分组；点击 `+` 创建标签 → emoji picker / 5 色系 / 名称校验 全部生效
  2. 一级标签 `⋯` 菜单：编辑 / 置顶 / 添加子标签 / 删除（删除时若仍有子标签 → 报错）
  3. 二级标签 `⋯` 菜单：无「添加子标签」
  4. 任务输入框输入 `#Code 编程任务` + Enter → 任务创建、tag 自动创建 + 关联
  5. 任务卡片 / 看板 / 项目 Tab / 详情 4 处徽章颜色与底纹一致
  6. 详情面板点击徽章 ✕ → 解除该任务标签
  7. 左侧点击某标签 → 主区域只显示该标签任务
  8. 老数据兼容：现有 tag 在升级后仍可见（无 parent_id = 一级）
  9. 错误路径：标签名含 `\/` 等禁用字符 → 即时报错

#### 4.20 文档
- [`docs/ChangeLog.md`](file:///d:/Code/Rust/Vada/docs/ChangeLog.md)：新增 v2.6.23 条目（沿用现有「新增 / 修复 / 变更 / 测试 / 教训」结构，链接相关文件）
- [`docs/TASKS.md`](file:///d:/Code/Rust/Vada/docs/TASKS.md)：勾选 T-1075/T-1076/T-1077/T-1078 完成；记录测试通过数；填「上次更新」时间
- [`src-tauri/tauri.conf.json`](file:///d:/Code/Rust/Vada/src-tauri/tauri.conf.json) + [`src-tauri/Cargo.toml`](file:///d:/Code/Rust/Vada/src-tauri/Cargo.toml)：版本号同步 `2.6.22 → 2.6.23`

## 五、风险与缓解

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| emoji-mart-react 体积大 | bundle 增大 | 仅在 `EmojiPicker` 打开时按需 import；tree-shaking 友好 |
| 老 DB 升级 schema 失败 | 数据丢失 | `ALTER TABLE ADD COLUMN`（不破坏老结构）+ 唯一索引重建前先 DROP |
| `#` 解析与项目下拉冲突 | UI 体验割裂 | `#` 弹窗时**自动收起**项目下拉（用 Popover 而非 Select） |
| 二级标签升级到一级 | 数据不一致 | service 校验 `parent_id.parent_id IS NULL`；前端编辑时锁定 parent Select |
| 标签删除级联意外删任务 | 用户数据丢失 | 不删任务（`task_tags` ON DELETE CASCADE 自动清关联，任务仍存） |
| 标签过滤与项目过滤叠加 | filter 组合混乱 | 后端 `TaskFilter.tag_id` 已存在；前端 searchParam 互不冲突 |

## 六、关键文件清单（变更总数预估 18 个）

**新建（10）**
- `src-tauri/migrations/0014_tags_v2.sql`
- `src/lib/tags.ts`
- `src/lib/__tests__/tags.test.ts`
- `src/components/features/tags/EmojiPicker.tsx`
- `src/components/features/tags/ColorPalettePicker.tsx`
- `src/components/features/tags/TagManageDialog.tsx`
- `src/components/features/tasks/TagTreeItem.tsx`
- `src/components/features/tasks/TagSuggestPopover.tsx`
- `src/components/features/tasks/TagBadge.tsx` + `TagBadgeList.tsx`
- `src/components/features/tasks/__tests__/TagInputParser.test.ts`（与 parser 放一处）

**修改（8）**
- `src-tauri/src/db/entities/tag.rs`（加 4 字段 + Relation）
- `src-tauri/src/db/models/tag.rs`（Tag DTO + TagUpdate）
- `src-tauri/src/services/tag_service.rs`（list 排序 + 5 方法 + 8 单测）
- `src-tauri/src/commands/tag.rs`（+3 命令）
- `src-tauri/src/lib.rs`（注册 3 个新命令）
- `src/types/tag.ts`（DTO + 常量）
- `src/hooks/useTags.ts`（+4 hook）
- `src/components/features/tasks/TasksSecondaryPanel.tsx`（挂载标签区）
- `src/components/features/tasks/TaskInputBar.tsx`（`#` 解析）
- `src/components/features/tasks/TaskItem.tsx`（徽章）
- `src/components/features/tasks/KanbanView.tsx`（徽章）
- `src/components/features/tasks/ProjectView.tsx`（徽章）
- `src/components/features/tasks/TaskDetailPanel.tsx`（徽章 + 可删）
- `src/components/features/tasks/TaskFormDialog.tsx`（tag_ids 编辑）
- `src/routes/Tasks.tsx`（`?tag=<id>` 过滤）
- `package.json`（+2 deps）
- `docs/ChangeLog.md` + `docs/TASKS.md` + `tauri.conf.json` + `Cargo.toml`（版本号）

## 七、验证总览

```bash
# 后端
cd src-tauri && cargo check && cargo test tag_service

# 前端
pnpm tsc -b
pnpm test:run
pnpm build

# 全量
cd src-tauri && cargo check
pnpm tauri build
```

## 八、版本号

- v2.6.22 → **v2.6.23**（MINOR：新增功能模块）
- 同步更新 `docs/ChangeLog.md` / `docs/TASKS.md` / `src-tauri/tauri.conf.json` / `src-tauri/Cargo.toml`
