//! 项目详情页（GPUI 版 / 2026-10-20，对照 React ProjectDetail.tsx）
//!
//! 标签：概览 / 任务 / 合同与收款 / 复盘 / 备忘录。
//! 数据：ProjectService / TaskService / ProjectNoteService / ProjectReviewService /
//! PaymentService / AttachmentService / TaskStatusService。

use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::input::{Input, InputState, Textarea, TextareaState};
use gpui_kit::component::theme::ActiveTheme;
use gpui_kit::prelude::*;
use gpui_kit::{
    div, px, AnyElement, Context, Entity, FontWeight, IntoElement, Render, Styled, Window,
};
use vada_core::db::models::attachment::{Attachment, AttachmentFilter};
use vada_core::db::models::payment_node::{
    PaymentFilter, PaymentNode, PaymentReceiveInput, PaymentSummary,
};
use vada_core::db::models::project::{Project, ProjectProgress};
use vada_core::db::models::project_note::{ProjectNote, ProjectNoteFilter, ProjectNoteInput};
use vada_core::db::models::project_review::{
    ProjectReview, ProjectReviewFilter, ProjectReviewInput,
};
use vada_core::db::models::task::Task;
use vada_core::db::models::task_status::TaskStatus;
use vada_core::services::attachment_service::AttachmentService;
use vada_core::services::payment_service::PaymentService;
use vada_core::services::project_note_service::ProjectNoteService;
use vada_core::services::project_review_service::ProjectReviewService;
use vada_core::services::project_service::ProjectService;
use vada_core::services::task_service::TaskService;
use vada_core::services::task_status_service::TaskStatusService;

use super::common::{
    badge, card, empty_hint, loading_hint, page, progress_bar, with_alpha, PageHeader,
};
use super::task_form::{TaskForm, TaskFormHost};
use crate::app_state::{spawn_db_result, VadaApp};
use crate::nav::{ActivePage, Nav};
use crate::util::{currency, due_label, short_date, today, Taxonomy};

/// 详情标签
#[derive(Clone, Copy, PartialEq, Eq)]
enum DetailTab {
    Overview,
    Tasks,
    Payments,
    Reviews,
    Notes,
}

impl DetailTab {
    fn label(self) -> &'static str {
        match self {
            DetailTab::Overview => "概览",
            DetailTab::Tasks => "任务",
            DetailTab::Payments => "合同与收款",
            DetailTab::Reviews => "复盘",
            DetailTab::Notes => "备忘录",
        }
    }
}

/// 心情选项（复盘）
const MOODS: &[&str] = &["极佳", "良好", "平稳", "疲惫", "低迷"];

/// 项目详情页
pub struct ProjectDetailPage {
    nav: Nav,
    project: Option<Project>,
    progress: Option<ProjectProgress>,
    tasks: Vec<Task>,
    notes: Vec<ProjectNote>,
    reviews: Vec<ProjectReview>,
    payments: Vec<PaymentNode>,
    summary: Option<PaymentSummary>,
    attachments: Vec<Attachment>,
    statuses: Vec<TaskStatus>,
    taxonomy: Taxonomy,
    tab: DetailTab,
    loaded_id: Option<String>,
    loading: bool,
    error: Option<String>,
    note_input: Option<Entity<TextareaState>>,
    review_title: Option<Entity<InputState>>,
    review_content: Option<Entity<TextareaState>>,
    review_mood: Option<String>,
    form: Option<TaskForm>,
    pending_note: Option<String>,
    pending_review: Option<String>,
    confirm_delete: bool,
    clear_note: bool,
}

