//! 任务表单（GPUI 版 / 2026-10-20）
//!
//! 任务台 / 日历 / 项目详情共用：持有输入状态并渲染弹层，
//! 页面实现 [`TaskFormHost`] 提供表单访问与提交流程（调用 TaskService）。

use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::input::{Input, InputState, Textarea, TextareaState};
use gpui_kit::component::theme::ActiveTheme;
use gpui_kit::prelude::{FluentBuilder, InteractiveElement, StatefulInteractiveElement};
use gpui_kit::{
    div, px, AnyElement, App, AppContext, Context, Entity, IntoElement, ParentElement, Styled,
    Window,
};
use vada_core::db::models::task::{Task, TaskInput, TaskUpdate};
use vada_core::db::models::task_status::TaskStatus as StatusDict;

use super::common::{form_field_styled, overlay_mask, ModalCard};

/// 页面侧接入表单的接口（任务台 / 日历 / 项目详情各自实现）
pub trait TaskFormHost: Sized + 'static {
    /// 访问任务表单
    fn form_mut(&mut self) -> &mut TaskForm;
    /// 提交表单（页面调用 TaskService 并刷新）
    fn submit_task_form(&mut self, cx: &mut Context<Self>);
}

/// 表单提交数据（页面根据编辑状态组装 TaskInput / TaskUpdate）
pub struct TaskFormData {
    pub title: String,
    pub description: Option<String>,
    pub project_id: Option<String>,
    pub priority: i32,
    pub due_date: Option<String>,
    pub started_at: Option<String>,
    pub is_favorite: bool,
    pub status: Option<String>,
}

/// 任务表单状态（非 Render，由页面持有）
pub struct TaskForm {
    /// 是否显示弹层
    pub open: bool,
    /// 编辑中的任务 ID（None = 新建）
    pub editing_id: Option<String>,
    /// 可选项（项目 / 状态字典）
    pub projects: Vec<(String, String)>,
    pub statuses: Vec<StatusDict>,
    /// 当前选择
    pub project_id: Option<String>,
    pub priority: i32,
    pub status_value: String,
    pub favorite: bool,
    /// 校验错误
    pub error: Option<String>,
    title: Entity<InputState>,
    description: Entity<TextareaState>,
    due: Entity<InputState>,
    started: Entity<InputState>,
}

/// 优先级选项（与 React 一致）
pub const PRIORITIES: &[(i32, &str, u32)] = &[
    (0, "P0 紧急", 0xf87171),
    (1, "P1 高", 0xf59e0b),
    (2, "P2 中", 0x5b5bd6),
    (3, "P3 低", 0x6b7280),
];

impl TaskForm {
    /// 构建表单（输入实体只创建一次，打开时重置内容）
    pub fn new(window: &mut Window, cx: &mut App) -> Self {
        let title = cx.new(|cx| InputState::new(window, cx).placeholder("任务标题"));
        let description =
            cx.new(|cx| TextareaState::new(window, cx).placeholder("补充说明（可选）"));
        let due = cx.new(|cx| InputState::new(window, cx).placeholder("YYYY-MM-DD HH:mm"));
        let started = cx.new(|cx| InputState::new(window, cx).placeholder("留空则用创建时间"));
        Self {
            open: false,
            editing_id: None,
            projects: Vec::new(),
            statuses: Vec::new(),
            project_id: None,
            priority: 2,
            status_value: "short_term".to_string(),
            favorite: false,
            error: None,
            title,
            description,
            due,
            started,
        }
    }

    /// 更新可选项（每次打开表单前调用）
    pub fn set_options(&mut self, projects: Vec<(String, String)>, statuses: Vec<StatusDict>) {
        self.projects = projects;
        self.statuses = statuses;
    }

    /// 打开新建表单
    pub fn open_create(
        &mut self,
        window: &mut Window,
        cx: &mut App,
        due_date: Option<String>,
        project_id: Option<String>,
    ) {
        self.open = true;
        self.editing_id = None;
        self.project_id = project_id;
        self.priority = 2;
        self.status_value = self
            .statuses
            .first()
            .map(|s| s.value.clone())
            .unwrap_or_else(|| "short_term".to_string());
        self.favorite = false;
        self.error = None;
        self.set_inputs(window, cx, "", "", due_date.as_deref().unwrap_or(""), "");
    }

    /// 打开编辑表单
    pub fn open_edit(&mut self, window: &mut Window, cx: &mut App, task: &Task) {
        self.open = true;
        self.editing_id = Some(task.id.clone());
        self.project_id = task.project_id.clone();
        self.priority = task.priority;
        self.status_value = task.status.clone();
        self.favorite = task.is_favorite;
        self.error = None;
        self.set_inputs(
            window,
            cx,
            &task.title,
            task.description.as_deref().unwrap_or(""),
            task.due_date.as_deref().unwrap_or(""),
            task.started_at.as_deref().unwrap_or(""),
        );
    }

