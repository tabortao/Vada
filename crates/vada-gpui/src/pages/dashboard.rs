//! 仪表盘页（GPUI 版 / 2026-10-20，对照 React Dashboard.tsx）
//!
//! 内容：5 个统计卡（进行中项目 / 今日待办 / 今日完成 / 逾期 / 本周完成）
//! + 今日待办列表 + 项目总览（进度）+ 最近动态。
//! 数据：`DashboardService::stats()` 读真实 vada.db。

use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::theme::ActiveTheme;
use gpui_kit::prelude::*;
use gpui_kit::{div, App, Context, FontWeight, IntoElement, ParentElement, Render, Styled, Window};
use vada_core::db::models::common::{ActivityItem, DashboardStats, ProjectSummary, TaskListItem};
use vada_core::services::dashboard_service::DashboardService;

use super::common::{card, empty_hint, loading_hint, page, short_date, PageHeader, StatCard};
use crate::app_state::{spawn_db, VadaApp};
use crate::nav::{ActivePage, Nav};

/// 仪表盘页面
pub struct DashboardPage {
    /// 统计数据（None = 加载中）
    stats: Option<DashboardStats>,
    /// 是否已发起首帧加载（避免 render 死循环）
    loaded: bool,
}

impl DashboardPage {
    /// 构建页面（导航切回本页时自动刷新）
    pub fn new(nav: Nav, cx: &mut Context<Self>) -> Self {
        cx.observe(&nav, move |this, nav, cx| {
            if nav.read(cx).active == ActivePage::Dashboard {
                this.reload(cx);
            }
        })
        .detach();
        Self {
            stats: None,
            loaded: false,
        }
    }

    /// 重新加载统计（导航切回 / 刷新按钮）
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        self.loaded = true;
        self.stats = None;
        self.load(cx);
    }

    /// 拉取统计数据
    fn load(&mut self, cx: &mut Context<Self>) {
        let svc = DashboardService::new(VadaApp::global(cx).state().sea.clone());
        spawn_db(cx, async move { svc.stats().await }, |this, _cx, stats| {
            this.stats = Some(stats);
        });
    }

    /// 刷新按钮回调（弱引用回页面实体）
    fn refresh(this: &gpui_kit::WeakEntity<Self>, _ev: &gpui_kit::ClickEvent, _w: &mut Window, cx: &mut App) {
        let _ = this.update(cx, |page, cx| {
            page.reload(cx);
            cx.notify();
        });
    }
}

impl Render for DashboardPage {
    fn render(&mut self, _w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        // 首帧自动加载（render 内标记 loaded 防循环）
        if !self.loaded {
            self.loaded = true;
            self.load(cx);
        }

        let theme = cx.theme();
        match &self.stats {
            None => page("dashboard", vec![loading_hint().into_any_element()]),
            Some(stats) => page(
                "dashboard",
                vec![
                    // 头部（标题 + 刷新按钮）
                    PageHeader::new("仪表盘")
                        .subtitle("今日工作概览")
                        .action(
                            Button::new("dashboard-refresh")
                                .label("刷新")
                                .secondary()
                                .on_click({
                                    let this = cx.entity().downgrade();
                                    move |ev, w, cx| Self::refresh(&this, ev, w, cx)
                                }),
                        )
                        .into_any_element(),
                    // 统计卡片行
                    stat_row(theme, stats).into_any_element(),
                    // 今日待办 + 项目总览
                    two_column(theme, stats).into_any_element(),
                ],
            ),
        }
    }
}

/// 统计卡片行（5 张：项目/待办/完成/逾期/本周）
fn stat_row(theme: &gpui_kit::component::theme::Theme, stats: &DashboardStats) -> impl IntoElement {
    div()
        .flex()
        .flex_none()
        .flex_row()
        .gap_4()
        .child(StatCard::new("进行中项目", stats.active_projects.to_string(), theme.foreground))
        .child(StatCard::new("今日待办", stats.today_todo.to_string(), theme.foreground))
        .child(StatCard::new("今日完成", stats.today_done.to_string(), theme.success))
        .child(StatCard::new("逾期任务", stats.overdue_tasks.to_string(), theme.danger))
        .child(StatCard::new("本周完成", stats.week_done.to_string(), theme.info))
}