impl ProjectDetailPage {
    /// 构建页面并监听导航（进入详情 / 切换项目时刷新）
    pub fn new(nav: Nav, cx: &mut Context<Self>) -> Self {
        cx.observe(&nav, |this, nav, cx| {
            let state = nav.read(cx);
            if state.active == ActivePage::ProjectDetail {
                let id = state.detail_id.clone();
                if id != this.loaded_id {
                    this.reload(cx);
                }
            }
        })
        .detach();
        let taxonomy = Taxonomy::load(&VadaApp::global(cx).state().data_dir);
        Self {
            nav,
            project: None,
            progress: None,
            tasks: Vec::new(),
            notes: Vec::new(),
            reviews: Vec::new(),
            payments: Vec::new(),
            summary: None,
            attachments: Vec::new(),
            statuses: Vec::new(),
            taxonomy,
            tab: DetailTab::Tasks,
            loaded_id: None,
            loading: false,
            error: None,
            note_input: None,
            review_title: None,
            review_content: None,
            review_mood: None,
            form: None,
            pending_note: None,
            pending_review: None,
            confirm_delete: false,
            clear_note: false,
        }
    }

    /// 重新拉取当前项目的全部数据
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        let Some(project_id) = self.nav.read(cx).detail_id.clone() else {
            self.project = None;
            self.loaded_id = None;
            cx.notify();
            return;
        };
        self.loaded_id = Some(project_id.clone());
        self.loading = true;
        self.error = None;
        self.pending_note = None;
        self.pending_review = None;
        self.confirm_delete = false;
        let state = VadaApp::global(cx).state();
        let sea = state.sea.clone();
        let data_dir = state.data_dir.clone();
        spawn_db_result(
            cx,
            async move {
                let project = ProjectService::new(sea.clone()).get(&project_id).await?;
                let progress = ProjectService::new(sea.clone())
                    .progress(&project_id)
                    .await?;
                let tasks = TaskService::new(sea.clone())
                    .list(vada_core::db::models::task::TaskFilter {
                        project_id: Some(project_id.clone()),
                        ..Default::default()
                    })
                    .await?;
                let notes = ProjectNoteService::new(sea.clone())
                    .list(ProjectNoteFilter {
                        project_id: Some(project_id.clone()),
                    })
                    .await?;
                let reviews = ProjectReviewService::new(sea.clone())
                    .list(ProjectReviewFilter {
                        project_id: Some(project_id.clone()),
                    })
                    .await?;
                let payments = PaymentService::new(sea.clone())
                    .list(PaymentFilter {
                        project_id: Some(project_id.clone()),
                        status: None,
                    })
                    .await?;
                let summary = PaymentService::new(sea.clone())
                    .summary(&project_id)
                    .await
                    .unwrap_or_default();
                let attachments = AttachmentService::new(sea.clone(), data_dir)
                    .list(AttachmentFilter {
                        project_id: Some(project_id.clone()),
                        ..Default::default()
                    })
                    .await
                    .unwrap_or_default();
                let statuses = TaskStatusService::new(sea).list().await?;
                Ok((
                    project,
                    progress,
                    tasks,
                    notes,
                    reviews,
                    payments,
                    summary,
                    attachments,
                    statuses,
                ))
            },
            |this, cx, data| {
                let (project, progress, tasks, notes, reviews, payments, summary, attachments, statuses) = data;
                this.project = Some(project);
                this.progress = Some(progress);
                this.tasks = tasks;
                this.notes = notes;
                this.reviews = reviews;
                this.payments = payments;
                this.summary = Some(summary);
                this.attachments = attachments;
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

    fn back(&mut self, cx: &mut Context<Self>) {
        self.nav.update(cx, |nav, cx| {
            nav.goto(ActivePage::Projects);
            cx.notify();
        });
    }

    fn toggle_archive(&mut self, archived: bool, cx: &mut Context<Self>) {
        let Some(project) = &self.project else { return };
        let id = project.id.clone();
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                ProjectService::new(sea).archive(&id, archived).await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn delete_project(&mut self, cx: &mut Context<Self>) {
        let Some(project) = &self.project else { return };
        let id = project.id.clone();
        let sea = VadaApp::global(cx).state().sea.clone();
        let nav = self.nav.clone();
        spawn_db_result(
            cx,
            async move {
                ProjectService::new(sea).delete(&id, false).await?;
                Ok(())
            },
            move |_this, cx, _| {
                nav.update(cx, |nav, cx| {
                    nav.goto(ActivePage::Projects);
                    cx.notify();
                });
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn ensure_composers(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.note_input.is_none() {
            self.note_input = Some(cx.new(|cx| {
                TextareaState::new(window, cx).placeholder("记录项目重要事件、会议决策、甲方决策等…")
            }));
        }
        if self.review_title.is_none() {
            self.review_title = Some(cx.new(|cx| {
                InputState::new(window, cx).placeholder("复盘标题…")
            }));
        }
        if self.review_content.is_none() {
            self.review_content = Some(cx.new(|cx| {
                TextareaState::new(window, cx).placeholder("复盘内容…")
            }));
        }
        if self.form.is_none() {
            self.form = Some(TaskForm::new(window, cx));
        }
        let projects = self
            .project
            .as_ref()
            .map(|p| vec![(p.id.clone(), p.name.clone())])
            .unwrap_or_default();
        if let Some(form) = self.form.as_mut() {
            form.set_options(projects, self.statuses.clone());
        }
    }

    fn open_task_form(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.ensure_composers(window, cx);
        let project_id = self.project.as_ref().map(|p| p.id.clone());
        if let Some(form) = self.form.as_mut() {
            form.open_create(window, cx, None, project_id);
        }
        cx.notify();
    }

    fn edit_task(&mut self, task: &Task, window: &mut Window, cx: &mut Context<Self>) {
        self.ensure_composers(window, cx);
        if let Some(form) = self.form.as_mut() {
            form.open_edit(window, cx, task);
        }
        cx.notify();
    }

    fn save_task_form(&mut self, cx: &mut Context<Self>) {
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
        let project_id = self.project.as_ref().map(|p| p.id.clone());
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
            let mut input = TaskForm::to_input(data);
            input.project_id = project_id;
            input.inbox = input.project_id.is_none();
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

    fn toggle_complete(&mut self, id: String, done: bool, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                TaskService::new(sea).complete(&id, done).await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn add_note(&mut self, cx: &mut Context<Self>) {
        let (Some(project), Some(input)) = (&self.project, &self.note_input) else {
            return;
        };
        let content = input.read(cx).value().trim().to_string();
        if content.is_empty() {
            return;
        }
        let project_id = project.id.clone();
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                ProjectNoteService::new(sea)
                    .create(ProjectNoteInput {
                        project_id,
                        content,
                    })
                    .await?;
                Ok(())
            },
            |this, cx, _| {
                this.clear_note = true;
                this.reload(cx);
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn delete_note(&mut self, id: String, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                ProjectNoteService::new(sea).delete(&id).await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn add_review(&mut self, cx: &mut Context<Self>) {
        let (Some(project), Some(title), Some(content)) =
            (&self.project, &self.review_title, &self.review_content)
        else {
            return;
        };
        let title = title.read(cx).value().trim().to_string();
        let content = content.read(cx).value().trim().to_string();
        if title.is_empty() {
            return;
        }
        let project_id = project.id.clone();
        let mood = self.review_mood.clone();
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                ProjectReviewService::new(sea)
                    .create(ProjectReviewInput {
                        project_id,
                        title,
                        content,
                        mood,
                    })
                    .await?;
                Ok(())
            },
            |this, cx, _| {
                this.review_mood = None;
                this.reload(cx);
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn delete_review(&mut self, id: String, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                ProjectReviewService::new(sea).delete(&id).await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn mark_received(&mut self, node: &PaymentNode, cx: &mut Context<Self>) {
        let input = PaymentReceiveInput {
            id: node.id.clone(),
            actual_amount: node.amount,
            actual_date: today().format("%Y-%m-%d").to_string(),
        };
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                PaymentService::new(sea).mark_received(input).await?;
                Ok(())
            },
            |this, cx, _| this.reload(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn status_label(&self, value: &str) -> String {
        self.statuses
            .iter()
            .find(|s| s.value == value)
            .map(|s| s.label.clone())
            .unwrap_or_else(|| value.to_string())
    }

    fn is_terminal(&self, status: &str) -> bool {
        self.statuses
            .iter()
            .find(|s| s.value == status)
            .map(|s| s.kind != "active")
            .unwrap_or(false)
    }

    /// 概览卡片
    fn overview_tab(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let Some(project) = &self.project else {
            return div().into_any_element();
        };
        let rows = [
            ("项目编号", project.code.clone().unwrap_or_else(|| "—".into())),
            (
                "项目类型",
                self.taxonomy.type_label(&project.project_type),
            ),
            (
                "项目阶段",
                self.taxonomy.phase_label(&project.phase),
            ),
            ("客户", project.client.clone().unwrap_or_else(|| "—".into())),
            (
                "起止日期",
                format!(
                    "{} ~ {}",
                    short_date(&project.start_date),
                    short_date(&project.end_date)
                ),
            ),
            ("物理路径", project.folder_path.clone()),
            (
                "备注",
                project.notes.clone().unwrap_or_else(|| "暂无备注".into()),
            ),
        ];
        card().child(
            div()
                .flex()
                .flex_col()
                .gap_2()
                .children(rows.into_iter().map(|(label, value)| {
                    div()
                        .flex()
                        .flex_row()
                        .gap_3()
                        .py_1()
                        .child(
                            div()
                                .w(px(96.))
                                .flex_none()
                                .text_size(gpui_kit::rems(0.8125))
                                .text_color(theme.muted_foreground)
                                .child(label),
                        )
                        .child(
                            div()
                                .flex_1()
                                .text_size(gpui_kit::rems(0.8125))
                                .child(value),
                        )
                })),
        )
        .into_any_element()
    }

    /// 任务标签
    fn tasks_tab(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let rows = self
            .tasks
            .iter()
            .map(|t| {
                let terminal = self.is_terminal(&t.status);
                let status_label = self.status_label(&t.status);
                let id = t.id.clone();
                let task = t.clone();
                div()
                    .id(format!("pd-task-{}", t.id))
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_3()
                    .px_3()
                    .py_2()
                    .rounded_lg()
                    .border_1()
                    .border_color(theme.border)
                    .child(
                        div()
                            .id(format!("pd-check-{}", t.id))
                            .flex_none()
                            .size(px(18.))
                            .rounded_full()
                            .border_1()
                            .border_color(if terminal {
                                theme.success
                            } else {
                                theme.border
                            })
                            .when(terminal, |s| s.bg(theme.success))
                            .cursor_pointer()
                            .flex()
                            .items_center()
                            .justify_center()
                            .text_size(gpui_kit::rems(0.625))
                            .text_color(theme.background)
                            .on_click(cx.listener(move |this, _, _, cx| {
                                this.toggle_complete(id.clone(), !terminal, cx);
                            }))
                            .when(terminal, |s| s.child("✓")),
                    )
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .flex_1()
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.875))
                                    .when(terminal, |s| {
                                        s.text_color(theme.muted_foreground)
                                    })
                                    .child(t.title.clone()),
                            )
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.6875))
                                    .text_color(theme.muted_foreground)
                                    .child(format!(
                                        "{status_label} · {}",
                                        due_label(&t.due_date)
                                    )),
                            ),
                    )
                    .child(
                        Button::new(format!("pd-edit-{}", t.id))
                            .ghost()
                            .compact()
                            .label("编辑")
                            .on_click(cx.listener(move |this, _, window, cx| {
                                this.edit_task(&task, window, cx);
                            })),
                    )
                    .into_any_element()
            })
            .collect::<Vec<_>>();

        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .justify_between()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.875))
                            .font_weight(FontWeight::SEMIBOLD)
                            .child(format!("任务 · {}", self.tasks.len())),
                    )
                    .child(
                        Button::new("pd-new-task")
                            .primary()
                            .compact()
                            .label("新建任务")
                            .on_click(cx.listener(|this, _, window, cx| {
                                this.open_task_form(window, cx)
                            })),
                    ),
            )
            .when(self.tasks.is_empty(), |s| {
                s.child(empty_hint("还没有任务，点击「新建任务」开始"))
            })
            .children(rows)
            .into_any_element()
    }

    /// 收款标签
    fn payments_tab(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let summary = self.summary.clone().unwrap_or_default();
        let nodes = self.payments.iter().map(|node| {
            let received = node.status == "received";
            let id = node.id.clone();
            let node_clone = node.clone();
            div()
                .id(format!("pd-pay-{}", node.id))
                .flex()
                .flex_row()
                .items_center()
                .gap_3()
                .px_3()
                .py_2()
                .rounded_lg()
                .border_1()
                .border_color(theme.border)
                .child(
                    div()
                        .flex_1()
                        .flex()
                        .flex_col()
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.875))
                                .child(node.node_name.clone()),
                        )
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.6875))
                                .text_color(theme.muted_foreground)
                                .child(format!(
                                    "应收 {} · 实收 {} · 预计 {}",
                                    currency(node.amount),
                                    node.actual_amount
                                        .map(currency)
                                        .unwrap_or_else(|| "—".into()),
                                    short_date(&node.expected_date)
                                )),
                        ),
                )
                .child(badge(
                    if received { "已收款" } else { "待收款" },
                    if received {
                        theme.success
                    } else {
                        theme.warning
                    },
                    with_alpha(
                        if received {
                            theme.success
                        } else {
                            theme.warning
                        },
                        0.14,
                    ),
                ))
                .when(!received, |s| {
                    s.child(
                        Button::new(format!("pd-received-{id}"))
                            .secondary()
                            .compact()
                            .label("确认收款")
                            .on_click(cx.listener(move |this, _, _, cx| {
                                this.mark_received(&node_clone, cx);
                            })),
                    )
                })
                .into_any_element()
        })
        .collect::<Vec<_>>();

        let attachments = self.attachments.iter().map(|a| {
            div()
                .id(format!("pd-file-{}", a.id))
                .flex()
                .flex_row()
                .items_center()
                .justify_between()
                .py_1p5()
                .text_size(gpui_kit::rems(0.8125))
                .child(a.file_name.clone())
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.6875))
                        .text_color(theme.muted_foreground)
                        .child(format!("{} KB", a.file_size / 1024)),
                )
        });

        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .flex()
                    .flex_row()
                    .gap_4()
                    .child(stat_box(cx, "合同金额", currency(summary.total_amount)))
                    .child(stat_box(cx, "已收款", currency(summary.received_amount)))
                    .child(stat_box(cx, "待收款", currency(summary.remaining_amount)))
                    .child(stat_box(
                        cx,
                        "收款率",
                        format!("{:.0}%", summary.received_rate),
                    )),
            )
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .children(nodes)
                    .when(self.payments.is_empty(), |s| {
                        s.child(empty_hint("暂无收款节点"))
                    }),
            )
            .child(card().child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.8125))
                            .font_weight(FontWeight::SEMIBOLD)
                            .child("合同附件"),
                    )
                    .children(attachments)
                    .when(self.attachments.is_empty(), |s| {
                        s.child(
                            div()
                                .text_size(gpui_kit::rems(0.75))
                                .text_color(theme.muted_foreground)
                                .child("暂无附件"),
                        )
                    }),
            ))
            .into_any_element()
    }

    /// 复盘标签
    fn reviews_tab(&mut self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let moods = MOODS.iter().map(|mood| {
            let selected = self.review_mood.as_deref() == Some(*mood);
            let value = mood.to_string();
            div()
                .id(format!("pd-mood-{mood}"))
                .px_2p5()
                .py_1()
                .rounded_full()
                .cursor_pointer()
                .text_size(gpui_kit::rems(0.75))
                .when(selected, |s| {
                    s.bg(theme.primary).text_color(theme.primary_foreground)
                })
                .when(!selected, |s| {
                    s.border_1().border_color(theme.border)
                })
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.review_mood = if this.review_mood.as_deref() == Some(value.as_str()) {
                        None
                    } else {
                        Some(value.clone())
                    };
                    cx.notify();
                }))
                .child(*mood)
        });
        let rows = self.reviews.iter().map(|review| {
            let confirming = self.pending_review.as_deref() == Some(review.id.as_str());
            let id = review.id.clone();
            card()
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .items_center()
                        .justify_between()
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.875))
                                .font_weight(FontWeight::SEMIBOLD)
                                .child(review.title.clone()),
                        )
                        .child(
                            div()
                                .flex()
                                .flex_row()
                                .items_center()
                                .gap_2()
                                .when_some(review.mood.clone(), |s, mood| {
                                    s.child(badge(
                                        mood,
                                        theme.info,
                                        with_alpha(theme.info, 0.14),
                                    ))
                                })
                                .child(
                                    div()
                                        .text_size(gpui_kit::rems(0.6875))
                                        .text_color(theme.muted_foreground)
                                        .child(short_date(&Some(review.created_at.clone()))),
                                )
                                .child(if confirming {
                                    Button::new(format!("pd-review-del-{id}"))
                                        .danger()
                                        .compact()
                                        .label("确认删除")
                                        .on_click(cx.listener(move |this, _, _, cx| {
                                            this.delete_review(id.clone(), cx);
                                        }))
                                        .into_any_element()
                                } else {
                                    Button::new(format!("pd-review-ask-{}", review.id))
                                        .ghost()
                                        .compact()
                                        .label("删除")
                                        .on_click(cx.listener(move |this, _, _, cx| {
                                            this.pending_review = Some(id.clone());
                                            cx.notify();
                                        }))
                                        .into_any_element()
                                }),
                        ),
                )
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.8125))
                        .text_color(theme.muted_foreground)
                        .child(review.content.clone()),
                )
                .into_any_element()
        });

        let title = self.review_title.as_ref().unwrap();
        let content = self.review_content.as_ref().unwrap();
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                card()
                    .child(Input::new(title).w_full())
                    .child(Textarea::new(content).h(px(90.)).w_full())
                    .child(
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
                                        div()
                                            .text_size(gpui_kit::rems(0.75))
                                            .text_color(theme.muted_foreground)
                                            .child("心情："),
                                    )
                                    .children(moods),
                            )
                            .child(
                                Button::new("pd-review-add")
                                    .primary()
                                    .compact()
                                    .label("发布")
                                    .on_click(cx.listener(|this, _, _, cx| this.add_review(cx))),
                            ),
                    ),
            )
            .when(self.reviews.is_empty(), |s| {
                s.child(empty_hint("还没有复盘，在上方记录第一条吧"))
            })
            .children(rows)
            .into_any_element()
    }

    /// 备忘录标签
    fn notes_tab(&mut self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let rows = self.notes.iter().map(|note| {
            let confirming = self.pending_note.as_deref() == Some(note.id.as_str());
            let id = note.id.clone();
            card()
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .items_center()
                        .justify_between()
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.6875))
                                .text_color(theme.muted_foreground)
                                .child(short_date(&Some(note.created_at.clone()))),
                        )
                        .child(if confirming {
                            Button::new(format!("pd-note-del-{id}"))
                                .danger()
                                .compact()
                                .label("确认删除")
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.delete_note(id.clone(), cx);
                                }))
                                .into_any_element()
                        } else {
                            Button::new(format!("pd-note-ask-{}", note.id))
                                .ghost()
                                .compact()
                                .label("删除")
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.pending_note = Some(id.clone());
                                    cx.notify();
                                }))
                                .into_any_element()
                        }),
                )
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.8125))
                        .child(note.content.clone()),
                )
                .into_any_element()
        });
        let input = self.note_input.as_ref().unwrap();
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                card()
                    .child(Textarea::new(input).h(px(90.)).w_full())
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .justify_end()
                            .child(
                                Button::new("pd-note-add")
                                    .primary()
                                    .compact()
                                    .label("发布")
                                    .on_click(cx.listener(|this, _, _, cx| this.add_note(cx))),
                            ),
                    ),
            )
            .when(self.notes.is_empty(), |s| {
                s.child(empty_hint("暂无备忘录，在上方记录第一条吧"))
            })
            .children(rows)
            .into_any_element()
    }

    /// 顶部信息 + 进度
    fn summary_cards(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let Some(project) = &self.project else {
            return div().into_any_element();
        };
        let progress = self.progress.clone().unwrap_or(ProjectProgress {
            project_id: project.id.clone(),
            total: 0,
            completed: 0,
            overdue: 0,
            in_progress: 0,
            completion_rate: 0.0,
        });
        div()
            .flex()
            .flex_row()
            .gap_4()
            .child(
                card()
                    .flex_1()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.8125))
                            .text_color(theme.muted_foreground)
                            .child("项目信息"),
                    )
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .flex_wrap()
                            .gap_4()
                            .child(info_cell(cx, "客户", project.client.clone().unwrap_or_else(|| "—".into())))
                            .child(info_cell(cx, "项目编号", project.code.clone().unwrap_or_else(|| "—".into())))
                            .child(info_cell(
                                cx,
                                "起始",
                                short_date(&project.start_date),
                            ))
                            .child(info_cell(
                                cx,
                                "截止",
                                short_date(&project.end_date),
                            )),
                    ),
            )
            .child(
                card()
                    .w(px(300.))
                    .flex_none()
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .items_center()
                            .justify_between()
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.8125))
                                    .text_color(theme.muted_foreground)
                                    .child("任务进度"),
                            )
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.8125))
                                    .font_weight(FontWeight::BOLD)
                                    .child(format!(
                                        "{} / {}",
                                        progress.completed, progress.total
                                    )),
                            ),
                    )
                    .child(progress_bar(
                        progress.completion_rate / 100.0,
                        theme.success,
                        theme.muted,
                    ))
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .gap_3()
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(theme.muted_foreground)
                            .child(format!("进行中 {}", progress.in_progress))
                            .child(format!("待办 {}", progress.total - progress.completed))
                            .child(
                                div()
                                    .text_color(if progress.overdue > 0 {
                                        theme.danger
                                    } else {
                                        theme.muted_foreground
                                    })
                                    .child(format!("逾期 {}", progress.overdue)),
                            ),
                    ),
            )
            .into_any_element()
    }
}

