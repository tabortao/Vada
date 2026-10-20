//! 导航状态（GPUI 版 / 2026-10-20）
//!
//! [`NavState`] 是跨页面共享的 GPUI Entity：
//! - 左侧导航点击 → 更新 `active`
//! - 项目列表点击「打开详情」→ 更新 `active = ProjectDetail` + `detail_id`
//! - Shell 通过 `cx.observe(&nav)` 感知变化并重渲染（切页）

use gpui_kit::Entity;

/// 当前激活页面
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ActivePage {
    /// 仪表盘
    Dashboard,
    /// 项目列表
    Projects,
    /// 项目详情（`detail_id` 指定项目）
    ProjectDetail,
    /// 任务台
    Tasks,
    /// 日历
    Calendar,
    /// 报告
    Reports,
    /// 复盘
    Review,
    /// 设置
    Settings,
}

impl ActivePage {
    /// 导航显示名
    pub fn label(&self) -> &'static str {
        match self {
            ActivePage::Dashboard => "仪表盘",
            ActivePage::Projects => "项目",
            ActivePage::ProjectDetail => "项目详情",
            ActivePage::Tasks => "任务台",
            ActivePage::Calendar => "日历",
            ActivePage::Reports => "报告",
            ActivePage::Review => "复盘",
            ActivePage::Settings => "设置",
        }
    }

    /// 设置中的默认路由 → 启动页（未知路由回落到仪表盘）
    pub fn from_route(route: &str) -> Self {
        match route {
            "/tasks" => ActivePage::Tasks,
            "/projects" => ActivePage::Projects,
            "/calendar" => ActivePage::Calendar,
            "/reports" => ActivePage::Reports,
            "/review" => ActivePage::Review,
            _ => ActivePage::Dashboard,
        }
    }
}

/// 导航顺序（左导航渲染顺序）
pub const NAV_ITEMS: &[ActivePage] = &[
    ActivePage::Dashboard,
    ActivePage::Projects,
    ActivePage::Tasks,
    ActivePage::Calendar,
    ActivePage::Reports,
    ActivePage::Review,
    ActivePage::Settings,
];

/// 跨页面共享导航状态（GPUI Entity，非 Render）
#[derive(Debug, Clone)]
pub struct NavState {
    /// 当前激活页面
    pub active: ActivePage,
    /// ProjectDetail 激活时的项目 ID
    pub detail_id: Option<String>,
}

impl Default for NavState {
    fn default() -> Self {
        Self {
            active: ActivePage::Dashboard,
            detail_id: None,
        }
    }
}

impl NavState {
    /// 切换到普通页面（清空详情上下文）
    pub fn goto(&mut self, page: ActivePage) {
        if page != ActivePage::ProjectDetail {
            self.detail_id = None;
        }
        self.active = page;
    }

    /// 打开项目详情
    pub fn open_detail(&mut self, project_id: String) {
        self.active = ActivePage::ProjectDetail;
        self.detail_id = Some(project_id);
    }
}

/// 便捷类型别名
pub type Nav = Entity<NavState>;
