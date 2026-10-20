//! 任务台页（GPUI 版 / 2026-10-20，对照 React Tasks.tsx）
//!
//! 视图：全部 / 今天 / 收件箱 / 本周 / 进行中 / 已完成 / 垃圾桶；
//! 快速添加、编辑弹层（TaskForm）、完成 / 置顶 / 删除 / 恢复 / 永久删除。
//! 数据：`TaskService` + `TaskStatusService` + `ProjectService`。

use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::theme::ActiveTheme;
use gpui_kit::prelude::*;
use gpui_kit::{
    div, px, AnyElement, Context, Entity, IntoElement, Render, Styled, Window,
};
use vada_core::db::models::task::{Task, TaskFilter, TaskUpdate, TaskViewCounts};
use vada_core::db::models::task_status::TaskStatus;
use vada_core::services::project_service::ProjectService;
use vada_core::services::task_service::TaskService;
use vada_core::services::task_status_service::TaskStatusService;

use super::common::{
    badge, empty_hint, loading_hint, page, with_alpha, PageHeader,
};
use super::task_form::{TaskForm, TaskFormHost};
use crate::app_state::{spawn_db_result, VadaApp};
use crate::nav::{ActivePage, Nav};
use crate::util::{due_label, is_overdue, task_anchor_day, today};

/// 任务视图（对照 React ?view=）
#[derive(Clone, Copy, PartialEq, Eq)]
enum TaskView {
    All,
    Today,
    Inbox,
    Week,
    Doing,
    Completed,
    Trash,
}

impl TaskView {
    fn label(self) -> &'static str {
        match self {
            TaskView::All => "全部任务",
            TaskView::Today => "今天",
            TaskView::Inbox => "收件箱",
            TaskView::Week => "本周",
            TaskView::Doing => "进行中",
            TaskView::Completed => "已完成",
            TaskView::Trash => "垃圾桶",
        }
    }

    fn filter(self) -> TaskFilter {
        match self {
            TaskView::Inbox => TaskFilter {
                inbox: Some(true),
                ..Default::default()
            },
            TaskView::Doing => TaskFilter {
                status: Some("doing".into()),
                ..Default::default()
            },
            TaskView::Completed => TaskFilter {
                status: Some("done".into()),
                ..Default::default()
            },
            TaskView::Trash => TaskFilter {
                deleted: Some(true),
                ..Default::default()
            },
            _ => TaskFilter::default(),
        }
    }

    fn read_only(self) -> bool {
        matches!(self, TaskView::Completed | TaskView::Trash)
    }
}

/// 任务台页面
pub struct TasksPage {
    view: TaskView,
    tasks: Vec<Task>,
    counts: TaskViewCounts,
    statuses: Vec<TaskStatus>,
    projects: Vec<(String, String)>,
    quick_add: Option<Entity<InputState>>,
    form: Option<TaskForm>,
    loaded: bool,
    loading: bool,
    error: Option<String>,
    pending_delete: Option<String>,
    pending_purge: Option<String>,
    confirm_purge_all: bool,
    clear_quick_add: bool,
}

impl TasksPage {
    /// 构建页面并监听导航
    pub fn new(nav: Nav, cx: &mut Context<Self>) -> Self {
        cx.observe(&nav, |this, nav, cx| {
            if nav.read(cx).active == ActivePage::Tasks {
                this.reload(cx);
            }
        })
        .detach();
        Self {
            view: TaskView::All,
            tasks: Vec::new(),
            counts: TaskViewCounts::default(),
            statuses: Vec::new(),
            projects: Vec::new(),
            quick_add: None,
            form: None,
            loaded: false,
            loading: false,
            error: None,
            pending_delete: None,
            pending_purge: None,
            confirm_purge_all: false,
            clear_quick_add: false,
        }
    }