impl TaskFormHost for ProjectDetailPage {
    fn form_mut(&mut self) -> &mut TaskForm {
        self.form.as_mut().expect("任务表单未初始化")
    }

    fn submit_task_form(&mut self, cx: &mut Context<Self>) {
        self.save_task_form(cx);
    }
}

impl Render for ProjectDetailPage {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        if self.project.is_none() && self.loaded_id.is_none() {
            self.reload(cx);
        }
        self.ensure_composers(window, cx);
        if self.clear_note {
            if let Some(input) = self.note_input.as_ref() {
                input.update(cx, |state, cx| state.set_value("", window, cx));
            }
            self.clear_note = false;
        }
        let theme = cx.theme().clone();
        let Some(project) = self.project.clone() else {
            return div()
                .relative()
                .size_full()
                .child(page(
                    "project-detail-empty",
                    vec![
                        PageHeader::new("项目详情").into_any_element(),
                        loading_hint().into_any_element(),
                    ],
                ))
                .into_any_element();
        };
        let archived = project.status == "archived";
        let mut header = PageHeader::new(project.name.clone())
            .subtitle(format!(
                "{} · {} · {}",
                if archived { "已归档" } else { "进行中" },
                self.taxonomy.type_label(&project.project_type),
                self.taxonomy.phase_label(&project.phase)
            ))
            .action(
                Button::new("pd-back")
                    .secondary()
                    .label("返回")
                    .on_click(cx.listener(|this, _, _, cx| this.back(cx))),
            )
            .action(
                Button::new("pd-archive")
                    .secondary()
                    .label(if archived { "取消归档" } else { "归档" })
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.toggle_archive(!archived, cx)
                    })),
            );
        header = if self.confirm_delete {
            header
                .action(
                    Button::new("pd-delete-confirm")
                        .danger()
                        .label("确认删除")
                        .on_click(cx.listener(|this, _, _, cx| this.delete_project(cx))),
                )
                .action(
                    Button::new("pd-delete-cancel")
                        .secondary()
                        .label("取消")
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.confirm_delete = false;
                            cx.notify();
                        })),
                )
        } else {
            header.action(
                Button::new("pd-delete")
                    .danger()
                    .label("删除")
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.confirm_delete = true;
                        cx.notify();
                    })),
            )
        };

        let tabs = [
            DetailTab::Overview,
            DetailTab::Tasks,
            DetailTab::Payments,
            DetailTab::Reviews,
            DetailTab::Notes,
        ]
        .into_iter()
        .map(|tab| {
            let selected = self.tab == tab;
            let count = match tab {
                DetailTab::Tasks => Some(self.tasks.len()),
                DetailTab::Reviews => Some(self.reviews.len()),
                DetailTab::Notes => Some(self.notes.len()),
                _ => None,
            };
            let label = match count {
                Some(n) => format!("{} {n}", tab.label()),
                None => tab.label().to_string(),
            };
            div()
                .id(format!("pd-tab-{}", tab.label()))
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
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.tab = tab;
                    cx.notify();
                }))
                .child(label)
        });

        let mut children: Vec<AnyElement> = vec![header.into_any_element()];
        children.push(div().flex().flex_row().gap_2().children(tabs).into_any_element());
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
            if self.tab != DetailTab::Overview && self.tab != DetailTab::Tasks {
                children.push(self.summary_cards(cx));
            }
            match self.tab {
                DetailTab::Overview => children.push(self.overview_tab(cx)),
                DetailTab::Tasks => {
                    children.push(self.summary_cards(cx));
                    children.push(self.tasks_tab(window, cx));
                }
                DetailTab::Payments => children.push(self.payments_tab(cx)),
                DetailTab::Reviews => children.push(self.reviews_tab(cx)),
                DetailTab::Notes => children.push(self.notes_tab(cx)),
            }
        }

        let mut root = div()
            .relative()
            .size_full()
            .child(page("project-detail", children));
        if let Some(form) = self.form.as_ref() {
            root = root.child(form.render(cx));
        }
        root.into_any_element()
    }
}

/// 信息单元格
fn info_cell(cx: &mut Context<ProjectDetailPage>, label: &str, value: String) -> AnyElement {
    let theme = cx.theme().clone();
    div()
        .flex()
        .flex_col()
        .gap_0p5()
        .min_w(px(90.))
        .child(
            div()
                .text_size(gpui_kit::rems(0.6875))
                .text_color(theme.muted_foreground)
                .child(label.to_string()),
        )
        .child(div().text_size(gpui_kit::rems(0.8125)).child(value))
        .into_any_element()
}

/// 统计小卡（收款标签）
fn stat_box(cx: &mut Context<ProjectDetailPage>, label: &str, value: String) -> AnyElement {
    let theme = cx.theme().clone();
    card()
        .flex_1()
        .child(
            div()
                .text_size(gpui_kit::rems(0.6875))
                .text_color(theme.muted_foreground)
                .child(label.to_string()),
        )
        .child(
            div()
                .text_size(gpui_kit::rems(1.125))
                .font_weight(FontWeight::BOLD)
                .child(value),
        )
        .into_any_element()
}
