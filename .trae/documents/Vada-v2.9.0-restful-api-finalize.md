# v2.9.0 RESTful API 接入 — 收尾计划

> 目标：完成 v2.9.0 的最后两个任务（T-2013 / T-2014），把功能完整交付。
>
> **范围严格收敛**：只补测试和文档，不再扩展功能 / 重构无关代码。

---

## 当前状态分析

### 已完成（v2.9.0 主体功能）

| 类别 | 文件 | 状态 |
| --- | --- | --- |
| 后端 API 模块 | [src-tauri/src/api/mod.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/mod.rs) | ✅ |
| API Server 生命周期 | [src-tauri/src/api/server.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/server.rs) | ✅ |
| API Auth (Bearer Token) | [src-tauri/src/api/auth.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/auth.rs) | ✅ |
| API Error 中间件 | [src-tauri/src/api/error.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/error.rs) | ✅ |
| API 状态共享 | [src-tauri/src/api/state.rs](file:///d:/Code/Rust/Vada/src-tauri/src/api/state.rs) | ✅ |
| API 路由（7 个资源）| [src-tauri/src/api/routes/](file:///d:/Code/Rust/Vada/src-tauri/src/api/routes/) | ✅ |
| Settings 模型扩展 | [src-tauri/src/db/models/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/settings.rs) | ✅ |
| Token 管理 IPC | [src-tauri/src/commands/settings.rs](file:///d:/Code/Rust/Vada/src-tauri/src/commands/settings.rs) | ✅ |
| 后端集成测试 | [src-tauri/tests/api_integration.rs](file:///d:/Code/Rust/Vada/src-tauri/tests/api_integration.rs) | ✅ |
| 前端设置 UI | [src/components/features/settings/ApiSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/ApiSection.tsx) | ✅ |
| 前端 Hooks | [src/hooks/useApiTokens.ts](file:///d:/Code/Rust/Vada/src/hooks/useApiTokens.ts) | ✅ |
| 前端 Types | [src/types/settings.ts](file:///d:/Code/Rust/Vada/src/types/settings.ts) | ✅ |
| 设置侧边栏分类 | [src/components/features/settings/SettingsSidebar.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/SettingsSidebar.tsx) | ✅ |
| API 文档（491 行）| [docs/API.md](file:///d:/Code/Rust/Vada/docs/API.md) | ✅ |

### 待完成（本计划范围）

- ❌ **T-2013**：前端 vitest 测试（ApiSection / Token 管理 / maskToken）— `__tests__/ApiSection.test.tsx` 缺失
- ❌ **T-2014**：文档同步（ChangeLog + TASKS + PLAN）+ 版本号 2.9.0 同步

---

## 详细任务

### T-2013：前端 vitest 测试（ApiSection / Token 管理）

**目标**：新建 `src/components/features/settings/__tests__/ApiSection.test.tsx`，覆盖 ApiSection 全部交互路径；同时为 `useApiTokens.ts` 内的纯函数 `maskToken` 补单测。

#### 子任务 T-2013a：ApiSection.test.tsx

**参考模式**：[src/components/features/settings/__tests__/PersonalProfileSection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/PersonalProfileSection.test.tsx) + [src/components/features/settings/__tests__/AISection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/AISection.test.tsx)

**Mock 策略**：
- `vi.mock("@/hooks/useApiTokens")` 桩：4 个 mutation hook 返回受控 `mutateAsync` + `isPending` + `error`
- `vi.mock("@/lib/tauri", () => ({ call: vi.fn() }))`（保险，ApiSection 不直接用 call）
- 直接测试 `ApiSection` 组件（不绕 Settings 顶层，参考 AISection.test.tsx 模式）

**TestId 锚点**（已存在于 [ApiSection.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/ApiSection.tsx)）：
- `settings-api-section` / `api-enabled-switch` / `api-port-input` / `api-bind-select` / `api-bind-warn`
- `api-status` / `api-restart-btn` / `api-restart-hint` / `api-restart-error`
- `api-tokens-card` / `api-tokens-empty` / `api-tokens-list` / `api-token-row`
- `api-token-toggle` / `api-token-delete-btn` / `api-token-masked`
- `api-token-create-btn` / `api-create-dialog` / `api-create-name-input` / `api-create-submit-btn` / `api-create-error`
- `api-reveal-dialog` / `api-reveal-token` / `api-reveal-copy-btn` / `api-reveal-confirm-checkbox` / `api-reveal-close-btn`

**用例清单**（目标 14-16 个）：

1. **基础渲染**（3 用例）：
   - 默认 enabled=false 时显示「未启动」+ 端口/地址输入框 disabled
   - 启用后状态显示「运行中 @ http://127.0.0.1:1421/api/v1/」+ 输入框 enabled
   - bind=0.0.0.0 + enabled 时显示安全警示 `api-bind-warn`

2. **配置变更**（3 用例）：
   - 切换 enabled switch → onChange 收到 `{ ...api, enabled: true }`
   - 修改 port 输入框（值在 1024-65535）→ onChange 收到新 port
   - 修改 port 输入框（值 < 1024 或 > 65535）→ onChange 不触发（保留旧值）
   - 修改 bind select → onChange 收到新 bind

3. **重启流程**（3 用例）：
   - 配置变更后状态区出现「立即重启」按钮 + 「待重启」提示
   - 点击「立即重启」→ `useRestartApiServer.mutateAsync` 被调用 + 显示「已重启」hint
   - 重启失败时显示 `api-restart-error` 红色错误

4. **Token 列表**（3 用例）：
   - tokens 为空时显示 `api-tokens-empty` 占位
   - tokens 非空时渲染 `api-token-row`，启用徽章「启用」+ 掩码
   - 禁用 token 的 row 显示「禁用」徽章

5. **Token 操作**（4 用例）：
   - 点击 `api-token-toggle` → `useToggleApiToken.mutateAsync` 收到 `{ id, enabled }`
   - 点击 `api-token-delete-btn` → `useDeleteApiToken.mutateAsync` 收到 `id`
   - 点击 `api-token-create-btn` → `api-create-dialog` 出现
   - 在创建弹窗输入名称 + 点击生成 → `useCreateApiToken.mutateAsync` 收到名称 + 切换到 `api-reveal-dialog` 显示完整 token

6. **reveal 弹窗**（2 用例）：
   - 复制按钮点击后变为「已复制」（mock `navigator.clipboard.writeText`）
   - 勾选「我已保存」checkbox 后关闭按钮可点击

**验收**：`pnpm test:run` 通过，新增 14-16 个用例。

---

#### 子任务 T-2013b：useApiTokens maskToken 纯函数单测

新建 `src/hooks/__tests__/useApiTokens.test.ts`（或并入 ApiSection.test.tsx，倾向独立文件）

**用例清单**（4 个）：
1. token 长度 > 12 → 返回 `vada_xx••••••••yyyy` 形式（前 6 + 8 圆点 + 后 4）
2. token 长度 ≤ 12 → 返回同等数量 `•`
3. 空 token → 返回空字符串（边界）
4. 标准 vada_ + 32 字符 UUID（48 字符总）→ 验证掩码格式

**验证**：与 T-2013a 一起跑 `pnpm test:run` 全部通过。

---

### T-2014：文档同步 + 版本号 2.9.0

**目标**：把 v2.9.0 的全部改动沉淀到 3 个文档，并把版本号同步到 `tauri.conf.json` + `Cargo.toml`。

#### 子任务 T-2014a：docs/ChangeLog.md

**位置**：[docs/ChangeLog.md](file:///d:/Code/Rust/Vada/docs/ChangeLog.md) 顶部（v2.8.1 之前）

**新增章节 `## [2.9.0] - 2026-07-20`**，包含：

- **新增（Added）**：
  - **RESTful API 接入**（用户需求"项目需要支持 restful api，设置中提供 api 开启功能"）：
    - 后端：Axum 0.7 服务 + 7 资源路由（projects / project_notes / project_reviews / tasks / sub_tasks / tags / payment_nodes / health）
    - Bearer Token 鉴权（多 Token 管理，列表存 `settings.api.tokens`）
    - 设置 UI：API 接入分类（SettingsSidebar 第 9 项，Plug 图标）
    - 配置：总开关 / 端口（1024-65535，默认 1421）/ 绑定地址（127.0.0.1 / 0.0.0.0）
    - 0.0.0.0 暴露局域网时显示安全警示
    - Token 管理：生成（一次性完整显示 + 复制按钮 + "我已保存"勾选确认）/ 启用 / 禁用 / 删除
    - 服务状态指示（运行中 / 未启动 / 配置已修改待重启）+ 立即重启按钮
    - 与 Tauri IPC 复用相同的 service 层，DTO 结构完全一致
  - **API 手册** [docs/API.md](file:///d:/Code/Rust/Vada/docs/API.md)：491 行，涵盖启用 / 鉴权 / 错误 / 通用约定 / 8 类端点（健康检查 + 7 资源 CRUD）/ 完整 curl / Python / JS 示例

- **测试**：
  - **ApiSection 14-16 个新测试** [src/components/features/settings/__tests__/ApiSection.test.tsx](file:///d:/Code/Rust/Vada/src/components/features/settings/__tests__/ApiSection.test.tsx)
  - **maskToken 4 个纯函数单测**
  - **后端 API 集成测试**（已在之前完成）

- **验证**：
  - `pnpm tsc -b` TypeScript 类型检查通过
  - `pnpm test:run` 全部通过（含新增 18-20 个）
  - `cargo check` Rust 类型检查通过
  - `pnpm build` Vite 生产构建通过

#### 子任务 T-2014b：docs/TASKS.md

**位置 1**：[docs/TASKS.md](file:///d:/Code/Rust/Vada/docs/TASKS.md) 第 6 行

- 修改「上次更新」为：
  ```
  上次更新：2026-07-20（v2.9.0 RESTful API 接入：Axum 服务 + Bearer Token 鉴权 + 7 资源路由 + 设置 UI + API 文档）
  ```

**位置 2**：TASKS.md 末尾"汇总表"

- 新增 T-2010 / T-2011 / T-2012 / T-2013 / T-2014 五行（v2.9.0 全部子任务）
- 末尾「测试统计」更新到 v2.9.0 的总测试数

**位置 3**：TASKS.md 详细任务区

- 新增 T-2013 详细卡（按现有格式）
- 新增 T-2014 详细卡（按现有格式）
- 状态 ✅ 已完成 + 完成日期

#### 子任务 T-2014c：docs/PLAN.md

**位置**：[docs/PLAN.md](file:///d:/Code/Rust/Vada/docs/PLAN.md) 阶段表

- 在「阶段 10：M5 打包优化 / Bug 修复 / 文档收尾」之后新增：
  ```
  ├─ 阶段 11：M6 v2.9.0 RESTful API 接入 ✅
  │   ├─ T-2010 Axum 0.7 服务 + 7 资源路由 + 鉴权中间件 ✅
  │   ├─ T-2011 Token 管理 IPC + Settings 持久化 ✅
  │   ├─ T-2012 ApiSection UI + 重启流程 + 状态指示 ✅
  │   ├─ T-2013 前端 vitest 测试（ApiSection / Token 管理） ⬅ 本次
  │   └─ T-2014 文档同步（ChangeLog/TASKS/PLAN）+ 版本号 2.9.0 ⬅ 本次
  ```

#### 子任务 T-2014d：版本号同步

按 AGENTS.md 第 10 条铁律，必须同步 3 个文件：

- **src-tauri/tauri.conf.json** `version` 字段：`2.8.1` → `2.9.0`
- **src-tauri/Cargo.toml** `package.version` 字段：`2.8.1` → `2.9.0`
- **docs/ChangeLog.md** 已在 T-2014a 中加 `[2.9.0] - 2026-07-20`

---

## 关键文件清单（仅修改）

| 文件 | 类型 | 改动 |
| --- | --- | --- |
| `src/components/features/settings/__tests__/ApiSection.test.tsx` | 新建 | ~250-300 行测试（14-16 用例） |
| `src/hooks/__tests__/useApiTokens.test.ts` | 新建 | ~30 行测试（4 用例） |
| `docs/ChangeLog.md` | 修改 | 顶部新增 v2.9.0 章节 |
| `docs/TASKS.md` | 修改 | 「上次更新」+ 汇总表 + 详细任务卡（T-2013 / T-2014） |
| `docs/PLAN.md` | 修改 | 阶段 11 任务编排 |
| `src-tauri/tauri.conf.json` | 修改 | `version: "2.9.0"` |
| `src-tauri/Cargo.toml` | 修改 | `version = "2.9.0"` |

**不修改**（避免 scope creep）：
- `src/components/features/settings/ApiSection.tsx`（已完整）
- `src-tauri/src/api/**`（已完整）
- `src/hooks/useApiTokens.ts`（已完整）
- `docs/API.md`（已完整）

---

## 假设与决策

1. **测试范围**：仅补 ApiSection 组件测试 + maskToken 纯函数测试，不重写已通过的 Rust 集成测试
2. **不再扩展功能**：v2.9.0 主体已稳定，**只补测试 + 文档**，避免引入新 bug
3. **T-2013 / T-2014 合并执行**：两个任务同属收尾，单独开会话太碎；本计划合并为一次执行
4. **版本号统一 2.9.0**：根据 AGENTS.md 同日所有修改合并到同一版本号
5. **测试 mock 沿用 AISection 模式**：`vi.mock` 桩 hooks + QueryClientProvider 包裹，1 个 wrap() 工具函数

---

## 验收清单

执行完成后必须全部通过：

```bash
# 前端
pnpm tsc -b              # TypeScript 类型检查
pnpm test:run            # vitest 全部通过（含新增 18-20 个）
pnpm build               # Vite 生产构建

# 后端
cd src-tauri
cargo check              # Rust 类型检查
cargo test --lib api     # API 集成测试通过

# 版本号一致性
# - src-tauri/tauri.conf.json version = "2.9.0"
# - src-tauri/Cargo.toml package.version = "2.9.0"
# - docs/ChangeLog.md 顶部含 [2.9.0] - 2026-07-20
# - docs/TASKS.md 上次更新日期 2026-07-20
```

---

## 执行顺序

```
1. T-2013a：ApiSection.test.tsx（最长，~300 行）
2. T-2013b：useApiTokens.test.ts（maskToken 4 用例）
3. 运行 pnpm test:run → 验证全部通过
4. T-2014a：docs/ChangeLog.md 新增 v2.9.0 章节
5. T-2014b：docs/TASKS.md 同步
6. T-2014c：docs/PLAN.md 阶段 11
7. T-2014d：tauri.conf.json + Cargo.toml 版本号 → 2.9.0
8. 终验：tsc + test:run + cargo check + build
```

预计工时：~40 min（测试为主，文档同步机械）
