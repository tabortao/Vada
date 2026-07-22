# AI 助理紧凑布局改造（v2.11.1）

## Context

### 问题
v2.11.0（[T-3005](file:///d:/Code/Rust/Vada/docs/TASKS.md)）新增 [AIConversationSidebar](file:///d:/Code/Rust/Vada/src/components/features/ai/AIConversationSidebar.tsx) 作为「左侧独立列」，占用 224px（`w-56`）宽度。在窄屏 / 任务台界面下，导致 AI 助理聊天主区被严重挤压，消息气泡过窄无法正常显示。

### 用户反馈
> AI 助理新建聊天页面不能占单独的一列，软件界面没法正常显示 AI 助理部门聊天窗口了，把新建聊天的页面融合到 AI 助理页面中，节省空间，页面高效。完成后重新编译。

### 目标
1. **节省空间**：把会话管理从独立列改为顶栏 Popover 弹层，节省 ~188px 宽度给聊天主区
2. **页面高效**：顶栏 36px 高度集成「当前会话标题切换 + 新建对话 + 清屏」
3. **保留功能**：所有现有功能（新建 / 切换 / 重命名 / 归档 / 删除）完整保留

---

## 设计

### 布局对比

**当前布局**（[AIAssistantPanelContent.tsx:137-140](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx#L137-L140)）：
```
┌─────────────┬──────────────────────┐
│ AIConvSide  │   聊天主区 (flex-1)   │
│ (224px)     │                      │
│             │                      │
│  会话列表    │   消息流 + 输入框     │
│  新建按钮    │                      │
└─────────────┴──────────────────────┘
```

**新布局**（节省 188px 给聊天主区）：
```
┌──────────────────────────────────────────┐
│ [▼ 当前会话标题] [+ 新对话]      [清屏] │ ← 36px 顶栏
├──────────────────────────────────────────┤
│                                          │
│   聊天主区 (占满整个宽度)                  │
│   ...                                    │
│                                          │
└──────────────────────────────────────────┘
```

**Popover 弹层**（点「▼ 当前会话标题」时展开，向下弹）：
```
┌─────────────────────────────────┐
│ 💬 对话历史              [新建] │
├─────────────────────────────────┤
│ [搜索框]                         │
├─────────────────────────────────┤
│ ● 项目周报规划 (active)    [⋯]  │
│   当前周需要做 XX              │
│                                │
│   风险事项扫描            [⋯]  │
│   找出所有延期项目              │
│                                │
│   客户跟进              [⋯]  │
│   ...                          │
├─────────────────────────────────┤
│ [✓ 包含归档]          共 N 个    │
└─────────────────────────────────┘
```

**操作菜单**（点会话项右侧 ⋯）：
- ✏️ 重命名 → 弹 Dialog（输入框）
- 📦 归档 / 取消归档 → 直接执行
- 🗑️ 删除 → 弹 Dialog（确认）

### 关键文件改动

1. **[AIConversationSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIConversationSidebar.tsx)** — 改造为「纯内容」组件
   - **移除**外层 `w-56 flex-shrink-0 border-r bg-muted/20` 容器
   - **移除**底部状态栏（合并到顶栏）
   - **保留**所有列表 / 重命名 / 归档 / 删除逻辑
   - **新增**会话项的 DropdownMenu 操作按钮（⋯ 菜单）
   - **新增**`onSelect` 回调（由父组件决定切换后行为）
   - **新增**`onNew` 回调（顶部「+ 新建」按钮）
   - **新增**搜索框（client-side filter by title）
   - **新增**「包含归档」开关 + 计数显示

2. **[AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)** — 顶栏集成
   - **移除** `<AIConversationSidebar />` 整列引用
   - **顶栏改造**（[L145-181](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx#L145-L181)）：
     - 左侧：`Popover` 触发器 = 「▼ 当前会话标题」
       - PopoverContent 渲染 `<AIConversationSidebar />` 嵌入
     - 旁边：「+ 新对话」按钮
     - 右侧：「清屏」按钮（仅在 messages.length > 0 时显示）
   - **主区**：`<div className="flex h-full flex-1 flex-col">` 不变（已经占满）
   - **总宽度**：从 224px+flex 改为全宽 100%

### 复用现有组件

- [Popover](file:///d:/Code/Rust/Vada/src/components/ui/popover.tsx) — 弹层容器
- [DropdownMenu](file:///d:/Code/Rust/Vada/src/components/ui/dropdown-menu.tsx) — 会话项操作菜单
- [Dialog](file:///d:/Code/Rust/Vada/src/components/ui/dialog.tsx) — 重命名 / 删除确认

### 复用现有 hooks（不重写）

- `useConversations(includeArchived)` ([useAiConversations.ts:59](file:///d:/Code/Rust/Vada/src/hooks/useAiConversations.ts#L59))
- `useCreateConversation` / `useRenameConversation` / `useDeleteConversation` / `useArchiveConversation`
- `useConversationMessages(currentId)` — 切换时自动加载

### 复用现有 store

- `useAIStore.currentConversationId` / `setCurrentConversationId` / `setMessages` / `clear` ([feature.ts:26-47](file:///d:/Code/Rust/Vada/src/stores/feature.ts#L26-L47))

---

## 实施步骤

### Step 1：改造 AIConversationSidebar 为「纯内容」组件
- 文件：[AIConversationSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIConversationSidebar.tsx)
- 移除 w-56 容器
- 移除底部状态栏
- 新增 `onSelect` / `onNew` / `title` props（让父组件更灵活）
- 新增 DropdownMenu 操作菜单（每个会话项 ⋯）
- 新增搜索框（title 过滤）
- 新增「包含归档」开关 + 计数显示（移到顶栏内）
- 保持测试 ID 不变（`data-testid="ai-conv-new"` / `ai-conv-item-xxx` 等）

### Step 2：改造 AIAssistantPanelContent 顶栏
- 文件：[AIAssistantPanelContent.tsx](file:///d:/Code/Rust/Vada/src/components/features/ai/AIAssistantPanelContent.tsx)
- 移除 `<AIConversationSidebar />` 引用
- 顶栏改为：Popover 触发器 + 新建按钮 + 清屏
- Popover 触发器显示「当前会话标题」+ ChevronDown
- PopoverContent 内嵌入 `<AIConversationSidebar onSelect={() => setOpen(false)} onNew={() => setOpen(false)} />`

### Step 3：测试更新
- 文件：[Settings.hotkey.test.tsx](file:///d:/Code/Rust/Vada/src/routes/__tests__/Settings.hotkey.test.tsx)（无需改动）
- 检查：是否有 AIConversationSidebar / AIAssistantPanelContent 的现有测试 → 应无大改

### Step 4：编译验证
1. `cargo check` — 0 warning 0 error（无 Rust 改动）
2. `cargo test --lib` — 349/349 通过
3. `pnpm tsc -b` — 通过
4. `pnpm test:run` — 1109/1109 通过
5. `pnpm build` — 5.92s 成功
6. **`pnpm tauri build`** — 7m 编译 + NSIS 打包

---

## 验收标准

- [ ] AI 助理页面 **不再有独立的 224px 左侧列**
- [ ] 顶栏（36px 高度）集成：「▼ 当前会话标题」+ 「+ 新对话」 + 「清屏」
- [ ] 点「▼ 当前会话标题」展开 Popover 弹层显示所有会话
- [ ] 会话项可点击切换、右侧 ⋯ 弹出操作菜单（重命名 / 归档 / 删除）
- [ ] 所有原有功能 100% 保留
- [ ] 聊天主区宽度 +188px
- [ ] `pnpm tauri build` 成功生成 `Vada_2.11.1_x64-setup.exe`

---

## 版本号

`v2.11.0 → v2.11.1`（PATCH：UI 紧凑化 / 不破坏 API）

需同步：
- `src-tauri/tauri.conf.json` 中的 `version`
- `src-tauri/Cargo.toml` 中的 `package.version`
- `docs/ChangeLog.md` v2.11.1 条目
- `docs/TASKS.md` 顶部时间 + T-3008 任务