    /// 关闭并清空错误
    pub fn close(&mut self) {
        self.open = false;
        self.error = None;
    }

    fn set_inputs(
        &mut self,
        window: &mut Window,
        cx: &mut App,
        title: &str,
        description: &str,
        due: &str,
        started: &str,
    ) {
        let title = title.to_string();
        let description = description.to_string();
        let due = due.to_string();
        let started = started.to_string();
        self.title.update(cx, |s, cx| s.set_value(title, window, cx));
        self.description
            .update(cx, |s, cx| s.set_value(description, window, cx));
        self.due.update(cx, |s, cx| s.set_value(due, window, cx));
        self.started
            .update(cx, |s, cx| s.set_value(started, window, cx));
    }

    /// 读取并校验表单（标题必填、日期格式宽松校验）
    pub fn data(&self, cx: &App) -> Result<TaskFormData, String> {
        let title = self.title.read(cx).value().trim().to_string();
        if title.is_empty() {
            return Err("任务标题不能为空".to_string());
        }
        let description = self.description.read(cx).value().trim().to_string();
        let due = normalize_date(self.due.read(cx).value().as_ref())?;
        let started = normalize_date(self.started.read(cx).value().as_ref())?;
        Ok(TaskFormData {
            title,
            description: (!description.is_empty()).then_some(description),
            project_id: self.project_id.clone(),
            priority: self.priority,
            due_date: due,
            started_at: started,
            is_favorite: self.favorite,
            status: self.editing_id.as_ref().map(|_| self.status_value.clone()),
        })
    }

    /// 组装新建入参
    pub fn to_input(data: TaskFormData) -> TaskInput {
        TaskInput {
            title: data.title,
            project_id: data.project_id.clone(),
            description: data.description,
            priority: data.priority,
            due_date: data.due_date,
            started_at: data.started_at,
            estimated_minutes: None,
            is_favorite: data.is_favorite,
            inbox: data.project_id.is_none(),
            tag_ids: Vec::new(),
        }
    }

    /// 组装更新入参（空日期表示不修改 —— TaskUpdate 的 None 即「不更新」）
    pub fn to_update(data: &TaskFormData) -> TaskUpdate {
        TaskUpdate {
            title: Some(data.title.clone()),
            project_id: None,
            description: Some(data.description.clone().unwrap_or_default()),
            priority: Some(data.priority),
            status: data.status.clone(),
            due_date: data.due_date.clone(),
            started_at: data.started_at.clone(),
            estimated_minutes: None,
            is_favorite: Some(data.is_favorite),
            inbox: None,
            tag_ids: None,
            sort_order: None,
        }
    }

