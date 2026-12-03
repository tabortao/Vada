/**
 * Settings 页「快捷键」卡片单元测试（v2.7.0 / T-1100 + v2.24.0 拆两块）
 *
 * 覆盖 [HotkeySection](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 的关键交互（聚焦「快捷录入」块）：
 * 1. 渲染：显示当前 hotkey 字符串 + 启用开关默认开
 * 2. 点击「录制」→ 进入录制模式（显示「取消录制（ESC）」按钮 + 提示文案）
 * 3. 录制中按 ESC → 退出录制
 * 4. 录制中按 Alt+F → 关闭录制
 * 5. 录制中按 Ctrl+Shift+A → 关闭录制
 * 6. 「恢复默认」按钮存在 + 当前已是 Alt+F 时按钮 disabled
 * 7. 「恢复默认」按钮在 hotkey 非默认时 enabled
 * 8. 「启用快捷键」开关组件存在
 * 9. hotkey=null 时 input 显示空字符串 + placeholder「未设置」
 *
 * 设计：HotkeySection 在 Settings 主组件内嵌，**不独立导出**。
 * 因此整体渲染 `<Settings />` + 完整 Provider 链，用 `data-testid="settings-hotkey-section"`
 * 锁定卡片作用域，再在其内部查询 testid（v2.24.0 改用 `hotkey-quick-add-*` 前缀）。
 *
 * Mock 策略：
 * - useSettings / useUpdateSettings：返回受控 data + mock mutateAsync
 * - useTaskStatuses：返回空数组
 * - @/lib/tauri：所有 call 桩（特别是 `ai_placeholders_list`）
 * - useUIStore：返回稳定 theme 状态
 * - @/lib/system：utilOpen 桩
 * - @tauri-apps/plugin-dialog：open 桩
 * - 复杂子组件（BackupPanel / StatusManageDialog / TopBar / ScrollArea）：用 vi.mock 替换为最小占位
 *
 * 每个测试独立 renderSettings（setup.ts 的 afterEach(cleanup) 自动 unmount）。
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { Settings } from "../Settings";
import type { Settings as SettingsType } from "@/types/settings";

// ---- mock 全局 hook / store / lib ----

const mockMutateAsync = vi.fn();
const mockSettingsRef: { current: SettingsType } = { current: {} as SettingsType };

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({
    data: mockSettingsRef.current,
    isLoading: false,
  }),
  useUpdateSettings: () => ({
    mutateAsync: mockMutateAsync,
  }),
  // v2.8.0：PersonalProfileSection 引入的 hook（hotkey 测试不验证头像，但必须存在以避免 mock 报错）
  useUploadAvatar: () => ({
    mutateAsync: vi.fn().mockResolvedValue("D:/VadaData/avatars/avatar.png"),
    isPending: false,
  }),
  useClearAvatar: () => ({
    mutateAsync: vi.fn().mockResolvedValue(undefined),
    isPending: false,
  }),
}));

vi.mock("@/hooks/useTaskStatuses", () => ({
  useTaskStatuses: () => ({ data: [] }),
}));

vi.mock("@/lib/tauri", () => ({
  call: vi.fn(async (cmd: string) => {
    if (cmd === "ai_placeholders_list") return [];
    return null;
  }),
}));

vi.mock("@/lib/system", () => ({
  utilOpen: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
}));

vi.mock("@/components/features/backup/BackupPanel", () => ({
  BackupPanel: () => <div data-testid="mock-backup-panel" />,
}));

vi.mock("@/components/features/tasks/StatusManageDialog", () => ({
  StatusManageDialog: () => <div data-testid="mock-status-dialog" />,
}));

vi.mock("@/components/layout/TopBar", () => ({
  TopBar: ({ title }: { title: string }) => <div data-testid="mock-topbar">{title}</div>,
}));

vi.mock("@/components/ui/scroll-area", () => ({
  ScrollArea: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="mock-scrollarea">{children}</div>
  ),
}));

// ---- helper ----

const DEFAULT_SETTINGS: SettingsType = {
  data_dir: "D:/VadaData",
  backup_dir: null,
  ai_providers: [],
  active_ai: null,
  ai_privacy_mode: true,
  report_schedule: { weekly_cron: "0 8 * * 1", monthly_cron: "0 9 1 * *" },
  report_templates: { weekly: "", monthly: "", yearly: "" },
  theme: "dark",
  accent_color: "#5B5BD6",
  notification_enabled: true,
  auto_backup: { enabled: false, cron: "0 2 * * *", keep_count: 7 },
  pomodoro_default_minutes: 25,
  quick_add_hotkey: "Alt+F",
  quick_add_popup_position: null,
  // v2.8.0：用户头像路径（测试中不验证头像，仅补字段以通过类型检查）
  avatar_path: null,
  // v2.9.0：RESTful API 配置（测试中不验证 API，仅补字段以通过类型检查）
  api: {
    enabled: false,
    port: 1421,
    bind: "127.0.0.1",
    tokens: [],
  },
  // T-3014 / v2.11.7：关闭窗口行为（测试中不验证，仅补字段以通过类型检查）
  close_action: "tray",
  // T-3031 / v2.12.1：最近备份历史（测试中不验证，仅补字段以通过类型检查）
  last_backups: [],
  // T-3033 / v2.13.0：MCP 端点配置（测试中不验证，仅补字段以通过类型检查）
  mcp: { enabled: false, cors_enabled: false, cors_origins: [] },
  // v2.24.0：默认启动页（测试中不验证，仅补字段以通过类型检查）
  default_route: "/",
  // v2.24.0：是否开机自启
  autostart_enabled: false,
  // v2.24.0：显示主窗口的全局快捷键
  show_window_hotkey: "Alt+V",
  // v2.27.0：任务台列表分组方式（测试中不验证，仅补字段以通过类型检查）
  task_list_group_by: "none",
  // v2.28.5：任务台列表排序方式（测试中不验证，仅补字段以通过类型检查）
  task_list_sort_key: "manual",
  task_list_sort_dir: "desc",
  // v2.30.7：任务台默认视图（测试中不验证，仅补字段以通过类型检查）
  task_default_view: "list",
  // v2.31.0 / T-3125：作息提醒（测试中不验证，仅补字段以通过类型检查）
  work_start_time: "09:00",
  work_lunch_time: "11:30",
  work_afternoon_time: "14:05",
  work_end_time: "18:00",
  // v2.32.0 / T-3126：喝水 / 站立提醒（测试中不验证）
  water_reminder_enabled: false,
  water_start_time: "09:00",
  water_end_time: "18:00",
  water_lunch_start: "13:00",
  water_lunch_end: "14:00",
  water_interval_minutes: 30,
  water_cup_ml: 250,
  water_reminder_last_fired: null,
  water_stand_reminder_enabled: true,
  water_stand_delay_minutes: 20,
  water_stand_for_log_id: null,
  work_reminder_enabled: false,
  work_reminder_last_fired: null,
  // v2.32.1：卡片停留秒数
  work_reminder_auto_close_seconds: 5,
  water_reminder_auto_close_seconds: 10,
  water_stand_auto_close_seconds: 10,
  // v2.32.2：日历隐藏周末（测试中不验证，仅补字段以通过类型检查）
  calendar_hide_weekends: false,
  // v2.35.1：Web 访问配置（测试中不验证）
  web: { lan_enabled: false },
};

function renderSettings(overrides: Partial<SettingsType> = {}) {
  mockSettingsRef.current = { ...DEFAULT_SETTINGS, ...overrides };
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // v2.11.0 T-3006：Settings 内部用 useSearchParams 读取 ?category=ai
  // 测试需要 MemoryRouter 提供 Router 上下文
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/settings"]}>
        <Settings />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/**
 * v2.7.10 / T-C2：设置页改为侧边栏布局，默认显示「数据与备份」分类。
 * 现有 hotkey 测试需要先点击侧边栏「快捷录入」分类才能看到 HotkeySection。
 * 保留 `renderSettings()` 不变（用于新增的侧边栏测试），
 * 9 个 hotkey 测试改用 `renderSettingsAndOpenHotkey()`。
 */
