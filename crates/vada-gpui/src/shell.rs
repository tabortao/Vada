//! 应用外壳（GPUI 版 / 2026-10-20）
//!
//! 左侧固定导航栏（220px）+ 右侧页面内容区。
//! 页面实体常驻（切换不丢状态）；项目详情为单例页面，跟随
//! [`NavState::detail_id`] 自动重载。

use gpui_kit::component::theme::ActiveTheme;
use gpui_kit::prelude::*;
use gpui_kit::{div, px, AnyElement, Context, Entity, FontWeight, IntoElement, Render, Styled, Window};

use crate::nav::{ActivePage, Nav, NAV_ITEMS};
use crate::pages::calendar::CalendarPage;
use crate::pages::dashboard::DashboardPage;
use crate::pages::project_detail::ProjectDetailPage;
use crate::pages::projects::ProjectsPage;
use crate::pages::reports::ReportsPage;
use crate::pages::review::ReviewPage;
use crate::pages::settings::SettingsPage;
use crate::pages::tasks::TasksPage;

/// 应用主外壳
pub struct AppShell {
    nav: Nav,
    dashboard: Entity<DashboardPage>,
    projects: Entity<ProjectsPage>,
    project_detail: Entity<ProjectDetailPage>,
    tasks: Entity<TasksPage>,
    calendar: Entity<CalendarPage>,
    reports: Entity<ReportsPage>,
    review: Entity<ReviewPage>,
    settings: Entity<SettingsPage>,
}

impl AppShell {
    /// 构建外壳：创建全部页面实体（只建一次，页面自行懒加载数据）
    pub fn new(nav: Nav, _window: &mut Window, cx: &mut Context<Self>) -> Self {
        let dashboard = cx.new(|cx| DashboardPage::new(nav.clone(), cx));
        let projects = cx.new(|cx| ProjectsPage::new(nav.clone(), cx));
        let project_detail = cx.new(|cx| ProjectDetailPage::new(nav.clone(), cx));
        let tasks = cx.new(|cx| TasksPage::new(nav.clone(), cx));
        let calendar = cx.new(|cx| CalendarPage::new(nav.clone(), cx));
        let reports = cx.new(|cx| ReportsPage::new(nav.clone(), cx));
        let review = cx.new(|cx| ReviewPage::new(nav.clone(), cx));
        let settings = cx.new(|cx| SettingsPage::new(nav.clone(), cx));

        // 导航变化 → 外壳重渲染（页面切换）
        cx.observe(&nav, |_, _, cx| cx.notify()).detach();

        Self {
            nav,
            dashboard,
            projects,
            project_detail,
            tasks,
            calendar,
            reports,
            review,
            settings,
        }
    }

    /// 导航项（整行可点击）
    fn nav_item(&self, page: ActivePage, current: &ActivePage, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme();
        let is_active = page == *current;
        let click_page = page.clone();
        let item = div()
            .id(format!("nav-item-{}", page.label()))
            .flex()
            .flex_row()
            .items_center()
            .gap_3()
            .w_full()
            .px_3()
            .py_2()
            .rounded_md()
            .cursor_pointer()
            .text_size(gpui_kit::rems(0.875))
            .when(is_active, |s| {
                s.bg(theme.primary)
                    .text_color(theme.primary_foreground)
                    .font_weight(FontWeight::MEDIUM)
            })
            .when(!is_active, |s| {
                s.text_color(theme.sidebar_foreground)
                    .hover(|s| s.bg(theme.sidebar_accent))
            })
            .on_click(cx.listener(move |this, _, _, cx| {
                this.nav.update(cx, |nav, cx| {
                    nav.goto(click_page.clone());
                    cx.notify();
                });
            }))
            .child(
                // 活跃页左侧指示条
                div()
                    .flex_none()
                    .w(px(3.))
                    .h(px(14.))
                    .rounded_full()
                    .bg(if is_active { theme.primary_foreground } else { theme.sidebar }),
            )
            .child(page.label().to_string());
        item.into_any_element()
    }
}

impl Render for AppShell {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme().clone();
        let active = self.nav.read(cx).active.clone();

        let main_items = NAV_ITEMS
            .iter()
            .filter(|p| **p != ActivePage::Settings)
            .map(|p| self.nav_item(p.clone(), &active, cx))
            .collect::<Vec<_>>();
        let settings_item = self.nav_item(ActivePage::Settings, &active, cx);

        let current_page: AnyElement = match active {
            ActivePage::Dashboard => self.dashboard.clone().into_any_element(),
            ActivePage::Projects => self.projects.clone().into_any_element(),
            ActivePage::ProjectDetail => self.project_detail.clone().into_any_element(),
            ActivePage::Tasks => self.tasks.clone().into_any_element(),
            ActivePage::Calendar => self.calendar.clone().into_any_element(),
            ActivePage::Reports => self.reports.clone().into_any_element(),
            ActivePage::Review => self.review.clone().into_any_element(),
            ActivePage::Settings => self.settings.clone().into_any_element(),
        };

        div()
            .flex()
            .flex_row()
            .size_full()
            .bg(theme.background)
            .text_color(theme.foreground)
            // 左侧导航栏
            .child(
                div()
                    .flex()
                    .flex_col()
                    .flex_none()
                    .w(px(220.))
                    .h_full()
                    .bg(theme.sidebar)
                    .border_r_1()
                    .border_color(theme.sidebar_border)
                    // 品牌区
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .gap_1()
                            .px_4()
                            .pt_5()
                            .pb_4()
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(1.25))
                                    .font_weight(FontWeight::BOLD)
                                    .child("Vada"),
                            )
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.6875))
                                    .text_color(theme.muted_foreground)
                                    .child("个人工作台 · GPUI"),
                            ),
                    )
                    // 主功能导航
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .flex_1()
                            .gap_1()
                            .px_3()
                            .children(main_items),
                    )
                    // 底部：设置 + 版本
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .gap_2()
                            .px_3()
                            .pb_4()
                            .child(settings_item)
                            .child(
                                div()
                                    .px_3()
                                    .text_size(gpui_kit::rems(0.6875))
                                    .text_color(theme.muted_foreground)
                                    .child(format!("v{} · Rust 原生", env!("CARGO_PKG_VERSION"))),
                            ),
                    ),
            )
            // 右侧内容
            .child(
                div()
                    .flex()
                    .flex_col()
                    .flex_1()
                    .min_w_0()
                    .h_full()
                    .child(current_page),
            )
    }
}