/// 双栏：今日待办（左）+ 项目总览（右）；下方最近动态
fn two_column(theme: &gpui_kit::component::theme::Theme, stats: &DashboardStats) -> impl IntoElement {
    div()
        .flex()
        .flex_col()
        .flex_1()
        .min_h_0()
        .gap_4()
        .child(
            div()
                .flex()
                .flex_row()
                .flex_1()
                .min_h_0()
                .gap_4()
                .child(today_todo_panel(theme, &stats.today_todo_list))
                .child(project_overview_panel(theme, &stats.project_summaries)),
        )
        .child(recent_activities_panel(theme, &stats.recent_activities))
}

/// 今日待办面板（最多 8 条）
fn today_todo_panel(theme: &gpui_kit::component::theme::Theme, items: &[TaskListItem]) -> impl IntoElement {
    let rows = items.iter().map(|t| {
        div()
            .id(format!("todo-{}", t.id))
            .flex()
            .flex_row()
            .items_center()
            .gap_3()
            .py_2()
            .child(
                div()
                    .flex_1()
                    .text_size(gpui_kit::rems(0.875))
                    .child(t.title.clone()),
            )
            .child(
                div()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.muted_foreground)
                    .child(t.project_name.clone().unwrap_or_else(|| "无项目".into())),
            )
            .child(
                div()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.muted_foreground)
                    .child(short_date(&t.due_date)),
            )
    });

    card()
        .flex_1()
        .min_w_0()
        .child(section_title("今日待办"))
        .when(items.is_empty(), |this| {
            this.child(div().py_8().flex().flex_1().items_center().justify_center().child("今日暂无待办"))
        })
        .children(rows)
}

/// 项目总览面板（最多 6 个，含进度条）
fn project_overview_panel(theme: &gpui_kit::component::theme::Theme, items: &[ProjectSummary]) -> impl IntoElement {
    let rows = items.iter().map(|p| {
        let rate = p.progress.completion_rate / 100.0;
        div()
            .id(format!("project-{}", p.id))
            .flex()
            .flex_col()
            .gap_1p5()
            .py_2()
            .child(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.875))
                            .child(p.name.clone()),
                    )
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(if p.overdue_count > 0 { theme.danger } else { theme.muted_foreground })
                            .child(format!(
                                "{}/{} · 逾期 {}",
                                p.progress.completed, p.progress.total, p.overdue_count
                            )),
                    ),
            )
            .child(progress_bar(theme, rate))
    });

    card()
        .flex_1()
        .min_w_0()
        .child(section_title("项目总览"))
        .when(items.is_empty(), |this| {
            this.child(empty_hint("暂无进行中项目"))
        })
        .children(rows)
}

/// 最近动态面板（最多 10 条）
fn recent_activities_panel(theme: &gpui_kit::component::theme::Theme, items: &[ActivityItem]) -> impl IntoElement {
    let rows = items.iter().map(|a| {
        let (label, color) = match a.kind.as_str() {
            "task_completed" => ("完成", theme.success),
            "task_created" => ("新建", theme.info),
            _ => ("更新", theme.muted_foreground),
        };
        div()
            .id(format!("activity-{}", a.id))
            .flex()
            .flex_row()
            .items_center()
            .gap_3()
            .py_1p5()
            .child(super::common::badge(label, theme.background, color))
            .child(
                div()
                    .flex_1()
                    .text_size(gpui_kit::rems(0.8125))
                    .child(a.title.clone()),
            )
            .child(
                div()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.muted_foreground)
                    .child(short_date(&Some(a.at.clone()))),
            )
    });

    card()
        .flex_none()
        .child(section_title("最近动态"))
        .when(items.is_empty(), |this| {
            this.child(empty_hint("暂无动态"))
        })
        .children(rows)
}

/// 小节标题
fn section_title(text: &str) -> impl IntoElement {
    div()
        .text_size(gpui_kit::rems(0.9375))
        .font_weight(FontWeight::BOLD)
        .child(text.to_string())
}

/// 进度条（0.0-1.0）
fn progress_bar(theme: &gpui_kit::component::theme::Theme, rate: f64) -> impl IntoElement {
    let pct = rate.clamp(0.0, 1.0);
    div()
        .flex_none()
        .h_1p5()
        .rounded_full()
        .bg(theme.muted)
        .overflow_hidden()
        .child(
            div()
                .h_full()
                .w(relative(pct))
                .rounded_full()
                .bg(theme.success),
        )
}

/// 相对宽度辅助（进度条填充比例）
fn relative(pct: f64) -> gpui_kit::DefiniteLength {
    gpui_kit::DefiniteLength::Fraction(pct as f32)
}