function renderSettingsAndOpenHotkey(overrides: Partial<SettingsType> = {}) {
  const result = renderSettings(overrides);
  fireEvent.click(screen.getByTestId("settings-nav-hotkey"));
  return result;
}

beforeEach(() => {
  mockMutateAsync.mockReset();
  mockMutateAsync.mockResolvedValue(undefined);
});

// ---- 测试 ----

describe("Settings - HotkeySection（v2.7.0 / T-1100 + v2.7.10 侧边栏适配 + v2.24.0 拆两块）", () => {
  it("1. 渲染：显示当前 hotkey 字符串「Alt+F」+ 启用开关默认开", () => {
    renderSettingsAndOpenHotkey();
    const card = screen.getByTestId("settings-hotkey-section");
    // input 显示当前快捷键
    const input = within(card).getByTestId("hotkey-quick-add-input") as HTMLInputElement;
    expect(input.value).toBe("Alt+F");
    expect(input.readOnly).toBe(true);
    // 启用开关存在
    const sw = within(card).getByTestId("hotkey-quick-add-enabled-switch");
    expect(sw).toBeInTheDocument();
  });

  it("2. 点击「录制」→ 进入录制模式（显示「取消录制（ESC）」按钮 + 提示文案）", () => {
    renderSettingsAndOpenHotkey();
    const card = screen.getByTestId("settings-hotkey-section");
    const recordBtn = within(card).getByTestId("hotkey-quick-add-record-btn");
    fireEvent.click(recordBtn);
    // 取消录制按钮出现
    const cancelBtn = within(card).getByTestId("hotkey-quick-add-cancel-record");
    expect(cancelBtn).toBeInTheDocument();
    // 录制提示文案出现
    const hint = within(card).getByTestId("hotkey-quick-add-record-hint");
    expect(hint.textContent).toContain("请按下组合键");
  });

  it("3. 录制中按 ESC → 退出录制（恢复显示「录制」按钮）", () => {
    renderSettingsAndOpenHotkey();
    const card = screen.getByTestId("settings-hotkey-section");
    fireEvent.click(within(card).getByTestId("hotkey-quick-add-record-btn"));
    expect(within(card).getByTestId("hotkey-quick-add-cancel-record")).toBeInTheDocument();

    // 模拟录制中按 ESC
    fireEvent.keyDown(window, { key: "Escape" });
    // 录制按钮重新出现
    expect(within(card).getByTestId("hotkey-quick-add-record-btn")).toBeInTheDocument();
    expect(within(card).queryByTestId("hotkey-quick-add-cancel-record")).not.toBeInTheDocument();
  });

  it("4. 录制中按 Alt+F → 关闭录制（恢复「录制」按钮）", async () => {
    renderSettingsAndOpenHotkey();
    const card = screen.getByTestId("settings-hotkey-section");
    fireEvent.click(within(card).getByTestId("hotkey-quick-add-record-btn"));

    // 模拟 keydown 事件：altKey=true, key="f"
    fireEvent.keyDown(window, { key: "f", altKey: true });

    // 录制关闭（恢复「录制」按钮）
    await waitFor(() => {
      expect(within(card).getByTestId("hotkey-quick-add-record-btn")).toBeInTheDocument();
    });
  });

  it("5. 录制中按 Ctrl+Shift+A → 关闭录制", async () => {
    renderSettingsAndOpenHotkey();
    const card = screen.getByTestId("settings-hotkey-section");
    fireEvent.click(within(card).getByTestId("hotkey-quick-add-record-btn"));

    // 模拟 Ctrl+Shift+A
    fireEvent.keyDown(window, {
      key: "a",
      ctrlKey: true,
      shiftKey: true,
    });

    await waitFor(() => {
      expect(within(card).getByTestId("hotkey-quick-add-record-btn")).toBeInTheDocument();
    });
  });

  it("6. 「恢复默认」按钮 + 当前已是 Alt+F 时按钮 disabled", () => {
    renderSettingsAndOpenHotkey({ quick_add_hotkey: "Alt+F" });
    const card = screen.getByTestId("settings-hotkey-section");
    const resetBtn = within(card).getByTestId("hotkey-quick-add-reset-btn") as HTMLButtonElement;
    expect(resetBtn).toBeInTheDocument();
    // 当前已为 Alt+F → 按钮 disabled
    expect(resetBtn.disabled).toBe(true);
  });

  it("7. 「恢复默认」按钮在 hotkey 非默认时 enabled", () => {
    renderSettingsAndOpenHotkey({ quick_add_hotkey: "Alt+Q" });
    const card = screen.getByTestId("settings-hotkey-section");
    const resetBtn = within(card).getByTestId("hotkey-quick-add-reset-btn") as HTMLButtonElement;
    expect(resetBtn.disabled).toBe(false);
  });

  it("8. 「启用快捷键」开关组件存在（hotkey=Alt+F 时）", () => {
    renderSettingsAndOpenHotkey({ quick_add_hotkey: "Alt+F" });
    const card = screen.getByTestId("settings-hotkey-section");
    const sw = within(card).getByTestId("hotkey-quick-add-enabled-switch");
    expect(sw).toBeInTheDocument();
    const input = within(card).getByTestId("hotkey-quick-add-input") as HTMLInputElement;
    expect(input.value).toBe("Alt+F");
  });

  it("9. settings.quick_add_hotkey=null 时 Settings 顶层用 ?? 兜底为「Alt+F」", () => {
    // Settings.tsx 改成 `quickAddHotkey={settings.quick_add_hotkey ?? "Alt+F"}`，
    // 即使用户禁用（settings 层存 null），HotkeyRow 收到的 hotkey 仍为 "Alt+F"（占位）。
    // 实际"启用/禁用"由 HotkeyRow 内 Switch 状态决定（Switch checked = hotkey !== null）
    renderSettingsAndOpenHotkey({ quick_add_hotkey: null });
    const card = screen.getByTestId("settings-hotkey-section");
    const input = within(card).getByTestId("hotkey-quick-add-input") as HTMLInputElement;
    // Settings 层兜底：input 显示 "Alt+F"
    expect(input.value).toBe("Alt+F");
  });
});

