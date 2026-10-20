//! 报告中心页（GPUI 版 / 2026-10-20，对照 React Reports.tsx）
//!
//! 类型：周报 / 月报 / 年报 / 临时报告；项目范围筛选；
//! 模板生成（aggregate → 占位符 → render）、历史列表、预览 / 编辑 / 定稿 / 删除。
//! 数据：ReportService + ProjectService + SettingsService（报告模板）。

use std::collections::HashMap;

use chrono::{Datelike, Duration, NaiveDate};
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::input::{Input, InputState, Textarea, TextareaState};
use gpui_kit::component::theme::ActiveTheme;
use gpui_kit::prelude::*;
use gpui_kit::{
    div, px, AnyElement, Context, Entity, FontWeight, IntoElement, Render, Styled, Window,
};
use serde_json::Value;
use vada_core::db::models::project::Project;
use vada_core::db::models::report::{
    Report, ReportAggregate, ReportFilter, ReportRenderInput, ReportUpdateInput,
};
use vada_core::services::project_service::ProjectService;
use vada_core::services::report_service::ReportService;
use vada_core::services::settings_service::SettingsService;

use super::common::{
    badge, card, empty_hint, loading_hint, page, with_alpha, PageHeader,
};
use crate::app_state::{spawn_db_result, VadaApp};
use crate::nav::{ActivePage, Nav};
use crate::util::{iso_week_key, iso_week_range, month_range, short_date, today, year_range};

/// 报告类型标签页
#[derive(Clone, Copy, PartialEq, Eq)]
enum ReportKind {
    Weekly,
    Monthly,
    Yearly,
    Adhoc,
}

impl ReportKind {
    fn label(self) -> &'static str {
        match self {
            ReportKind::Weekly => "周报",
            ReportKind::Monthly => "月报",
            ReportKind::Yearly => "年报",
            ReportKind::Adhoc => "临时",
        }
    }

    fn value(self) -> &'static str {
        match self {
            ReportKind::Weekly => "weekly",
            ReportKind::Monthly => "monthly",
            ReportKind::Yearly => "yearly",
            ReportKind::Adhoc => "adhoc",
        }
    }
}

/// 报告中心页面
pub struct ReportsPage {
    kind: ReportKind,
    anchor: NaiveDate,
    scope: Option<String>,
    reports: Vec<Report>,
    selected: Option<Report>,
    content: Option<String>,
    editing: bool,
    editor: Option<Entity<TextareaState>>,
    start_input: Option<Entity<InputState>>,
    end_input: Option<Entity<InputState>>,
    projects: Vec<Project>,
    loaded: bool,
    loading: bool,
    generating: bool,
    error: Option<String>,
    pending_delete: bool,
    pending_editor_content: Option<String>,
}

impl ReportsPage {
    /// 构建页面并监听导航
    pub fn new(nav: Nav, cx: &mut Context<Self>) -> Self {
        cx.observe(&nav, |this, nav, cx| {
            if nav.read(cx).active == ActivePage::Reports {
                this.reload(cx);
            }
        })
        .detach();
        Self {
            kind: ReportKind::Weekly,
            anchor: today(),
            scope: None,
            reports: Vec::new(),
            selected: None,
            content: None,
            editing: false,
            editor: None,
            start_input: None,
            end_input: None,
            projects: Vec::new(),
            loaded: false,
            loading: false,
            generating: false,
            error: None,
            pending_delete: false,
            pending_editor_content: None,
        }
    }

    /// 当前周期（start, end）
    fn period(&self, cx: &Context<Self>) -> (NaiveDate, NaiveDate) {
        match self.kind {
            ReportKind::Weekly => iso_week_range(&iso_week_key(self.anchor)),
            ReportKind::Monthly => month_range(&self.anchor.format("%Y-%m").to_string()),
            ReportKind::Yearly => year_range(&self.anchor.format("%Y").to_string()),
            ReportKind::Adhoc => {
                let start = self
                    .start_input
                    .as_ref()
                    .and_then(|i| crate::util::parse_date(i.read(cx).value().as_ref()))
                    .unwrap_or_else(|| self.anchor - Duration::days(6));
                let end = self
                    .end_input
                    .as_ref()
                    .and_then(|i| crate::util::parse_date(i.read(cx).value().as_ref()))
                    .unwrap_or(self.anchor);
                (start, end)
            }
        }
    }

