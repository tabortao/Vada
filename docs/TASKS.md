# Vada 任务清单（TASKS.md）

> 当前活跃任务清单。每个任务遵循 CLAUDE.md 的 10 条原则（测试先行、文件 ≤ 500 行、函数 ≤ 50 行、文档同步）。
> 完成任务后立刻：勾选状态 + 记录完成时间 + 更新 `docs/ChangeLog.md` 版本号。
>
> 上次更新：2026-07-08

---

## 当前阶段：M2 启动期（任务台增强 + 测试基础设施）

### 任务编排

```
┌─ 阶段 0：基础设施（本次会话必完成）
│   ├─ T-001 编写 CLAUDE.md ✅
│   ├─ T-002 编写 docs/PLAN.md ✅
│   ├─ T-003 编写 docs/TASKS.md（本文件）✅
│   ├─ T-004 设置 vitest + @testing-library/react
│   ├─ T-005 为 lib/format.ts 补单测
│   ├─ T-006 为 lib/filter.ts 补单测
│   ├─ T-007 为 lib/sort.ts 补单测（新建）
│   └─ T-008 验证 cargo test 可运行
│
├─ 阶段 1：M2-A 任务视图
│   ├─ T-101 抽离 lib/sort.ts 任务排序函数 + 测试
│   ├─ T-102 抽离 lib/filter.ts 任务筛选函数 + 测试
│   ├─ T-103 看板视图组件 + 测试
│   ├─ T-104 日历视图组件 + 测试
│   └─ T-105 视图切换器 UI
│
├─ 阶段 2：M2-B 专注计时
│   ├─ T-201 focus_sessions IPC 命令
│   ├─ T-202 番茄钟组件
│   ├─ T-203 自由计时组件
│   └─ T-204 专注统计卡片
│
├─ 阶段 3：M2-C 能量记录
│   ├─ T-301 能量自评滑块组件
│   ├─ T-302 能量曲线图
│   └─ T-303 与任务完成率关联
│
└─ 阶段 4：M2-D 附件管理
    ├─ T-401 attachments IPC 命令
    ├─ T-402 拖拽上传
    ├─ T-403 附件列表/预览
    └─ T-404 删除附件
```

---

## 详细任务

### T-001：编写 CLAUDE.md ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~10 min
- **内容**：10 条核心原则 + 工作流 + 技术栈速查 + 反模式
- **验证**：文件存在，5 个一级章节齐全

### T-002：编写 docs/PLAN.md ✅

- **状态**：✅ 已完成（2026-07-07）
- **内容**：M0-M5 里程碑 + M2 详细计划 + 决策记录 + 风险
- **验证**：里程碑表 7 行齐全，M2 验收标准明确

### T-003：编写 docs/TASKS.md（本任务）✅

- **状态**：✅ 已完成（2026-07-07）
- **内容**：任务清单 + 任务树 + 详细任务卡

### T-004：设置 vitest + @testing-library/react

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~20 min
- **实际产出**：
  - 安装 `vitest@^2.1.0` + `@testing-library/react@16.3.2` + `@testing-library/jest-dom@6.9.1` + `@testing-library/user-event@14.6.1` + `jsdom@29.1.1`
  - `vitest.config.ts`：启用 jsdom + 全局 API + `@` 路径别名
  - `src/test/setup.ts`：jest-dom 扩展 + 自动 cleanup
  - `src/test/smoke.test.ts`：冒烟测试（2 用例）
  - `package.json` 添加 `test` / `test:run` / `test:coverage` 三个脚本
  - `tsconfig.json` 添加 `vitest/globals` 与 `@testing-library/jest-dom` 类型
- **踩坑**：vitest 4.x 与 Vite 5.4 不兼容（`./module-runner` 导出路径错误），降到 2.1.x 解决
- **验证**：`pnpm test:run` 通过（4 个测试文件，57 个测试）

### T-005：为 lib/format.ts 补单测 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~15 min
- **文件**：`src/lib/__tests__/format.test.ts`
- **覆盖**：formatDate / formatDateTime / formatRelativeTime / formatCurrency / isOverdue / isToday / todayLocalDate / 所有 label 映射
- **用例数**：24
- **验证**：`pnpm test:run` 全部通过

### T-006：为 lib/filter.ts 补单测 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~20 min
- **文件**：`src/lib/filter.ts` + `src/lib/__tests__/filter.test.ts`
- **覆盖**：isThisWeek / isOverdueOpen / filterByView / filterByExtra / searchTasks
- **用例数**：18
- **验证**：`pnpm test:run` 全部通过

### T-007：抽离 lib/sort.ts + 补单测 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~15 min
- **文件**：`src/lib/sort.ts` + `src/lib/__tests__/sort.test.ts`
- **覆盖**：sortByDueDate / sortByPriority / sortByCreatedAt / sortTasks 通用入口
- **用例数**：13
- **关键不变量**：纯函数、稳定排序、null 截止日期排到末尾、不修改入参
- **验证**：`pnpm test:run` 全部通过

### T-008：cargo test 验证 ✅

- **状态**：✅ 已完成（2026-07-07）
- **工时**：~10 min
- **文件**：`src-tauri/src/ai/placeholders.rs`（在原文件 `#[cfg(test)]` 模块添加测试）
- **覆盖**：available_placeholders 分类完整性、Placeholder::from 标签格式、render 替换 / 保留未知键 / 空模板 / null 值
- **用例数**：6
- **验证**：`cargo test --lib` 全部通过

### T-101：在 Tasks.tsx 集成 sortTasks 排序选择器 ✅

- **状态**：✅ 已完成（2026-07-08）
- **工时**：~25 min
- **前置依赖**：T-007（已完成）
- **产出**：
  - 新增 `src/components/features/tasks/SortSelector.tsx` 受控组件（key + order）
  - 新增 `src/components/features/tasks/__tests__/SortSelector.test.tsx`（6 用例：渲染 / key 切换 / order 切换 / className 透传 / 中文标签）
  - `src/routes/Tasks.tsx` 引入 SortSelector + 局部 state `sortKey` / `sortOrder`，默认 `due_date` / `asc`
  - `sortedTasks` 取代 `tasks` 传入 `groupByProject`，保证排序对最终列表生效
- **测试**：`pnpm test:run` 5 文件 / 63 用例全部通过
- **验收**：UI 上选择排序后任务列表立即更新（受控 state 驱动 sortTasks → groupByProject）

---

## 完成度统计

| 类别    | 总数  | 已完成  | 进度  |
| ----- | --- | ---- | --- |
| 基础设施  | 8   | 8    | 100% |
| M2-A  | 5   | 1    | 20% |
| M2-B  | 4   | 0    | 0%  |
| M2-C  | 3   | 0    | 0%  |
| M2-D  | 4   | 0    | 0%  |
| **合计** | 24  | 9    | 38% |

**测试统计**：
- 前端 vitest：5 个测试文件，**63 个测试** ✅ 全部通过
- 后端 cargo test：1 个测试模块，**6 个测试** ✅ 全部通过

---

## 协作约定

- 每个任务开始时：在本文件添加任务卡（含状态、工时、步骤、验收）
- 每个任务完成时：勾选 ✅ + 填写实际工时 + 在 ChangeLog 加版本号
- 每个阶段完成时：在本文件添加阶段总结

---

**文件位置**：`docs/TASKS.md`
**同步规则**：每完成 1 个任务 → 更新本文件 + `docs/ChangeLog.md`
