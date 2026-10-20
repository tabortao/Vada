//! 项目列表页（GPUI 版 / 2026-10-20，对照 React Projects.tsx）
//!
//! 功能：进行中 / 已归档 / 全部筛选，项目卡片（进度 + 未完成任务数），
//! 新建 / 编辑 / 归档 / 删除，点击进入项目详情。
//! 数据：`ProjectService::{list, progress, create, update, archive, delete}`。

use std::collections::HashMap;

use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::input::{Input, InputState, Textarea, TextareaState};
use gpui_kit::component::theme::ActiveTheme;
use gpui_kit::prelude::*;
use gpui_kit::{
    div, px, AnyElement, Context, Entity, FontWeight, IntoElement, Render, Styled, Window,
};
use vada_core::db::models::project::{Project, ProjectInput, ProjectProgress};
use vada_core::services::project_service::ProjectService;

use super::common::{
    badge, card, empty_hint, form_field_styled, overlay_mask, page, progress_bar,
    with_alpha, ModalCard, PageHeader,
};
use crate::app_state::{spawn_db, spawn_db_result, VadaApp};
use crate::nav::{ActivePage, Nav};
use crate::util::{short_date, Taxonomy};

/// 卡片可选颜色（与 React ProjectFormDialog 调色板一致）
const PROJECT_COLORS: &[(&str, u32)] = &[
    ("#3b82f6", 0x3b82f6),
    ("#10b981", 0x10b981),
    ("#f59e0b", 0xf59e0b),
    ("#ef4444", 0xef4444),
    ("#8b5cf6", 0x8b5cf6),
    ("#06b6d4", 0x06b6d4),
];

/// 列表筛选
#[derive(Clone, Copy, PartialEq, Eq)]
enum ProjectFilter {
    Active,
    Archived,
    All,
}

impl ProjectFilter {
    fn label(self) -> &'static str {
        match self {
            ProjectFilter::Active => "进行中",
            ProjectFilter::Archived => "已归档",
            ProjectFilter::All => "全部",
        }
    }
}

/// 新建 / 编辑表单状态（输入框实体常驻于表单生命周期）
struct ProjectForm {
    editing_id: Option<String>,
    thumbnail_path: Option<String>,
    name: Entity<InputState>,
    code: Entity<InputState>,
    client: Entity<InputState>,
    start_date: Entity<InputState>,
    end_date: Entity<InputState>,
    notes: Entity<TextareaState>,
    project_type: String,
    phase: String,
    color: Option<String>,
}

/// 项目列表页
pub struct ProjectsPage {
    nav: Nav,
    projects: Vec<Project>,
    progress: HashMap<String, ProjectProgress>,
    taxonomy: Taxonomy,
    filter: ProjectFilter,
    loaded: bool,
    form: Option<ProjectForm>,
    pending_delete: Option<String>,
    error: Option<String>,
}

impl ProjectsPage {
    /// 构建页面（导航切回本页时刷新）
    pub fn new(nav: Nav, cx: &mut Context<Self>) -> Self {
        let data_dir = VadaApp::global(cx).state().data_dir.clone();
        let nav_obs = nav.clone();
        cx.observe(&nav_obs, move |this, nav, cx| {
            if nav.read(cx).active == ActivePage::Projects {
                this.reload(cx);
            }
        })
        .detach();
        Self {
            nav,
            projects: Vec::new(),
            progress: HashMap::new(),
            taxonomy: Taxonomy::load(&data_dir),
            filter: ProjectFilter::Active,
            loaded: false,
            form: None,
            pending_delete: None,
            error: None,
        }
    }