    /// 渲染弹层（含遮罩；页面根节点需 `relative()`）
    pub fn render<T: TaskFormHost>(&self, cx: &mut Context<'_, T>) -> AnyElement {
        if !self.open {
            return div().into_any_element();
        }
        let theme = cx.theme().clone();
        let muted = theme.muted_foreground;

        let project_chips = std::iter::once((None, "📥 收件箱".to_string()))
            .chain(
                self.projects
                    .iter()
                    .map(|(id, name)| (Some(id.clone()), name.clone())),
            )
            .map(|(id, label)| {
                let selected = self.project_id == id;
                let target = id.clone();
                div()
                    .id(format!(
                        "tf-project-{}",
                        id.clone().unwrap_or_else(|| "inbox".into())
                    ))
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
                            .text_color(muted)
                            .hover(|s| s.bg(theme.muted))
                    })
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.form_mut().project_id = target.clone();
                        cx.notify();
                    }))
                    .child(label)
            });

        let priority_chips = PRIORITIES.iter().map(|(value, label, color)| {
            let selected = self.priority == *value;
            let target = *value;
            div()
                .id(format!("tf-priority-{value}"))
                .px_3()
                .py_1()
                .rounded_full()
                .cursor_pointer()
                .text_size(gpui_kit::rems(0.8125))
                .when(selected, |s| {
                    s.bg(gpui_kit::rgb(*color))
                        .text_color(theme.primary_foreground)
                })
                .when(!selected, |s| {
                    s.border_1()
                        .border_color(theme.border)
                        .text_color(muted)
                        .hover(|s| s.bg(theme.muted))
                })
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.form_mut().priority = target;
                    cx.notify();
                }))
                .child(*label)
        });

        let status_chips = self.statuses.iter().map(|status| {
            let selected = self.status_value == status.value;
            let value = status.value.clone();
            let color = super::common::parse_hex_color(&status.color)
                .map(|v| gpui_kit::rgb(v).into())
                .unwrap_or(theme.primary);
            div()
                .id(format!("tf-status-{}", status.value))
                .px_3()
                .py_1()
                .rounded_full()
                .cursor_pointer()
                .text_size(gpui_kit::rems(0.8125))
                .border_1()
                .border_color(if selected { color } else { theme.border })
                .when(selected, |s| s.bg(crate::pages::common::with_alpha(color, 0.18)))
                .text_color(if selected { color } else { muted })
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.form_mut().status_value = value.clone();
                    cx.notify();
                }))
                .child(format!(
                    "{}{}",
                    status.icon.clone().unwrap_or_default(),
                    status.label
                ))
        });

        let favorite_selected = self.favorite;
        let favorite_chip = div()
            .id("tf-favorite")
            .px_3()
            .py_1()
            .rounded_full()
            .cursor_pointer()
            .text_size(gpui_kit::rems(0.8125))
            .border_1()
            .border_color(if favorite_selected {
                theme.warning
            } else {
                theme.border
            })
            .text_color(if favorite_selected {
                theme.warning
            } else {
                muted
            })
            .on_click(cx.listener(|this, _, _, cx| {
                let form = this.form_mut();
                form.favorite = !form.favorite;
                cx.notify();
            }))
            .child(if favorite_selected {
                "★ 已置顶"
            } else {
                "☆ 置顶"
            });

        let mut fields: Vec<AnyElement> = vec![
            form_field_styled("任务标题 *", muted, Input::new(&self.title).w_full())
                .into_any_element(),
            form_field_styled(
                "描述",
                muted,
                Textarea::new(&self.description).h(px(80.)).w_full(),
            )
            .into_any_element(),
            self.chip_section(cx, "所属项目", project_chips),
            self.chip_section(cx, "优先级", priority_chips),
            {
                div()
                    .flex()
                    .flex_row()
                    .gap_3()
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .flex_1()
                            .gap_1()
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.75))
                                    .text_color(muted)
                                    .child("开始时间"),
                            )
                            .child(Input::new(&self.started).w_full()),
                    )
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .flex_1()
                            .gap_1()
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.75))
                                    .text_color(muted)
                                    .child("截止时间"),
                            )
                            .child(Input::new(&self.due).w_full()),
                    )
                    .into_any_element()
            },
        ];
        if self.editing_id.is_some() && !self.statuses.is_empty() {
            fields.push(self.chip_section(cx, "状态", status_chips));
        }
        fields.push(self.chip_section(
            cx,
            "标记",
            std::iter::once(favorite_chip),
        ));
        if let Some(error) = &self.error {
            fields.push(
                div()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.danger)
                    .child(error.clone())
                    .into_any_element(),
            );
        }

        let title = if self.editing_id.is_some() {
            "编辑任务"
        } else {
            "新建任务"
        };
        let mut modal = ModalCard::new(title, "task-form-scroll");
        for field in fields {
            modal = modal.child(field);
        }
        let modal = modal
            .footer(
                Button::new("task-form-cancel")
                    .secondary()
                    .label("取消")
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.form_mut().close();
                        cx.notify();
                    })),
            )
            .footer(
                Button::new("task-form-save")
                    .primary()
                    .label(if self.editing_id.is_some() {
                        "保存"
                    } else {
                        "创建"
                    })
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.submit_task_form(cx);
                    })),
            );

        div()
            .absolute()
            .inset_0()
            .flex()
            .items_center()
            .justify_center()
            .child(overlay_mask())
            .child(modal)
            .into_any_element()
    }

    /// 小节：标题 + 换行标签组
    fn chip_section(
        &self,
        cx: &App,
        label: &str,
        chips: impl IntoIterator<Item = impl IntoElement>,
    ) -> AnyElement {
        let muted = cx.theme().muted_foreground;
        div()
            .flex()
            .flex_col()
            .gap_1p5()
            .child(
                div()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(muted)
                    .child(label.to_string()),
            )
            .child(div().flex().flex_row().flex_wrap().gap_1p5().children(chips))
            .into_any_element()
    }
}

/// 日期规范化：宽松接受 `YYYY-MM-DD` / `YYYY-MM-DD HH:mm` / `YYYY-MM-DDTHH:mm`
fn normalize_date(raw: &str) -> Result<Option<String>, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    let normalized = trimmed.replace(' ', "T");
    let date_part = normalized.get(0..10).unwrap_or("");
    if chrono::NaiveDate::parse_from_str(date_part, "%Y-%m-%d").is_err() {
        return Err(format!("日期格式无效：{trimmed}（示例 2026-10-20 09:00）"));
    }
    Ok(Some(normalized))
}
