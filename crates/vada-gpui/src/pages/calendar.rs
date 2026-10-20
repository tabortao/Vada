//! 日历页（GPUI 版 / 2026-10-20，对照 React Calendar.tsx）
//!
//! 年 / 月 / 周 / 日程四种视图；上一期间 / 今天 / 下一期间；
//! 点击日期新建任务（预填截止日期），点击任务编辑。
//! 数据：TaskService（按锚点日期 `due_date ?? created_at` 客户端投影）。

use chrono::{Datelike, Duration, NaiveDate};
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::theme::ActiveTheme;
use gpui_kit::prelude::*;
use gpui_kit::{
    div, px, AnyElement, Context, FontWeight, IntoElement, Render, Styled, Window,
};
use vada_core::db::models::project::Project;
use vada_core::db::models::task::{Task, TaskFilter};
use vada_core::db::models::task_status::TaskStatus;
use vada_core::services::project_service::ProjectService;
use vada_core::services::task_service::TaskService;
use vada_core::services::task_status_service::TaskStatusService;

use super::common::{
    card, empty_hint, loading_hint, page, with_alpha, PageHeader,
};
use super::task_form::{TaskForm, TaskFormHost};
use crate::app_state::{spawn_db_result, VadaApp};
use crate::nav::{ActivePage, Nav};
use crate::util::{month_grid, start_of_week, task_anchor_day, today};

/// 日历视图
#[derive(Clone, Copy, PartialEq, Eq)]
enum CalView {
    Year,
    Month,
    Week,
    Agenda,
}

impl CalView {
    fn label(self) -> &'static str {
        match self {
            CalView::Year => "年视图",
            CalView::Month => "月视图",
            CalView::Week => "周视图",
            CalView::Agenda => "日程视图",
        }
    }
}