    /// 重新加载项目 + 进度
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        self.loaded = true;
        let svc = ProjectService::new(VadaApp::global(cx).state().sea.clone());
        let include_archived = self.filter != ProjectFilter::Active;
        spawn_db(
            cx,
            async move {
                let list = svc.list(include_archived, None).await?;
                let mut progress = HashMap::new();
                for p in &list {
                    if let Ok(pr) = svc.progress(&p.id).await {
                        progress.insert(p.id.clone(), pr);
                    }
                }
                Ok((list, progress))
            },
            |this, _cx, (list, progress)| {
                this.projects = list;
                this.progress = progress;
            },
        );
    }

    /// 切换筛选（重新拉取，归档视图需要 include_archived）
    fn set_filter(&mut self, filter: ProjectFilter, cx: &mut Context<Self>) {
        self.filter = filter;
        self.reload(cx);
    }

    /// 单行输入框（创建时即可预填）
    fn text_input(
        window: &mut Window,
        cx: &mut Context<Self>,
        value: &str,
        placeholder: &str,
    ) -> Entity<InputState> {
        let value = value.to_string();
        let placeholder = placeholder.to_string();
        cx.new(|cx| {
            InputState::new(window, cx)
                .default_value(value.as_str())
                .placeholder(placeholder.as_str())
        })
    }

    /// 多行输入框
    fn area_input(
        window: &mut Window,
        cx: &mut Context<Self>,
        value: &str,
        placeholder: &str,
    ) -> Entity<TextareaState> {
        let value = value.to_string();
        let placeholder = placeholder.to_string();
        cx.new(|cx| {
            TextareaState::new(window, cx)
                .default_value(value.as_str())
                .placeholder(placeholder.as_str())
        })
    }

    /// 打开新建表单
    fn open_create(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let default_type = self
            .taxonomy
            .project_types
            .first()
            .map(|(v, _)| v.clone())
            .unwrap_or_else(|| "other".into());
        let default_phase = self
            .taxonomy
            .project_phases
            .first()
            .map(|(v, _)| v.clone())
            .unwrap_or_else(|| "pre_consult".into());
        self.form = Some(ProjectForm {
            editing_id: None,
            thumbnail_path: None,
            name: Self::text_input(window, cx, "", "项目名称"),
            code: Self::text_input(window, cx, "", "如 VADA-2026-001"),
            client: Self::text_input(window, cx, "", "客户 / 甲方"),
            start_date: Self::text_input(window, cx, "", "YYYY-MM-DD"),
            end_date: Self::text_input(window, cx, "", "YYYY-MM-DD"),
            notes: Self::area_input(window, cx, "", "项目备注"),
            project_type: default_type,
            phase: default_phase,
            color: Some(PROJECT_COLORS[0].0.to_string()),
        });
        self.error = None;
        cx.notify();
    }

    /// 打开编辑表单
    fn open_edit(&mut self, p: &Project, window: &mut Window, cx: &mut Context<Self>) {
        let opt = |v: &Option<String>| v.clone().unwrap_or_default();
        self.form = Some(ProjectForm {
            editing_id: Some(p.id.clone()),
            thumbnail_path: p.thumbnail_path.clone(),
            name: Self::text_input(window, cx, &p.name, "项目名称"),
            code: Self::text_input(window, cx, &opt(&p.code), "如 VADA-2026-001"),
            client: Self::text_input(window, cx, &opt(&p.client), "客户 / 甲方"),
            start_date: Self::text_input(window, cx, &opt(&p.start_date), "YYYY-MM-DD"),
            end_date: Self::text_input(window, cx, &opt(&p.end_date), "YYYY-MM-DD"),
            notes: Self::area_input(window, cx, &opt(&p.notes), "项目备注"),
            project_type: p.project_type.clone(),
            phase: p.phase.clone(),
            color: p.color.clone(),
        });
        self.error = None;
        cx.notify();
    }

    /// 提交表单（新建 / 更新）
    fn submit(&mut self, cx: &mut Context<Self>) {
        let Some(form) = self.form.as_ref() else {
            return;
        };
        let name = form.name.read(cx).value().to_string();
        if name.trim().is_empty() {
            self.error = Some("项目名称不能为空".into());
            cx.notify();
            return;
        }
        let text = |input: &Entity<InputState>| {
            let v = input.read(cx).value().to_string();
            if v.trim().is_empty() {
                None
            } else {
                Some(v.trim().to_string())
            }
        };
        let notes = {
            let v = form.notes.read(cx).value().to_string();
            if v.trim().is_empty() {
                None
            } else {
                Some(v)
            }
        };
        let input = ProjectInput {
            name: name.trim().to_string(),
            code: text(&form.code),
            project_type: form.project_type.clone(),
            phase: form.phase.clone(),
            client: text(&form.client),
            start_date: text(&form.start_date),
            end_date: text(&form.end_date),
            notes,
            color: form.color.clone(),
            thumbnail_path: form.thumbnail_path.clone(),
        };
        let editing = form.editing_id.clone();
        let svc = ProjectService::new(VadaApp::global(cx).state().sea.clone());
        let data_dir = VadaApp::global(cx).state().data_dir.clone();
        spawn_db_result(
            cx,
            async move {
                match editing {
                    Some(id) => svc.update(&id, input).await,
                    None => svc.create(input, &data_dir).await,
                }
            },
            |this, cx, _project| {
                this.form = None;
                this.error = None;
                this.reload(cx);
            },
            |this, _cx, err| {
                this.error = Some(format!("保存失败：{err}"));
            },
        );
    }

    /// 归档 / 恢复
    fn set_archived(&mut self, id: String, archived: bool, cx: &mut Context<Self>) {
        let svc = ProjectService::new(VadaApp::global(cx).state().sea.clone());
        spawn_db_result(
            cx,
            async move { svc.archive(&id, archived).await },
            |this, cx, _| this.reload(cx),
            |this, _cx, err| this.error = Some(format!("操作失败：{err}")),
        );
    }

    /// 删除（不删除磁盘项目文件夹，避免误删用户资料）
    fn delete_project(&mut self, id: String, cx: &mut Context<Self>) {
        let svc = ProjectService::new(VadaApp::global(cx).state().sea.clone());
        spawn_db_result(
            cx,
            async move { svc.delete(&id, false).await },
            |this, cx, _| {
                this.pending_delete = None;
                this.reload(cx);
            },
            |this, _cx, err| this.error = Some(format!("删除失败：{err}")),
        );
    }

    /// 单项导航按钮（筛选）
    fn filter_chip(&self, filter: ProjectFilter, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme();
        let selected = self.filter == filter;
        div()
            .id(format!("project-filter-{}", filter.label()))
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
                    .text_color(theme.muted_foreground)
                    .hover(|s| s.bg(theme.muted))
            })
            .on_click(cx.listener(move |this, _, _, cx| {
                this.set_filter(filter, cx);
            }))
            .child(filter.label())
            .into_any_element()
    }

    /// 项目卡片
    fn project_card(&self, p: &Project, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let item_color = p
            .color
            .as_deref()
            .and_then(hex_color)
            .map(|v| gpui_kit::rgb(v).into())
            .unwrap_or(theme.primary);
        let progress = self.progress.get(&p.id);
        let (done, total, rate) = progress
            .map(|pr| (pr.completed, pr.total, pr.completion_rate / 100.0))
            .unwrap_or((0, p.task_count.unwrap_or(0), 0.0));
        let archived = p.status == "archived";
        let pid = p.id.clone();
        let pid_open = p.id.clone();
        let pid_edit = p.id.clone();
        let pid_archive = p.id.clone();
        let pid_delete = p.id.clone();
        let p_edit = p.clone();
        let confirming = self.pending_delete.as_deref() == Some(p.id.as_str());

        let actions = if confirming {
            div()
                .flex()
                .flex_row()
                .items_center()
                .gap_2()
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.75))
                        .text_color(theme.danger)
                        .child("确认删除该项目？"),
                )
                .child(
                    Button::new(format!("confirm-del-{pid}"))
                        .danger()
                        .compact()
                        .label("删除")
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.delete_project(pid.clone(), cx);
                        })),
                )
                .child(
                    Button::new(format!("cancel-del-{pid_open}"))
                        .secondary()
                        .compact()
                        .label("取消")
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.pending_delete = None;
                            cx.notify();
                        })),
                )
        } else {
            div()
                .flex()
                .flex_row()
                .items_center()
                .gap_1()
                .child(
                    Button::new(format!("open-{pid_open}"))
                        .primary()
                        .compact()
                        .label("打开")
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.nav.update(cx, |nav, cx| {
                                nav.open_detail(pid_open.clone());
                                cx.notify();
                            });
                        })),
                )
                .child(
                    Button::new(format!("edit-{pid_edit}"))
                        .secondary()
                        .compact()
                        .label("编辑")
                        .on_click(cx.listener(move |this, _, window, cx| {
                            this.open_edit(&p_edit, window, cx);
                        })),
                )
                .child(
                    Button::new(format!("archive-{pid_archive}"))
                        .secondary()
                        .compact()
                        .label(if archived { "恢复" } else { "归档" })
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.set_archived(pid_archive.clone(), !archived, cx);
                        })),
                )
                .child(
                    Button::new(format!("delete-{pid_delete}"))
                        .ghost()
                        .compact()
                        .label("删除")
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.pending_delete = Some(pid_delete.clone());
                            cx.notify();
                        })),
                )
        };

        card()
            .w(px(320.))
            .min_h(px(210.))
            .gap_2()
            .border_color(theme.border)
            .bg(theme.background)
            .child(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_2()
                    .child(div().size(px(10.)).rounded_full().bg(item_color))
                    .child(
                        div()
                            .flex_1()
                            .min_w_0()
                            .text_size(gpui_kit::rems(0.9375))
                            .font_weight(FontWeight::SEMIBOLD)
                            .child(p.name.clone()),
                    )
                    .when(archived, |s| {
                        s.child(badge("已归档", theme.muted_foreground, theme.muted))
                    }),
            )
            .child(
                div()
                    .flex()
                    .flex_row()
                    .gap_1p5()
                    .child(badge(
                        self.taxonomy.type_label(&p.project_type),
                        theme.foreground,
                        theme.muted,
                    ))
                    .child(badge(
                        self.taxonomy.phase_label(&p.phase),
                        theme.muted_foreground,
                        with_alpha(theme.muted, 0.6),
                    )),
            )
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_0p5()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.muted_foreground)
                    .when_some(p.code.clone(), |s, code| s.child(format!("编号：{code}")))
                    .when_some(p.client.clone(), |s, client| s.child(format!("客户：{client}")))
                    .child(format!(
                        "周期：{} ~ {}",
                        short_date(&p.start_date),
                        short_date(&p.end_date)
                    ))
                    .child(format!("未完成任务：{}", p.task_count.unwrap_or(0))),
            )
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1()
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .justify_between()
                            .text_size(gpui_kit::rems(0.75))
                            .child(
                                div()
                                    .text_color(theme.muted_foreground)
                                    .child(format!("完成 {done}/{total}")),
                            )
                            .child(
                                div()
                                    .text_color(item_color)
                                    .font_weight(FontWeight::MEDIUM)
                                    .child(format!("{:.0}%", rate * 100.0)),
                            ),
                    )
                    .child(progress_bar(rate, item_color, theme.muted)),
            )
            .child(div().flex_1())
            .child(
                div()
                    .flex()
                    .flex_row()
                    .justify_end()
                    .gap_1()
                    .child(actions),
            )
            .into_any_element()
    }

    /// 表单弹层
    fn render_form(&self, cx: &mut Context<Self>) -> Option<AnyElement> {
        let form = self.form.as_ref()?;
        let theme = cx.theme().clone();
        let muted = theme.muted_foreground;
        let title = if form.editing_id.is_some() {
            "编辑项目"
        } else {
            "新建项目"
        };

        // 类型 / 阶段选项
        let type_chips = self.taxonomy.project_types.iter().map(|(v, label)| {
            let selected = &form.project_type == v;
            let value = v.clone();
            div()
                .id(format!("ptype-{v}"))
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
                    if let Some(f) = &mut this.form {
                        f.project_type = value.clone();
                    }
                    cx.notify();
                }))
                .child(label.clone())
        });
        let phase_chips = self.taxonomy.project_phases.iter().map(|(v, label)| {
            let selected = &form.phase == v;
            let value = v.clone();
            div()
                .id(format!("pphase-{v}"))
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
                    if let Some(f) = &mut this.form {
                        f.phase = value.clone();
                    }
                    cx.notify();
                }))
                .child(label.clone())
        });
        let color_chips = PROJECT_COLORS.iter().map(|(hex, rgb_value)| {
            let selected = form.color.as_deref() == Some(*hex);
            let value = hex.to_string();
            div()
                .id(format!("pcolor-{hex}"))
                .size(px(22.))
                .rounded_full()
                .bg(gpui_kit::rgb(*rgb_value))
                .cursor_pointer()
                .border_2()
                .border_color(if selected { theme.foreground } else { theme.background })
                .on_click(cx.listener(move |this, _, _, cx| {
                    if let Some(f) = &mut this.form {
                        f.color = Some(value.clone());
                    }
                    cx.notify();
                }))
        });

        let error = self.error.clone().map(|e| {
            div()
                .text_size(gpui_kit::rems(0.75))
                .text_color(theme.danger)
                .child(e)
        });

        let mut modal = ModalCard::new(title, "project-form-scroll")
            .child(form_field_styled(
                "项目名称 *",
                muted,
                Input::new(&form.name).w_full(),
            ))
            .child(form_field_styled(
                "项目编号",
                muted,
                Input::new(&form.code).w_full(),
            ))
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1p5()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(muted)
                            .child("项目类型"),
                    )
                    .child(div().flex().flex_row().flex_wrap().gap_1p5().children(type_chips)),
            )
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1p5()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(muted)
                            .child("项目阶段"),
                    )
                    .child(div().flex().flex_row().flex_wrap().gap_1p5().children(phase_chips)),
            )
            .child(form_field_styled(
                "客户 / 甲方",
                muted,
                Input::new(&form.client).w_full(),
            ))
            .child(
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
                                    .child("开始日期"),
                            )
                            .child(Input::new(&form.start_date).w_full()),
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
                                    .child("结束日期"),
                            )
                            .child(Input::new(&form.end_date).w_full()),
                    ),
            )
            .child(form_field_styled(
                "项目备注",
                muted,
                Textarea::new(&form.notes).h(px(90.)).w_full(),
            ))
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1p5()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(muted)
                            .child("项目颜色"),
                    )
                    .child(div().flex().flex_row().gap_2().children(color_chips)),
            );
        if let Some(err) = error {
            modal = modal.child(err);
        }

        let modal = modal
            .footer(
                Button::new("project-form-cancel")
                    .secondary()
                    .label("取消")
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.form = None;
                        this.error = None;
                        cx.notify();
                    })),
            )
            .footer(
                Button::new("project-form-save")
                    .primary()
                    .label("保存")
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.submit(cx);
                    })),
            );

        Some(
            overlay_mask()
                .child(modal)
                .into_any_element(),
        )
    }
}