    /// 拉取任务 / 计数 / 状态字典 / 项目
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        self.loaded = true;
        self.loading = true;
        self.error = None;
        self.pending_delete = None;
        self.pending_purge = None;
        self.confirm_purge_all = false;
        let state = VadaApp::global(cx).state();
        let sea = state.sea.clone();
        let filter = self.view.filter();
        spawn_db_result(
            cx,
            async move {
                let counts = TaskService::new(sea.clone()).count_by_view().await?;
                let statuses = TaskStatusService::new(sea.clone()).list().await?;
                let projects = ProjectService::new(sea.clone()).list(false, None).await?;
                let tasks = TaskService::new(sea).list(filter).await?;
                Ok((counts, statuses, projects, tasks))
            },
            |this, cx, (counts, statuses, projects, tasks)| {
                this.counts = counts;
                this.statuses = statuses;
                this.projects = projects
                    .into_iter()
                    .map(|p| (p.id, p.name))
                    .collect();
                this.tasks = tasks;
                this.loading = false;
                this.apply_client_filter();
                cx.notify();
            },
            |this, cx, err| {
                this.loading = false;
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    /// 今天 / 本周按锚点日期过滤（与 React 一致：锚点 = 截止 ?? 创建）
    fn apply_client_filter(&mut self) {
        let terminal: Vec<String> = self
            .statuses
            .iter()
            .filter(|s| s.kind != "active")
            .map(|s| s.value.clone())
            .collect();
        let is_terminal = |status: &str| terminal.iter().any(|v| v == status);
        match self.view {
            TaskView::Today => {
                let day = today();
                self.tasks.retain(|t| {
                    let open = !is_terminal(&t.status);
                    task_anchor_day(t.due_date.as_deref(), &t.created_at) == Some(day)
                        || (open && is_overdue(t.due_date.as_deref(), &t.status))
                });
            }
            TaskView::Week => {
                let start = crate::util::start_of_week(today());
                let end = start + chrono::Duration::days(6);
                self.tasks.retain(|t| {
                    let open = !is_terminal(&t.status);
                    task_anchor_day(t.due_date.as_deref(), &t.created_at)
                        .map(|d| d >= start && d <= end)
                        .unwrap_or(false)
                        || (open && is_overdue(t.due_date.as_deref(), &t.status))
                });
            }
            TaskView::Inbox => {
                self.tasks.retain(|t| !is_terminal(&t.status));
            }
            _ => {}
        }
        // 置顶优先；未完成在前；到期日近的在前
        self.tasks.sort_by(|a, b| {
            let a_done = terminal.contains(&a.status);
            let b_done = terminal.contains(&b.status);
            a_done
                .cmp(&b_done)
                .then_with(|| b.is_favorite.cmp(&a.is_favorite))
                .then_with(|| due_sort_key(a).cmp(&due_sort_key(b)))
                .then_with(|| b.created_at.cmp(&a.created_at))
        });
    }

    fn is_terminal(&self, status: &str) -> bool {
        self.statuses
            .iter()
            .find(|s| s.value == status)
            .map(|s| s.kind != "active")
            .unwrap_or(false)
    }

    fn set_view(&mut self, view: TaskView, cx: &mut Context<Self>) {
        self.view = view;
        self.reload(cx);
    }

    fn ensure_quick_add(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.quick_add.is_none() {
            self.quick_add = Some(cx.new(|cx| {
                InputState::new(window, cx).placeholder("准备做什么？回车或点击添加")
            }));
        }
    }

    fn ensure_form(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.form.is_none() {
            self.form = Some(TaskForm::new(window, cx));
        }
        if let Some(form) = self.form.as_mut() {
            form.set_options(self.projects.clone(), self.statuses.clone());
        }
    }

    fn open_create(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.ensure_form(window, cx);
        if let Some(form) = self.form.as_mut() {
            form.open_create(window, cx, None, None);
        }
        cx.notify();
    }

    fn open_edit(&mut self, task: &Task, window: &mut Window, cx: &mut Context<Self>) {
        self.ensure_form(window, cx);
        if let Some(form) = self.form.as_mut() {
            form.open_edit(window, cx, task);
        }
        cx.notify();
    }

    /// 保存表单（新建 / 更新；项目变更走 move_to_project）
    fn save_form(&mut self, cx: &mut Context<Self>) {
        let Some(form) = self.form.as_ref() else {
            return;
        };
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
            let project_id = data.project_id.clone();
            spawn_db_result(
                cx,
                async move {
                    TaskService::new(sea.clone()).update(&id, update).await?;
                    TaskService::new(sea)
                        .move_to_project(&id, project_id)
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

    /// 快速添加（默认收件箱）
    fn quick_add(&mut self, cx: &mut Context<Self>) {
        let Some(input) = self.quick_add.as_ref() else {
            return;
        };
        let title = input.read(cx).value().trim().to_string();
        if title.is_empty() {
            return;
        }
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                TaskService::new(sea)
                    .create(vada_core::db::models::task::TaskInput {
                        title,
                        project_id: None,
                        description: None,
                        priority: 2,
                        due_date: None,
                        started_at: None,
                        estimated_minutes: None,
                        is_favorite: false,
                        inbox: true,
                        tag_ids: Vec::new(),
                    })
                    .await?;
                Ok(())
            },
            |this, cx, _| {
                this.clear_quick_add = true;
                this.reload(cx);
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn toggle_complete(&mut self, id: String, completed: bool, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                TaskService::new(sea).complete(&id, completed).await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn toggle_pin(&mut self, task: &Task, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        let id = task.id.clone();
        let favorite = !task.is_favorite;
        spawn_db_result(
            cx,
            async move {
                TaskService::new(sea)
                    .update(
                        &id,
                        TaskUpdate {
                            is_favorite: Some(favorite),
                            ..Default::default()
                        },
                    )
                    .await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn soft_delete(&mut self, id: String, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                TaskService::new(sea).delete(&id).await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn restore(&mut self, id: String, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                TaskService::new(sea).restore(&id).await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn purge(&mut self, id: String, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                TaskService::new(sea).purge(&id).await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn purge_all(&mut self, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                TaskService::new(sea).purge_all().await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn status_of(&self, value: &str) -> Option<&TaskStatus> {
        self.statuses.iter().find(|s| s.value == value)
    }

    fn project_name(&self, id: Option<&str>) -> Option<&str> {
        id.and_then(|id| {
            self.projects
                .iter()
                .find(|(pid, _)| pid == id)
                .map(|(_, name)| name.as_str())
        })
    }

    /// 视图标签条
    fn view_tabs(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let tabs = [
            (TaskView::All, Some(self.counts.all)),
            (TaskView::Today, Some(self.counts.today)),
            (TaskView::Inbox, Some(self.counts.inbox)),
            (TaskView::Week, Some(self.counts.week)),
            (TaskView::Doing, Some(self.counts.doing)),
            (TaskView::Completed, None),
            (TaskView::Trash, None),
        ];
        div()
            .flex()
            .flex_row()
            .flex_wrap()
            .gap_2()
            .children(tabs.into_iter().map(|(view, count)| {
                let selected = self.view == view;
                let label = match count {
                    Some(n) if n > 0 => format!("{} {n}", view.label()),
                    _ => view.label().to_string(),
                };
                div()
                    .id(format!("task-view-{}", view.label()))
                    .px_3()
                    .py_1()
                    .rounded_full()
                    .cursor_pointer()
                    .text_size(gpui_kit::rems(0.8125))
                    .when(selected, |s| {
                        s.bg(theme.primary).text_color(theme.primary_foreground)
                    })
                    .when(!selected, |s| {
                        s.border_1()
                            .border_color(theme.border)
                            .hover(|s| s.bg(theme.muted))
                    })
                    .on_click(cx.listener(move |this, _, _, cx| this.set_view(view, cx)))
                    .child(label)
            }))
            .into_any_element()
    }

    /// 快捷添加行
    fn quick_add_row(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let input = self.quick_add.as_ref().unwrap();
        div()
            .flex()
            .flex_row()
            .items_center()
            .gap_2()
            .p_2()
            .rounded_lg()
            .border_1()
            .border_color(theme.border)
            .bg(theme.background)
            .child(div().flex_1().child(Input::new(input)))
            .child(
                Button::new("tasks-quick-add")
                    .primary()
                    .compact()
                    .label("添加")
                    .on_click(cx.listener(|this, _, _, cx| this.quick_add(cx))),
            )
            .into_any_element()
    }

    /// 单任务行
    fn task_row(&self, t: &Task, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let muted = theme.muted_foreground;
        let terminal = self.is_terminal(&t.status);
        let status = self.status_of(&t.status).cloned();
        let status_color = status
            .as_ref()
            .and_then(|s| super::common::parse_hex_color(&s.color))
            .map(|v| gpui_kit::rgb(v).into())
            .unwrap_or(muted);
        let status_label = status
            .as_ref()
            .map(|s| s.label.clone())
            .unwrap_or_else(|| t.status.clone());
        let overdue = is_overdue(t.due_date.as_deref(), &t.status);
        let project = self.project_name(t.project_id.as_deref());
        let id_complete = t.id.clone();
        let id_delete = t.id.clone();
        let id_restore = t.id.clone();
        let id_purge = t.id.clone();
        let task_for_edit = t.clone();
        let task_for_pin = t.clone();
        let confirming = self.pending_delete.as_deref() == Some(t.id.as_str());
        let confirming_purge = self.pending_purge.as_deref() == Some(t.id.as_str());
        let is_trash = self.view == TaskView::Trash;

        let check = div()
            .id(format!("task-check-{}", t.id))
            .flex_none()
            .size(px(18.))
            .rounded_full()
            .border_1()
            .border_color(if terminal { status_color } else { theme.border })
            .when(terminal, |s| s.bg(status_color))
            .cursor_pointer()
            .flex()
            .items_center()
            .justify_center()
            .text_size(gpui_kit::rems(0.625))
            .text_color(theme.background)
            .on_click(cx.listener(move |this, _, _, cx| {
                this.toggle_complete(id_complete.clone(), !terminal, cx);
            }))
            .when(terminal, |s| s.child("✓"));

        let title = div()
            .flex()
            .flex_col()
            .flex_1()
            .min_w_0()
            .gap_0p5()
            .child(
                div()
                    .text_size(gpui_kit::rems(0.875))
                    .when(terminal, |s| s.text_color(muted))
                    .child(t.title.clone()),
            )
            .child(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_2()
                    .text_size(gpui_kit::rems(0.6875))
                    .text_color(muted)
                    .child(status_label)
                    .when_some(project, |s, project| s.child(format!("· {project}")))
                    .child(format!("· {}", due_label(&t.due_date))),
            );

        let priority_badge = (t.priority <= 1).then(|| {
            let color = if t.priority == 0 {
                theme.danger
            } else {
                theme.warning
            };
            badge(
                if t.priority == 0 { "P0" } else { "P1" },
                color,
                with_alpha(color, 0.14),
            )
            .into_any_element()
        });

        let actions = if is_trash {
            if confirming_purge {
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_2()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.6875))
                            .text_color(theme.danger)
                            .child("永久删除？"),
                    )
                    .child(
                        Button::new(format!("task-purge-{id_purge}"))
                            .danger()
                            .compact()
                            .label("删除")
                            .on_click(cx.listener(move |this, _, _, cx| {
                                this.purge(id_purge.clone(), cx);
                            })),
                    )
                    .into_any_element()
            } else {
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_1()
                    .child(
                        Button::new(format!("task-restore-{}", t.id))
                            .secondary()
                            .compact()
                            .label("恢复")
                            .on_click(cx.listener(move |this, _, _, cx| {
                                this.restore(id_restore.clone(), cx);
                            })),
                    )
                    .child(
                        Button::new(format!("task-purge-ask-{}", t.id))
                            .ghost()
                            .compact()
                            .label("永久删除")
                            .on_click(cx.listener(move |this, _, _, cx| {
                                this.pending_purge = Some(id_purge.clone());
                                cx.notify();
                            })),
                    )
                    .into_any_element()
            }
        } else if confirming {
            div()
                .flex()
                .flex_row()
                .items_center()
                .gap_2()
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.6875))
                        .text_color(theme.danger)
                        .child("确认删除？"),
                )
                .child(
                    Button::new(format!("task-delete-confirm-{}", t.id))
                        .danger()
                        .compact()
                        .label("删除")
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.soft_delete(id_delete.clone(), cx);
                        })),
                )
                .child(
                    Button::new(format!("task-delete-cancel-{}", t.id))
                        .secondary()
                        .compact()
                        .label("取消")
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.pending_delete = None;
                            cx.notify();
                        })),
                )
                .into_any_element()
        } else {
            div()
                .flex()
                .flex_row()
                .items_center()
                .gap_1()
                .child(
                    Button::new(format!("task-pin-{}", t.id))
                        .ghost()
                        .compact()
                        .label(if t.is_favorite { "★" } else { "☆" })
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.toggle_pin(&task_for_pin, cx);
                        })),
                )
                .child(
                    Button::new(format!("task-edit-{}", t.id))
                        .ghost()
                        .compact()
                        .label("编辑")
                        .on_click(cx.listener(move |this, _, window, cx| {
                            this.open_edit(&task_for_edit, window, cx);
                        })),
                )
                .child(
                    Button::new(format!("task-delete-{}", t.id))
                        .ghost()
                        .compact()
                        .label("删除")
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.pending_delete = Some(id_delete.clone());
                            cx.notify();
                        })),
                )
                .into_any_element()
        };

        div()
            .id(format!("task-row-{}", t.id))
            .flex()
            .flex_row()
            .items_center()
            .gap_3()
            .px_3()
            .py_2()
            .rounded_lg()
            .border_1()
            .border_color(theme.border)
            .bg(theme.background)
            .when(overdue, |s| s.border_color(with_alpha(theme.danger, 0.45)))
            .child(check)
            .child(title)
            .children(priority_badge)
            .child(
                div()
                    .flex_none()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(if overdue { theme.danger } else { muted })
                    .when(t.is_favorite, |s| s.text_color(theme.warning))
                    .child(if t.is_favorite { "★" } else { "" }),
            )
            .child(actions)
            .into_any_element()
    }
}