const WEEKDAYS: &[&str] = &["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

/// 日历页面
pub struct CalendarPage {
    view: CalView,
    cursor: NaiveDate,
    tasks: Vec<Task>,
    projects: Vec<Project>,
    statuses: Vec<TaskStatus>,
    form: Option<TaskForm>,
    loaded: bool,
    loading: bool,
    error: Option<String>,
}

impl CalendarPage {
    /// 构建页面并监听导航
    pub fn new(nav: Nav, cx: &mut Context<Self>) -> Self {
        cx.observe(&nav, |this, nav, cx| {
            if nav.read(cx).active == ActivePage::Calendar {
                this.reload(cx);
            }
        })
        .detach();
        Self {
            view: CalView::Month,
            cursor: today(),
            tasks: Vec::new(),
            projects: Vec::new(),
            statuses: Vec::new(),
            form: None,
            loaded: false,
            loading: false,
            error: None,
        }
    }

    /// 拉取全部任务 / 项目 / 状态字典
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        self.loaded = true;
        self.loading = true;
        self.error = None;
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                let tasks = TaskService::new(sea.clone())
                    .list(TaskFilter::default())
                    .await?;
                let projects = ProjectService::new(sea.clone()).list(false, None).await?;
                let statuses = TaskStatusService::new(sea).list().await?;
                Ok((tasks, projects, statuses))
            },
            |this, cx, (tasks, projects, statuses)| {
                this.tasks = tasks;
                this.projects = projects;
                this.statuses = statuses;
                this.loading = false;
                cx.notify();
            },
            |this, cx, err| {
                this.loading = false;
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn shift(&mut self, delta: i32, cx: &mut Context<Self>) {
        self.cursor = match self.view {
            CalView::Year => add_months(self.cursor, delta * 12),
            CalView::Month | CalView::Agenda => add_months(self.cursor, delta),
            CalView::Week => self.cursor + Duration::days(7 * delta as i64),
        };
        cx.notify();
    }

    fn set_view(&mut self, view: CalView, cx: &mut Context<Self>) {
        self.view = view;
        cx.notify();
    }

    fn ensure_form(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.form.is_none() {
            self.form = Some(TaskForm::new(window, cx));
        }
        if let Some(form) = self.form.as_mut() {
            form.set_options(
                self.projects
                    .iter()
                    .map(|p| (p.id.clone(), p.name.clone()))
                    .collect(),
                self.statuses.clone(),
            );
        }
    }

    fn open_create_on(&mut self, date: NaiveDate, window: &mut Window, cx: &mut Context<Self>) {
        self.ensure_form(window, cx);
        if let Some(form) = self.form.as_mut() {
            form.open_create(
                window,
                cx,
                Some(format!("{}T00:00", date.format("%Y-%m-%d"))),
                None,
            );
        }
        cx.notify();
    }

    fn edit_task(&mut self, task: &Task, window: &mut Window, cx: &mut Context<Self>) {
        self.ensure_form(window, cx);
        if let Some(form) = self.form.as_mut() {
            form.open_edit(window, cx, task);
        }
        cx.notify();
    }

    fn save_form(&mut self, cx: &mut Context<Self>) {
        let Some(form) = self.form.as_ref() else { return };
        let data = match form.data(cx) {
            Ok(d) => d,
            Err(err) => {
                if let Some(form) = self.form.as_mut() {
                    form.error = Some(err);
                }
                cx.notify();
                return;
            }
        };
        let editing = form.editing_id.clone();
        let sea = VadaApp::global(cx).state().sea.clone();
        if let Some(id) = editing {
            let update = TaskForm::to_update(&data);
            spawn_db_result(
                cx,
                async move {
                    TaskService::new(sea.clone()).update(&id, update).await?;
                    TaskService::new(sea)
                        .move_to_project(&id, data.project_id)
                        .await?;
                    Ok(())
                },
                |this, cx, _| {
                    if let Some(form) = this.form.as_mut() {
                        form.close();
                    }
                    this.reload(cx);
                },
                |this, cx, err| {
                    if let Some(form) = this.form.as_mut() {
                        form.error = Some(err);
                    }
                    cx.notify();
                },
            );
        } else {
            let input = TaskForm::to_input(data);
            spawn_db_result(
                cx,
                async move {
                    TaskService::new(sea).create(input).await?;
                    Ok(())
                },
                |this, cx, _| {
                    if let Some(form) = this.form.as_mut() {
                        form.close();
                    }
                    this.reload(cx);
                },
                |this, cx, err| {
                    if let Some(form) = this.form.as_mut() {
                        form.error = Some(err);
                    }
                    cx.notify();
                },
            );
        }
    }

    fn tasks_on(&self, date: NaiveDate) -> Vec<&Task> {
        self.tasks
            .iter()
            .filter(|t| task_anchor_day(t.due_date.as_deref(), &t.created_at) == Some(date))
            .collect()
    }

    fn project_color(&self, id: Option<&str>, cx: &Context<Self>) -> gpui_kit::Hsla {
        let fallback = cx.theme().primary;
        id.and_then(|id| self.projects.iter().find(|p| p.id == id))
            .and_then(|p| p.color.as_deref())
            .and_then(super::common::parse_hex_color)
            .map(|v| gpui_kit::rgb(v).into())
            .unwrap_or(fallback)
    }

    /// 任务小条（月 / 周视图）
    fn task_pill(&self, task: &Task, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let color = self.project_color(task.project_id.as_deref(), cx);
        let terminal = self
            .statuses
            .iter()
            .find(|s| s.value == task.status)
            .map(|s| s.kind != "active")
            .unwrap_or(false);
        let task = task.clone();
        div()
            .id(format!("cal-task-{}", task.id))
            .flex()
            .flex_row()
            .items_center()
            .gap_1()
            .px_1p5()
            .py_0p5()
            .rounded_sm()
            .cursor_pointer()
            .bg(with_alpha(color, 0.14))
            .border_l(px(2.))
            .border_color(color)
            .text_size(gpui_kit::rems(0.6875))
            .when(terminal, |s| s.text_color(theme.muted_foreground))
            .child(task.title.clone())
            .on_click(cx.listener(move |this, _, window, cx| {
                cx.stop_propagation();
                this.edit_task(&task, window, cx);
            }))
            .into_any_element()
    }

    /// 月视图
    fn month_view(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let grid = month_grid(self.cursor.year(), self.cursor.month());
        let current_month = self.cursor.month();
        let header = div()
            .flex()
            .flex_row()
            .children(WEEKDAYS.iter().map(|name| {
                div()
                    .flex_1()
                    .py_1()
                    .text_center()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.muted_foreground)
                    .child(*name)
            }));
        let rows = grid.into_iter().map(|week| {
            div()
                .flex()
                .flex_row()
                .flex_1()
                .children(week.into_iter().map(|date| {
                    let in_month = date.month() == current_month;
                    let is_today = date == today();
                    let tasks = self.tasks_on(date);
                    let visible = tasks.iter().take(3);
                    let more = tasks.len().saturating_sub(3);
                    let day = date;
                    div()
                        .id(format!("cal-day-{}", date.format("%Y-%m-%d")))
                        .flex()
                        .flex_col()
                        .flex_1()
                        .min_w_0()
                        .h(px(96.))
                        .p_1()
                        .gap_1()
                        .border_1()
                        .border_color(theme.border)
                        .when(!in_month, |s| s.bg(with_alpha(theme.muted, 0.35)))
                        .cursor_pointer()
                        .on_click(cx.listener(move |this, _, window, cx| {
                            this.open_create_on(day, window, cx);
                        }))
                        .child(
                            div()
                                .flex()
                                .flex_row()
                                .items_center()
                                .justify_between()
                                .child(
                                    div()
                                        .size(px(20.))
                                        .flex()
                                        .items_center()
                                        .justify_center()
                                        .rounded_full()
                                        .text_size(gpui_kit::rems(0.75))
                                        .when(is_today, |s| {
                                            s.bg(theme.primary)
                                                .text_color(theme.primary_foreground)
                                        })
                                        .when(!is_today && !in_month, |s| {
                                            s.text_color(theme.muted_foreground)
                                        })
                                        .child(date.day().to_string()),
                                )
                                .when(!tasks.is_empty(), |s| {
                                    s.child(
                                        div()
                                            .text_size(gpui_kit::rems(0.625))
                                            .text_color(theme.muted_foreground)
                                            .child(format!("{}", tasks.len())),
                                    )
                                }),
                        )
                        .children(visible.map(|t| self.task_pill(t, cx)))
                        .when(more > 0, |s| {
                            s.child(
                                div()
                                    .text_size(gpui_kit::rems(0.625))
                                    .text_color(theme.muted_foreground)
                                    .child(format!("+{more}")),
                            )
                        })
                }))
        });
        card()
            .flex_1()
            .gap_0()
            .child(header)
            .children(rows)
            .into_any_element()
    }

    /// 周视图
    fn week_view(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let start = start_of_week(self.cursor);
        let days: Vec<NaiveDate> = (0..7).map(|i| start + Duration::days(i)).collect();
        let columns = days.iter().map(|date| {
            let date = *date;
            let tasks = self.tasks_on(date);
            let is_today = date == today();
            div()
                .flex()
                .flex_col()
                .flex_1()
                .min_w_0()
                .gap_1()
                .p_1()
                .border_1()
                .border_color(theme.border)
                .child(
                    div()
                        .id(format!("cal-week-head-{}", date.format("%Y-%m-%d")))
                        .flex()
                        .flex_col()
                        .items_center()
                        .py_1()
                        .rounded_md()
                        .cursor_pointer()
                        .when(is_today, |s| {
                            s.bg(theme.primary).text_color(theme.primary_foreground)
                        })
                        .when(!is_today, |s| s.hover(|s| s.bg(theme.muted)))
                        .on_click(cx.listener(move |this, _, window, cx| {
                            this.open_create_on(date, window, cx);
                        }))
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.6875))
                                .child(format!("{}月{}日", date.month(), date.day())),
                        )
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.75))
                                .font_weight(FontWeight::SEMIBOLD)
                                .child(WEEKDAYS[date.weekday().num_days_from_monday() as usize]),
                        ),
                )
                .children(tasks.iter().map(|t| self.task_pill(t, cx)))
                .when(tasks.is_empty(), |s| {
                    s.child(
                        div()
                            .flex_1()
                            .flex()
                            .items_center()
                            .justify_center()
                            .text_size(gpui_kit::rems(0.6875))
                            .text_color(theme.muted_foreground)
                            .child("—"),
                    )
                })
        });
        card()
            .flex_1()
            .gap_1()
            .child(div().flex().flex_row().gap_1().children(columns))
            .into_any_element()
    }

    /// 日程视图（按日期倒序分组）
    fn agenda_view(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let mut groups: std::collections::BTreeMap<NaiveDate, Vec<&Task>> =
            std::collections::BTreeMap::new();
        for task in &self.tasks {
            if let Some(day) = task_anchor_day(task.due_date.as_deref(), &task.created_at) {
                groups.entry(day).or_default().push(task);
            }
        }
        let rows = groups.into_iter().rev().map(|(date, tasks)| {
            let relative = if date == today() {
                "今天"
            } else if date == today() + Duration::days(1) {
                "明天"
            } else if date == today() - Duration::days(1) {
                "昨天"
            } else {
                ""
            };
            div()
                .id(format!("cal-agenda-{}", date.format("%Y-%m-%d")))
                .flex()
                .flex_row()
                .gap_4()
                .py_2()
                .child(
                    div()
                        .flex()
                        .flex_col()
                        .w(px(72.))
                        .flex_none()
                        .child(
                            div()
                                .text_size(gpui_kit::rems(1.25))
                                .font_weight(FontWeight::BOLD)
                                .child(date.day().to_string()),
                        )
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.6875))
                                .text_color(theme.muted_foreground)
                                .child(format!(
                                    "{} · {}",
                                    WEEKDAYS[date.weekday().num_days_from_monday() as usize],
                                    relative
                                )),
                        ),
                )
                .child(
                    div()
                        .flex()
                        .flex_col()
                        .flex_1()
                        .gap_1()
                        .children(tasks.iter().map(|t| {
                            let task = (*t).clone();
                            let color = self.project_color(task.project_id.as_deref(), cx);
                            div()
                                .id(format!("cal-agenda-task-{}", task.id))
                                .flex()
                                .flex_row()
                                .items_center()
                                .gap_2()
                                .px_3()
                                .py_2()
                                .rounded_md()
                                .cursor_pointer()
                                .bg(with_alpha(color, 0.12))
                                .border_l(px(3.))
                                .border_color(color)
                                .text_size(gpui_kit::rems(0.875))
                                .child(task.title.clone())
                                .on_click(cx.listener(move |this, _, window, cx| {
                                    this.edit_task(&task, window, cx);
                                }))
                        })),
                )
        });
        card()
            .flex_1()
            .children(rows)
            .when(self.tasks.is_empty(), |s| {
                s.child(empty_hint("暂无任务 · 点击「新建任务」开始"))
            })
            .into_any_element()
    }

    /// 年视图（12 个迷你月）
    fn year_view(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let year = self.cursor.year();
        let months = (1..=12u32).map(|month| {
            let grid = month_grid(year, month);
            let weeks = grid.into_iter().map(|week| {
                div()
                    .flex()
                    .flex_row()
                    .children(week.into_iter().map(|date| {
                        let in_month = date.month() == month;
                        let count = self.tasks_on(date).len();
                        let day = date;
                        div()
                            .id(format!("cal-yday-{}", date.format("%Y-%m-%d")))
                            .flex_1()
                            .flex()
                            .items_center()
                            .justify_center()
                            .h(px(16.))
                            .text_size(gpui_kit::rems(0.5625))
                            .when(!in_month, |s| s.text_color(with_alpha(theme.muted_foreground, 0.4)))
                            .when(count >= 3, |s| {
                                s.bg(with_alpha(theme.danger, 0.55))
                                    .text_color(theme.background)
                            })
                            .when(count == 1 || count == 2, |s| {
                                s.bg(with_alpha(theme.primary, 0.45))
                                    .text_color(theme.foreground)
                            })
                            .when(date == today(), |s| s.font_weight(FontWeight::BOLD))
                            .cursor_pointer()
                            .on_click(cx.listener(move |this, _, window, cx| {
                                this.open_create_on(day, window, cx);
                            }))
                            .child(if in_month {
                                date.day().to_string()
                            } else {
                                String::new()
                            })
                    }))
            });
            card()
                .w(gpui_kit::relative(0.24))
                .flex_none()
                .gap_1()
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.75))
                        .font_weight(FontWeight::SEMIBOLD)
                        .child(format!("{month} 月")),
                )
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .children(["一", "二", "三", "四", "五", "六", "日"].map(|d| {
                            div()
                                .flex_1()
                                .text_center()
                                .text_size(gpui_kit::rems(0.5625))
                                .text_color(theme.muted_foreground)
                                .child(d)
                        })),
                )
                .children(weeks)
                .into_any_element()
        });
        div()
            .flex()
            .flex_row()
            .flex_wrap()
            .gap_2()
            .children(months)
            .into_any_element()
    }

    fn cursor_label(&self) -> String {
        match self.view {
            CalView::Year => format!("{} 年", self.cursor.year()),
            CalView::Month => format!("{} 年 {} 月", self.cursor.year(), self.cursor.month()),
            CalView::Week => {
                let start = start_of_week(self.cursor);
                let end = start + Duration::days(6);
                format!(
                    "{}月{}日 - {}月{}日",
                    start.month(),
                    start.day(),
                    end.month(),
                    end.day()
                )
            }
            CalView::Agenda => "日程".to_string(),
        }
    }
}