impl Render for ProjectsPage {
    fn render(&mut self, _w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        if !self.loaded {
            self.reload(cx);
        }
        let theme = cx.theme().clone();
        let visible: Vec<Project> = self
            .projects
            .iter()
            .filter(|p| match self.filter {
                ProjectFilter::Active => p.status == "active",
                ProjectFilter::Archived => p.status == "archived",
                ProjectFilter::All => true,
            })
            .cloned()
            .collect();
        let active_count = self
            .projects
            .iter()
            .filter(|p| p.status == "active")
            .count();

        let cards = visible
            .iter()
            .map(|p| self.project_card(p, cx))
            .collect::<Vec<_>>();
        let filters = [
            ProjectFilter::Active,
            ProjectFilter::Archived,
            ProjectFilter::All,
        ]
        .iter()
        .map(|f| self.filter_chip(*f, cx))
        .collect::<Vec<_>>();

        let mut children = vec![
            PageHeader::new("项目")
                .subtitle(format!(
                    "进行中 {active_count} 个 · 共 {} 个",
                    self.projects.len()
                ))
                .action(
                    Button::new("projects-refresh")
                        .secondary()
                        .label("刷新")
                        .on_click(cx.listener(|this, _, _, cx| this.reload(cx))),
                )
                .action(
                    Button::new("projects-create")
                        .primary()
                        .label("新建项目")
                        .on_click(cx.listener(|this, _, window, cx| {
                            this.open_create(window, cx);
                        })),
                )
                .into_any_element(),
            div()
                .flex()
                .flex_row()
                .gap_2()
                .children(filters)
                .into_any_element(),
            error_banner(&theme, &self.error).into_any_element(),
        ];
        if visible.is_empty() {
            children.push(
                empty_hint("该项目视图下暂无项目，点击右上角「新建项目」开始").into_any_element(),
            );
        } else {
            children.push(
                div()
                    .flex()
                    .flex_row()
                    .flex_wrap()
                    .gap_4()
                    .children(cards)
                    .into_any_element(),
            );
        }

        let mut root = div().relative().size_full();
        root = root.child(page("projects", children));
        if let Some(overlay) = self.render_form(cx) {
            root = root.child(overlay);
        }
        root
    }
}

/// 错误提示条（无错误时返回空元素占位）
fn error_banner(theme: &gpui_kit::component::theme::Theme, error: &Option<String>) -> AnyElement {
    match error {
        Some(e) => div()
            .flex()
            .flex_row()
            .items_center()
            .gap_2()
            .px_3()
            .py_2()
            .rounded_md()
            .bg(with_alpha(theme.danger, 0.1))
            .text_color(theme.danger)
            .text_size(gpui_kit::rems(0.8125))
            .child(e.clone())
            .into_any_element(),
        None => div().into_any_element(),
    }
}

/// 十六进制颜色字符串 → u32（失败返回 None）
fn hex_color(s: &str) -> Option<u32> {
    u32::from_str_radix(s.trim_start_matches('#'), 16).ok()
}