    /// 报告周期范围标签
    fn range_label(&self, cx: &Context<Self>) -> String {
        let (start, end) = self.period(cx);
        format!(
            "{} ~ {}",
            start.format("%Y-%m-%d"),
            end.format("%Y-%m-%d")
        )
    }

    /// 当前周期键（模板占位符用）
    #[allow(dead_code)]
    fn period_key(&self) -> String {
        match self.kind {
            ReportKind::Weekly => iso_week_key(self.anchor),
            ReportKind::Monthly => self.anchor.format("%Y-%m").to_string(),
            ReportKind::Yearly => self.anchor.format("%Y").to_string(),
            ReportKind::Adhoc => format!(
                "{}~{}",
                self.anchor.format("%Y-%m-%d"),
                self.anchor.format("%Y-%m-%d")
            ),
        }
    }

    /// 重新拉取列表
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        self.loaded = true;
        self.loading = true;
        self.error = None;
        let state = VadaApp::global(cx).state();
        let sea = state.sea.clone();
        let data_dir = state.data_dir.clone();
        let kind = self.kind.value().to_string();
        let scope = self.scope.clone();
        spawn_db_result(
            cx,
            async move {
                let projects = ProjectService::new(sea.clone()).list(true, None).await?;
                let reports = ReportService::new(sea, data_dir)
                .list(ReportFilter {
                    report_type: Some(kind),
                    project_id: scope,
                    limit: Some(100),
                    ..Default::default()
                })
                .await?;
                Ok((projects, reports))
            },
            |this, cx, (projects, reports)| {
                this.projects = projects;
                this.reports = reports;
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

    fn set_kind(&mut self, kind: ReportKind, cx: &mut Context<Self>) {
        self.kind = kind;
        self.selected = None;
        self.content = None;
        self.editing = false;
        self.pending_delete = false;
        self.reload(cx);
    }

    fn set_scope(&mut self, scope: Option<String>, cx: &mut Context<Self>) {
        self.scope = scope;
        self.selected = None;
        self.content = None;
        self.reload(cx);
    }

    fn shift_period(&mut self, delta: i32, cx: &mut Context<Self>) {
        self.anchor = match self.kind {
            ReportKind::Weekly => self.anchor + Duration::days(7 * delta as i64),
            ReportKind::Monthly => add_months(self.anchor, delta),
            ReportKind::Yearly => add_months(self.anchor, delta * 12),
            ReportKind::Adhoc => self.anchor,
        };
        cx.notify();
    }

    fn ensure_inputs(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.editor.is_none() {
            self.editor = Some(cx.new(|cx| {
                TextareaState::new(window, cx).placeholder("在此编辑 Markdown…")
            }));
        }
        if self.start_input.is_none() {
            let value = (today() - Duration::days(6)).format("%Y-%m-%d").to_string();
            self.start_input = Some(cx.new(|cx| {
                InputState::new(window, cx)
                    .default_value(value)
                    .placeholder("YYYY-MM-DD")
            }));
        }
        if self.end_input.is_none() {
            let value = today().format("%Y-%m-%d").to_string();
            self.end_input = Some(cx.new(|cx| {
                InputState::new(window, cx)
                    .default_value(value)
                    .placeholder("YYYY-MM-DD")
            }));
        }
    }

    /// 选择报告并加载内容
    fn select(&mut self, report: Report, cx: &mut Context<Self>) {
        self.selected = Some(report.clone());
        self.content = None;
        self.editing = false;
        self.pending_delete = false;
        let state = VadaApp::global(cx).state();
        let svc = ReportService::new(state.sea.clone(), state.data_dir.clone());
        let id = report.id.clone();
        spawn_db_result(
            cx,
            async move { svc.get_content(&id).await.map(|c| c.content_md) },
            |this, cx, content| {
                this.content = Some(content);
                cx.notify();
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    /// 模板生成：aggregate → 占位符 → render
    fn generate(&mut self, cx: &mut Context<Self>) {
        let (start, end) = self.period(cx);
        let start = start.format("%Y-%m-%d").to_string();
        let end = end.format("%Y-%m-%d").to_string();
        let kind = self.kind.value().to_string();
        let kind_enum = self.kind;
        let scope = self.scope.clone();
        let state = VadaApp::global(cx).state();
        let sea = state.sea.clone();
        let data_dir = state.data_dir.clone();
        self.generating = true;
        self.error = None;
        spawn_db_result(
            cx,
            async move {
                let svc = ReportService::new(sea.clone(), data_dir.clone());
                let agg = svc
                    .aggregate(scope.as_deref(), &kind, &start, &end)
                    .await?;
                let values = aggregate_values(&agg);
                let settings = SettingsService::new(sea, data_dir)
                    .get()
                    .await
                    .unwrap_or_default();
                let template = match kind_enum {
                    ReportKind::Weekly => settings.report_templates.weekly.clone(),
                    ReportKind::Monthly => settings.report_templates.monthly.clone(),
                    ReportKind::Yearly => settings.report_templates.yearly.clone(),
                    ReportKind::Adhoc => adhoc_template(),
                };
                let report = svc
                    .render(ReportRenderInput {
                        project_id: scope,
                        report_type: kind,
                        period_start: start,
                        period_end: end,
                        template,
                        values,
                        status: Some("draft".to_string()),
                    })
                    .await?;
                Ok(report)
            },
            |this, cx, report| {
                this.generating = false;
                this.reload(cx);
                this.select(report, cx);
                cx.notify();
            },
            |this, cx, err| {
                this.generating = false;
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn begin_edit(&mut self, cx: &mut Context<Self>) {
        let Some(content) = self.content.clone() else {
            return;
        };
        self.editing = true;
        self.pending_editor_content = Some(content);
        cx.notify();
    }

    fn save_content(&mut self, cx: &mut Context<Self>) {
        let (Some(report), Some(editor)) = (&self.selected, &self.editor) else {
            return;
        };
        let content = editor.read(cx).value().to_string();
        let id = report.id.clone();
        let state = VadaApp::global(cx).state();
        let svc = ReportService::new(state.sea.clone(), state.data_dir.clone());
        spawn_db_result(
            cx,
            async move { svc.update_content(&id, &content).await.map(|_| content) },
            |this, cx, content| {
                this.content = Some(content);
                this.editing = false;
                this.reload(cx);
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn toggle_final(&mut self, finalize: bool, cx: &mut Context<Self>) {
        let Some(report) = &self.selected else { return };
        let id = report.id.clone();
        let status = if finalize { "final" } else { "draft" }.to_string();
        let sea = VadaApp::global(cx).state().sea.clone();
        let data_dir = VadaApp::global(cx).state().data_dir.clone();
        spawn_db_result(
            cx,
            async move {
                ReportService::new(sea, data_dir)
                    .update(
                        &id,
                        ReportUpdateInput {
                            status: Some(status),
                            ..Default::default()
                        },
                    )
                    .await?;
                Ok(())
            },
            move |this, cx, _| {
                this.pending_delete = false;
                this.reload(cx);
                if let Some(selected) = this.selected.as_mut() {
                    selected.status = Some(if finalize { "final" } else { "draft" }.into());
                }
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn delete_report(&mut self, cx: &mut Context<Self>) {
        let Some(report) = &self.selected else { return };
        let id = report.id.clone();
        let state = VadaApp::global(cx).state();
        let svc = ReportService::new(state.sea.clone(), state.data_dir.clone());
        spawn_db_result(
            cx,
            async move {
                svc.delete(&id).await?;
                Ok(())
            },
            |this, cx, _| {
                this.selected = None;
                this.content = None;
                this.pending_delete = false;
                this.reload(cx);
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    /// 左侧历史面板
    fn history_panel(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let rows = self.reports.iter().map(|report| {
            let selected = self
                .selected
                .as_ref()
                .map(|s| s.id == report.id)
                .unwrap_or(false);
            let report = report.clone();
            let title = report
                .title
                .clone()
                .unwrap_or_else(|| format!("{} 报告", self.kind.label()));
            div()
                .id(format!("report-item-{}", report.id))
                .flex()
                .flex_col()
                .gap_1()
                .p_2()
                .rounded_md()
                .cursor_pointer()
                .when(selected, |s| s.bg(with_alpha(theme.primary, 0.12)))
                .when(!selected, |s| s.hover(|s| s.bg(theme.muted)))
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .items_center()
                        .justify_between()
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.8125))
                                .font_weight(FontWeight::SEMIBOLD)
                                .child(title),
                        )
                        .child(status_badge(cx, report.status.as_deref())),
                )
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.6875))
                        .text_color(theme.muted_foreground)
                        .child(format!(
                            "{} ~ {}",
                            short_date(&Some(report.period_start.clone())),
                            short_date(&Some(report.period_end.clone()))
                        )),
                )
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.select(report.clone(), cx)
                }))
                .into_any_element()
        });
        card()
            .w(px(320.))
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
                            .font_weight(FontWeight::SEMIBOLD)
                            .child("目录 · Index"),
                    )
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.6875))
                            .text_color(theme.muted_foreground)
                            .child(format!("{} 份", self.reports.len())),
                    ),
            )
            .when(self.reports.is_empty(), |s| {
                s.child(empty_hint("暂无报告"))
            })
            .children(rows)
            .into_any_element()
    }

    /// 右侧预览 / 编辑
    fn viewer(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let Some(report) = &self.selected else {
            return card()
                .flex_1()
                .child(empty_hint("选择一份历史报告开始阅读"))
                .into_any_element();
        };
        let title = report
            .title
            .clone()
            .unwrap_or_else(|| format!("{} 报告", self.kind.label()));
        let status = report.status.as_deref().unwrap_or("draft");
        let is_final = status == "final";
        let header = div()
            .flex()
            .flex_row()
            .items_center()
            .justify_between()
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(1.125))
                            .font_weight(FontWeight::BOLD)
                            .child(title),
                    )
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .items_center()
                            .gap_2()
                            .text_size(gpui_kit::rems(0.6875))
                            .text_color(theme.muted_foreground)
                            .child(status_badge(cx, Some(status)))
                            .child(format!(
                                "{} ~ {}",
                                short_date(&Some(report.period_start.clone())),
                                short_date(&Some(report.period_end.clone()))
                            ))
                            .child(format!("更新 {}", short_date(&report.updated_at))),
                    ),
            )
            .child(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_2()
                    .when(self.editing, |s| {
                        s.child(
                            Button::new("report-save")
                                .primary()
                                .compact()
                                .label("保存")
                                .on_click(cx.listener(|this, _, _, cx| this.save_content(cx))),
                        )
                        .child(
                            Button::new("report-edit-cancel")
                                .secondary()
                                .compact()
                                .label("取消")
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.editing = false;
                                    cx.notify();
                                })),
                        )
                    })
                    .when(!self.editing, |s| {
                        s.child(
                            Button::new("report-edit")
                                .secondary()
                                .compact()
                                .label("编辑")
                                .on_click(cx.listener(|this, _, _, cx| this.begin_edit(cx))),
                        )
                        .child(
                            Button::new("report-toggle-final")
                                .secondary()
                                .compact()
                                .label(if is_final { "恢复草稿" } else { "定稿" })
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.toggle_final(!is_final, cx)
                                })),
                        )
                        .child(if self.pending_delete {
                            Button::new("report-delete-confirm")
                                .danger()
                                .compact()
                                .label("确认删除")
                                .on_click(cx.listener(|this, _, _, cx| this.delete_report(cx)))
                                .into_any_element()
                        } else {
                            Button::new("report-delete-ask")
                                .danger()
                                .compact()
                                .label("删除")
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.pending_delete = true;
                                    cx.notify();
                                }))
                                .into_any_element()
                        })
                    }),
            );

        let body: AnyElement = if self.editing {
            let editor = self.editor.as_ref().unwrap();
            div()
                .flex_1()
                .min_h(px(420.))
                .child(Textarea::new(editor).h_full().w_full())
                .into_any_element()
        } else {
            let content = self.content.clone().unwrap_or_default();
            div()
                .id("report-content")
                .flex()
                .flex_col()
                .flex_1()
                .gap_1()
                .min_h(px(420.))
                .children(content.lines().map(|line| {
                    div()
                        .text_size(gpui_kit::rems(0.875))
                        .child(if line.is_empty() {
                            " ".to_string()
                        } else {
                            line.to_string()
                        })
                }))
                .into_any_element()
        };

        card()
            .flex_1()
            .min_w_0()
            .gap_3()
            .child(header)
            .child(body)
            .into_any_element()
    }
}