impl TaskFormHost for TasksPage {
    fn form_mut(&mut self) -> &mut TaskForm {
        self.form.as_mut().expect("任务表单未初始化")
    }

    fn submit_task_form(&mut self, cx: &mut Context<Self>) {
        self.save_form(cx);
    }
}

impl Render for TasksPage {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        if !self.loaded {
            self.reload(cx);
        }
        self.ensure_quick_add(window, cx);
        if self.clear_quick_add {
            if let Some(input) = self.quick_add.as_ref() {
                input.update(cx, |state, cx| state.set_value("", window, cx));
            }
            self.clear_quick_add = false;
        }
        let theme = cx.theme().clone();
        let mut children: Vec<AnyElement> = vec![PageHeader::new("任务台")
            .subtitle(self.view.label())
            .action(
                Button::new("tasks-refresh")
                    .secondary()
                    .label("刷新")
                    .on_click(cx.listener(|this, _, _, cx| this.reload(cx))),
            )
            .action(
                Button::new("tasks-new")
                    .primary()
                    .label("新建任务")
                    .on_click(cx.listener(|this, _, window, cx| this.open_create(window, cx))),
            )
            .into_any_element()];
        children.push(self.view_tabs(cx));
        if self.view == TaskView::Trash && !self.tasks.is_empty() {
            children.push(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(theme.muted_foreground)
                            .child("回收站保留 30 天；永久删除后不可恢复"),
                    )
                    .child(if self.confirm_purge_all {
                        div()
                            .flex()
                            .flex_row()
                            .gap_2()
                            .child(
                                Button::new("tasks-purge-all")
                                    .danger()
                                    .compact()
                                    .label("确认清空")
                                    .on_click(cx.listener(|this, _, _, cx| this.purge_all(cx))),
                            )
                            .child(
                                Button::new("tasks-purge-cancel")
                                    .secondary()
                                    .compact()
                                    .label("取消")
                                    .on_click(cx.listener(|this, _, _, cx| {
                                        this.confirm_purge_all = false;
                                        cx.notify();
                                    })),
                            )
                            .into_any_element()
                    } else {
                        Button::new("tasks-purge-ask")
                            .danger()
                            .compact()
                            .label("清空垃圾桶")
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.confirm_purge_all = true;
                                cx.notify();
                            }))
                            .into_any_element()
                    })
                    .into_any_element(),
            );
        }
        if !self.view.read_only() {
            children.push(self.quick_add_row(cx));
        }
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
        } else if self.tasks.is_empty() {
            let hint = if self.view == TaskView::Trash {
                "垃圾桶是空的"
            } else if self.view == TaskView::Completed {
                "还没有已完成的任务"
            } else {
                "没有任务 · 在上方输入框添加，或切换视图"
            };
            children.push(empty_hint(hint).into_any_element());
        } else {
            children.push(
                div()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .children(self.tasks.iter().map(|t| self.task_row(t, cx)))
                    .into_any_element(),
            );
        }

        let mut root = div()
            .relative()
            .size_full()
            .child(page("tasks", children));
        if let Some(form) = self.form.as_ref() {
            root = root.child(form.render(cx));
        }
        root
    }
}

/// 到期日排序键（无截止时间排最后）
fn due_sort_key(t: &Task) -> String {
    t.due_date
        .clone()
        .unwrap_or_else(|| "9999-12-31".to_string())
}