/**
 * v2.7.10 / T-C2 + v2.8.0 默认页调整 + v2.24.0 默认页改为「通用」
 */
describe("Settings - 侧边栏（v2.7.10 / T-C2 + v2.8.0 默认页调整 + v2.24.0 改默认「通用」）", () => {
  it("1. v2.24.0：默认选中「通用」分类（v2.8.0 原为「个人资料」,v2.24.0 改为「通用」）", () => {
    renderSettings();
    // 侧边栏存在
    expect(screen.getByTestId("settings-sidebar")).toBeInTheDocument();
    // 默认 general 包含 bg-primary/10 高亮
    const active = screen.getByTestId("settings-nav-general");
    expect(active.className).toContain("bg-primary/10");
    // personal 不再是默认激活
    const personal = screen.getByTestId("settings-nav-personal");
    expect(personal.className).not.toContain("bg-primary/10");
  });

  it("2. 点击「快捷键」→ 切换到 HotkeySection", () => {
    renderSettings();
    // 初始无 hotkey section（默认是通用）
    expect(screen.queryByTestId("settings-hotkey-section")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("settings-nav-hotkey"));
    // 切换后 hotkey section 出现
    expect(screen.getByTestId("settings-hotkey-section")).toBeInTheDocument();
  });

  it("3. AISection 不再渲染「AI 隐私模式」开关（v2.7.10 取消）", () => {
    renderSettings();
    fireEvent.click(screen.getByTestId("settings-nav-ai"));
    // 「AI 隐私模式」字样不存在
    expect(screen.queryByText(/AI 隐私模式/)).not.toBeInTheDocument();
  });

  it("4. 「报告占位符说明」卡片已删除（v2.7.10 取消）", () => {
    renderSettings();
    // 侧边栏无对应入口
    expect(screen.queryByTestId("settings-nav-placeholder")).not.toBeInTheDocument();
    // 任意分类下都看不到「报告占位符说明」
    fireEvent.click(screen.getByTestId("settings-nav-data-backup"));
    expect(screen.queryByText(/报告占位符说明/)).not.toBeInTheDocument();
  });
});