impl Render for ReportsPage {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        if !self.loaded {
            self.reload(cx);
        }
        self.ensure_inputs(window, cx);
        if let (Some(editor), Some(pending)) = (self.editor.as_ref(), self.pending_editor_content.take()) {
            editor.update(cx, |state, cx| state.set_value(pending, window, cx));
        }
        let theme = cx.theme().clone();
        let mut children: Vec<AnyElement> = vec![PageHeader::new("报告中心")
            .subtitle(format!("{} · 共 {} 份", self.kind.label(), self.reports.len()))
            .action(
                Button::new("reports-refresh")
                    .secondary()
                    .label("刷新")
                    .on_click(cx.listener(|this, _, _, cx| this.reload(cx))),
            )
            .into_any_element()];
        children.push(
            div()
                .flex()
                .flex_row()
                .flex_wrap()
                .items_center()
                .justify_between()
                .gap_2()
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .gap_2()
                        .children(
                            [
                                ReportKind::Weekly,
                                ReportKind::Monthly,
                                ReportKind::Yearly,
                                ReportKind::Adhoc,
                            ]
                            .into_iter()
                            .map(|kind| {
                                let selected = self.kind == kind;
                                div()
                                    .id(format!("report-kind-{}", kind.label()))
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
                                        this.set_kind(kind, cx)
                                    }))
                                    .child(kind.label())
                            }),
                        ),
                )
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .items_center()
                        .gap_1()
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.75))
                                .text_color(theme.muted_foreground)
                                .child("项目范围："),
                        )
                        .child(scope_chip(cx, None, "全部项目", self.scope.is_none()))
                        .children(self.projects.iter().map(|p| {
                            let id = p.id.clone();
                            scope_chip(
                                cx,
                                Some(id.clone()),
                                &p.name.clone(),
                                self.scope.as_deref() == Some(id.as_str()),
                            )
                        })),
                )
                .into_any_element(),
        );
        children.push(
            div()
                .flex()
                .flex_row()
                .items_center()
                .gap_2()
                .child(
                    Button::new("report-prev")
                        .secondary()
                        .compact()
                        .label("‹")
                        .on_click(cx.listener(|this, _, _, cx| this.shift_period(-1, cx))),
                )
                .child(
                    Button::new("report-today")
                        .secondary()
                        .compact()
                        .label("今天")
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.anchor = today();
                            cx.notify();
                        })),
                )
                .child(
                    Button::new("report-next")
                        .secondary()
                        .compact()
                        .label("›")
                        .on_click(cx.listener(|this, _, _, cx| this.shift_period(1, cx))),
                )
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.8125))
                        .text_color(theme.muted_foreground)
                        .child(self.range_label(cx)),
                )
                .when(self.kind == ReportKind::Adhoc, |s| {
                    s.child(
                        div()
                            .w(px(120.))
                            .child(Input::new(self.start_input.as_ref().unwrap())),
                    )
                    .child("至")
                    .child(
                        div()
                            .w(px(120.))
                            .child(Input::new(self.end_input.as_ref().unwrap())),
                    )
                })
                .child(
                    Button::new("report-generate")
                        .primary()
                        .compact()
                        .label(if self.generating { "生成中…" } else { "模板生成" })
                        .on_click(cx.listener(|this, _, _, cx| {
                            if !this.generating {
                                this.generate(cx);
                            }
                        })),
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
            children.push(
                div()
                    .flex()
                    .flex_row()
                    .gap_4()
                    .flex_1()
                    .min_h_0()
                    .child(self.history_panel(cx))
                    .child(self.viewer(cx))
                    .into_any_element(),
            );
        }
        div().size_full().child(page("reports", children))
    }
}