impl TaskFormHost for CalendarPage {
    fn form_mut(&mut self) -> &mut TaskForm {
        self.form.as_mut().expect("任务表单未初始化")
    }

    fn submit_task_form(&mut self, cx: &mut Context<Self>) {
        self.save_form(cx);
    }
}

impl Render for CalendarPage {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        if !self.loaded {
            self.reload(cx);
        }
        let theme = cx.theme().clone();
        let mut children: Vec<AnyElement> = vec![PageHeader::new("日历")
            .subtitle(self.cursor_label())
            .action(
                Button::new("calendar-new")
                    .primary()
                    .label("新建任务")
                    .on_click(cx.listener(|this, _, window, cx| {
                        this.open_create_on(this.cursor, window, cx)
                    })),
            )
            .into_any_element()];
        children.push(
            div()
                .flex()
                .flex_row()
                .items_center()
                .justify_between()
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .items_center()
                        .gap_2()
                        .child(
                            Button::new("calendar-prev")
                                .secondary()
                                .compact()
                                .label("‹")
                                .on_click(cx.listener(|this, _, _, cx| this.shift(-1, cx))),
                        )
                        .child(
                            Button::new("calendar-today")
                                .secondary()
                                .compact()
                                .label("今天")
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.cursor = today();
                                    cx.notify();
                                })),
                        )
                        .child(
                            Button::new("calendar-next")
                                .secondary()
                                .compact()
                                .label("›")
                                .on_click(cx.listener(|this, _, _, cx| this.shift(1, cx))),
                        )
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.9375))
                                .font_weight(FontWeight::SEMIBOLD)
                                .child(self.cursor_label()),
                        ),
                )
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .gap_2()
                        .children(
                            [CalView::Year, CalView::Month, CalView::Week, CalView::Agenda]
                                .into_iter()
                                .map(|view| {
                                    let selected = self.view == view;
                                    div()
                                        .id(format!("cal-view-{}", view.label()))
                                        .px_3()
                                        .py_1()
                                        .rounded_full()
                                        .cursor_pointer()
                                        .text_size(gpui_kit::rems(0.8125))
                                        .when(selected, |s| {
                                            s.bg(theme.primary)
                                                .text_color(theme.primary_foreground)
                                        })
                                        .when(!selected, |s| {
                                            s.border_1()
                                                .border_color(theme.border)
                                                .hover(|s| s.bg(theme.muted))
                                        })
                                        .on_click(cx.listener(move |this, _, _, cx| {
                                            this.set_view(view, cx)
                                        }))
                                        .child(view.label())
                                }),
                        ),
                )
                .into_any_element(),
        );
        if let Some(error) = &self.error {
            children.push(
                div()
                    .p_2()
                    .rounded_md()
                    .bg(with_alpha(theme.danger, 0.12))
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.danger)
                    .child(error.clone())
                    .into_any_element(),
            );
        }
        if self.loading {
            children.push(loading_hint().into_any_element());
        } else {
            children.push(match self.view {
                CalView::Year => self.year_view(cx),
                CalView::Month => self.month_view(cx),
                CalView::Week => self.week_view(cx),
                CalView::Agenda => self.agenda_view(cx),
            });
        }

        let mut root = div()
            .relative()
            .size_full()
            .child(page("calendar", children));
        if let Some(form) = self.form.as_ref() {
            root = root.child(form.render(cx));
        }
        root
    }
}

/// 月份偏移（保留日，越界时取当月最后一天）
fn add_months(date: NaiveDate, delta: i32) -> NaiveDate {
    let total = date.year() * 12 + date.month() as i32 - 1 + delta;
    let year = total.div_euclid(12);
    let month = total.rem_euclid(12) as u32 + 1;
    NaiveDate::from_ymd_opt(year, month, date.day())
        .or_else(|| NaiveDate::from_ymd_opt(year, month, 1))
        .unwrap_or(date)
}