/// 项目范围标签
fn scope_chip(
    cx: &mut Context<ReportsPage>,
    id: Option<String>,
    label: &str,
    selected: bool,
) -> AnyElement {
    let theme = cx.theme().clone();
    let target = id.clone();
    div()
        .id(format!("report-scope-{}", id.unwrap_or_else(|| "all".into())))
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
        .on_click(cx.listener(move |this, _, _, cx| this.set_scope(target.clone(), cx)))
        .child(label.to_string())
        .into_any_element()
}

/// 状态徽章
fn status_badge(cx: &mut Context<ReportsPage>, status: Option<&str>) -> AnyElement {
    let theme = cx.theme().clone();
    let (label, color) = match status.unwrap_or("draft") {
        "final" => ("已定稿", theme.success),
        "archived" => ("已归档", theme.muted_foreground),
        _ => ("草稿", theme.warning),
    };
    badge(label, color, with_alpha(color, 0.14)).into_any_element()
}

/// 报告聚合 → 模板占位符
fn aggregate_values(agg: &ReportAggregate) -> HashMap<String, Value> {
    let tasks_md = |tasks: &[vada_core::db::models::report::TaskSummary]| {
        if tasks.is_empty() {
            "无".to_string()
        } else {
            tasks
                .iter()
                .map(|t| {
                    format!(
                        "- {}（{} · {}）",
                        t.title,
                        t.project_name.clone().unwrap_or_else(|| "收件箱".into()),
                        t.status
                    )
                })
                .collect::<Vec<_>>()
                .join("\n")
        }
    };
    let projects_md = if agg.projects.is_empty() {
        "无".to_string()
    } else {
        agg.projects
            .iter()
            .map(|p| {
                format!(
                    "- {}：完成 {}/{} · 进度 {:.1}% · 专注 {} 分钟",
                    p.name, p.task_completed, p.task_total, p.progress, p.focus_minutes
                )
            })
            .collect::<Vec<_>>()
            .join("\n")
    };
    let mut values: HashMap<String, Value> = HashMap::new();
    let mut put = |key: &str, value: Value| {
        values.insert(key.to_string(), value);
    };
    put("报告周期", Value::from(agg.report_period.clone()));
    put("周期起", Value::from(agg.period_start.clone()));
    put("周期止", Value::from(agg.period_end.clone()));
    put("报告类型", Value::from(agg.report_type_label.clone()));
    put("生成日期", Value::from(agg.generated_at.clone()));
    put("作者", Value::from(agg.author.clone()));
    put("本周完成任务列表", Value::from(tasks_md(&agg.completed_tasks)));
    put("进行中任务列表", Value::from(tasks_md(&agg.in_progress_tasks)));
    put("新建任务列表", Value::from(tasks_md(&agg.new_tasks)));
    put("逾期任务列表", Value::from(tasks_md(&agg.overdue_tasks)));
    put("下周计划列表", Value::from(tasks_md(&agg.next_plan_tasks)));
    put("本周亮点", Value::from(tasks_md(&agg.completed_tasks)));
    put("遇到的问题", Value::from(tasks_md(&agg.overdue_tasks)));
    put("下周重点", Value::from(tasks_md(&agg.next_plan_tasks)));
    put("需协调事项", Value::from("无"));
    put("总任务数", Value::from(agg.task_total));
    put("完成任务数", Value::from(agg.task_completed));
    put("完成率", Value::from(format!("{:.1}%", agg.completion_rate)));
    put("专注总时长", Value::from(format!("{} 分钟", agg.focus_total_minutes)));
    put("专注次数", Value::from(agg.focus_session_count));
    put(
        "平均专注时长",
        Value::from(format!("{:.1} 分钟", agg.focus_avg_minutes)),
    );
    put("能量均值", Value::from(format!("{:.1}", agg.energy_avg)));
    put(
        "能量最高日",
        Value::from(agg.energy_max_day.clone().unwrap_or_else(|| "无".into())),
    );
    put(
        "能量最低日",
        Value::from(agg.energy_min_day.clone().unwrap_or_else(|| "无".into())),
    );
    put(
        "项目名称",
        Value::from(agg.project.as_ref().map(|p| p.name.clone()).unwrap_or_default()),
    );
    put(
        "项目阶段",
        Value::from(
            agg.project
                .as_ref()
                .and_then(|p| p.phase.clone())
                .unwrap_or_default(),
        ),
    );
    put(
        "项目完成率",
        Value::from(format!(
            "{:.1}",
            agg.project.as_ref().map(|p| p.progress).unwrap_or(0.0)
        )),
    );
    put("项目集", Value::from(projects_md.clone()));
    put("合同金额", Value::from(format!("{:.2}", agg.contract_amount)));
    put("已收款", Value::from(format!("{:.2}", agg.received_amount)));
    put("待收款", Value::from(format!("{:.2}", agg.pending_amount)));
    put("收款率", Value::from(format!("{:.1}%", agg.received_rate)));
    put(
        "收件箱用时",
        Value::from(format!("{} 分钟", agg.inbox_focus_minutes)),
    );
    put(
        "收件箱时间占比",
        Value::from(format!("{:.1}%", agg.inbox_focus_share)),
    );
    put("用时占比", Value::from(projects_md));
    values
}

/// 临时报告默认模板
fn adhoc_template() -> String {
    "# {{报告类型}}（{{周期起}} ~ {{周期止}}）\n\n> 生成日期：{{生成日期}} · 作者：{{作者}}\n\n## 概览\n\n- 总任务数：{{总任务数}}\n- 完成任务数：{{完成任务数}}\n- 完成率：{{完成率}}\n- 专注总时长：{{专注总时长}}（{{专注次数}} 次）\n- 能量均值：{{能量均值}}\n\n## 完成任务\n\n{{本周完成任务列表}}\n\n## 进行中\n\n{{进行中任务列表}}\n\n## 逾期任务\n\n{{逾期任务列表}}\n\n## 项目\n\n{{项目集}}\n\n## 收款\n\n- 合同金额：{{合同金额}}\n- 已收款：{{已收款}}\n- 待收款：{{待收款}}\n- 收款率：{{收款率}}\n"
        .to_string()
}

/// 月份偏移
fn add_months(date: NaiveDate, delta: i32) -> NaiveDate {
    let total = date.year() * 12 + date.month() as i32 - 1 + delta;
    let year = total.div_euclid(12);
    let month = total.rem_euclid(12) as u32 + 1;
    NaiveDate::from_ymd_opt(year, month, 1).unwrap_or(date)
}
