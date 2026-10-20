//! 复盘中心页（GPUI 版 / 2026-10-20，对照 React `routes/Review.tsx`）
//!
//! 日 / 周 / 月 / 年复盘共用一套面板：
//! - 周期导航 + 自动统计（完成任务 / 专注分钟 / 平均能量）
//! - 心情标签、复盘笔记、AI 总结
//! - 保存走 `upsert_by_period`（按 period_key 幂等）
//! - 右侧历史列表（最多 20 条），点击可切换周期

use chrono::{Datelike, Duration, NaiveDate};
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::input::{Textarea, TextareaState};
use gpui_kit::component::theme::ActiveTheme;
use gpui_kit::prelude::*;
use gpui_kit::{
    div, px, AnyElement, Context, Entity, FontWeight, Hsla, IntoElement, Render, Styled, Window,
};
use vada_core::db::models::review::{Review, ReviewFilter, ReviewInput, ReviewStats};
use vada_core::services::review_service::ReviewService;

use super::common::{
    badge, card, empty_hint, page, with_alpha, PageHeader, StatCard,
};
use crate::app_state::{spawn_db_result, VadaApp};
use crate::nav::{ActivePage, Nav};
use crate::util::{clip, parse_date, period_key, period_range, today};

/// 心情标签（value, 中文）
const MOODS: &[(&str, &str)] = &[
    ("great", "极佳"),
    ("good", "良好"),
    ("steady", "平稳"),
    ("tired", "疲惫"),
    ("low", "低迷"),
];

/// 复盘类型
#[derive(Clone, Copy, PartialEq, Eq)]
enum ReviewKind {
    Daily,
    Weekly,
    Monthly,
    Yearly,
}

impl ReviewKind {
    fn label(self) -> &'static str {
        match self {
            ReviewKind::Daily => "日复盘",
            ReviewKind::Weekly => "周复盘",
            ReviewKind::Monthly => "月复盘",
            ReviewKind::Yearly => "年复盘",
        }
    }

    fn value(self) -> &'static str {
        match self {
            ReviewKind::Daily => "daily",
            ReviewKind::Weekly => "weekly",
            ReviewKind::Monthly => "monthly",
            ReviewKind::Yearly => "yearly",
        }
    }

    fn shift(self, anchor: NaiveDate, delta: i32) -> NaiveDate {
        match self {
            ReviewKind::Daily => anchor + Duration::days(delta as i64),
            ReviewKind::Weekly => anchor + Duration::days(7 * delta as i64),
            ReviewKind::Monthly => add_months(anchor, delta),
            ReviewKind::Yearly => add_months(anchor, 12 * delta),
        }
    }
}

/// 复盘中心页面
pub struct ReviewPage {
    kind: ReviewKind,
    anchor: NaiveDate,
    current: Option<Review>,
    stats: ReviewStats,
    list: Vec<Review>,
    mood: Option<String>,
    notes: Option<Entity<TextareaState>>,
    ai_summary: Option<Entity<TextareaState>>,
    pending_notes: Option<String>,
    pending_ai: Option<String>,
    loaded: bool,
    loading: bool,
    saving: bool,
    error: Option<String>,
    pending_delete: bool,
}

impl ReviewPage {
    /// 构建页面并监听导航
    pub fn new(nav: Nav, cx: &mut Context<Self>) -> Self {
        cx.observe(&nav, |this, nav, cx| {
            if nav.read(cx).active == ActivePage::Review {
                this.reload(cx);
            }
        })
        .detach();
        Self {
            kind: ReviewKind::Daily,
            anchor: today(),
            current: None,
            stats: ReviewStats::default(),
            list: Vec::new(),
            mood: None,
            notes: None,
            ai_summary: None,
            pending_notes: None,
            pending_ai: None,
            loaded: false,
            loading: false,
            saving: false,
            error: None,
            pending_delete: false,
        }
    }

    /// 当前周期键
    fn key(&self) -> String {
        period_key(self.kind.value(), self.anchor)
    }

    /// 周期范围标签
    fn range_label(&self) -> String {
        let key = self.key();
        let (start, end) = period_range(self.kind.value(), &key);
        match self.kind {
            ReviewKind::Daily => format!("{} · {}", key, weekday_cn(start)),
            _ => format!(
                "{} · {} ~ {}",
                key,
                start.format("%Y-%m-%d"),
                end.format("%Y-%m-%d")
            ),
        }
    }

    fn ensure_editors(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.notes.is_none() {
            self.notes = Some(cx.new(|cx| {
                TextareaState::new(window, cx).placeholder("记录本周期的工作、感受与反思…")
            }));
        }
        if self.ai_summary.is_none() {
            self.ai_summary = Some(cx.new(|cx| {
                TextareaState::new(window, cx).placeholder("AI 总结（可选）")
            }));
        }
    }

    /// 拉取当前周期记录、统计与历史列表
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        self.loaded = true;
        self.loading = true;
        self.error = None;
        let sea = VadaApp::global(cx).state().sea.clone();
        let kind = self.kind.value().to_string();
        let key = self.key();
        let (start, end) = period_range(self.kind.value(), &key);
        let start = start.format("%Y-%m-%d").to_string();
        let end = end.format("%Y-%m-%d").to_string();
        spawn_db_result(
            cx,
            async move {
                let svc = ReviewService::new(sea);
                let current = svc.get_by_period(&kind, &key).await?;
                let stats = svc.aggregate(&start, &end).await?;
                let list = svc
                    .list(ReviewFilter {
                        review_type: Some(kind),
                        limit: Some(20),
                        ..Default::default()
                    })
                    .await?;
                Ok((current, stats, list))
            },
            |this, cx, (current, stats, list)| {
                this.loading = false;
                this.stats = stats;
                this.list = list;
                this.mood = current
                    .as_ref()
                    .and_then(|r| r.mood.clone())
                    .filter(|m| !m.is_empty());
                this.pending_notes =
                    Some(current.as_ref().and_then(|r| r.notes.clone()).unwrap_or_default());
                this.pending_ai = Some(
                    current
                        .as_ref()
                        .and_then(|r| r.ai_summary.clone())
                        .unwrap_or_default(),
                );
                this.current = current;
                this.pending_delete = false;
                cx.notify();
            },
            |this, cx, err| {
                this.loading = false;
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn set_kind(&mut self, kind: ReviewKind, cx: &mut Context<Self>) {
        self.kind = kind;
        self.reload(cx);
    }

    fn shift(&mut self, delta: i32, cx: &mut Context<Self>) {
        self.anchor = self.kind.shift(self.anchor, delta);
        self.reload(cx);
    }

    /// 保存当前周期复盘（幂等 upsert）
    fn save(&mut self, cx: &mut Context<Self>) {
        let (Some(notes), Some(ai)) = (self.notes.as_ref(), self.ai_summary.as_ref()) else {
            return;
        };
        let notes = notes.read(cx).value().to_string();
        let ai = ai.read(cx).value().to_string();
        let key = self.key();
        let (start, end) = period_range(self.kind.value(), &key);
        let input = ReviewInput {
            review_type: self.kind.value().to_string(),
            period_key: key,
            period_start: start.format("%Y-%m-%d").to_string(),
            period_end: end.format("%Y-%m-%d").to_string(),
            completed_tasks: Some(self.stats.completed_tasks),
            total_minutes: Some(self.stats.total_minutes),
            energy_avg: Some(self.stats.energy_avg),
            mood: self.mood.clone(),
            notes: non_empty(&notes),
            ai_summary: non_empty(&ai),
        };
        let sea = VadaApp::global(cx).state().sea.clone();
        self.saving = true;
        spawn_db_result(
            cx,
            async move {
                ReviewService::new(sea).upsert_by_period(input).await?;
                Ok(())
            },
            |this, cx, _| {
                this.saving = false;
                this.reload(cx);
            },
            |this, cx, err| {
                this.saving = false;
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn delete(&mut self, cx: &mut Context<Self>) {
        let Some(review) = &self.current else { return };
        let id = review.id.clone();
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                ReviewService::new(sea).delete(&id).await?;
                Ok(())
            },
            |this, cx, _| {
                this.pending_delete = false;
                this.reload(cx);
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    /// 点击历史项：切到该周期并重新加载
    fn jump_to(&mut self, review: &Review, cx: &mut Context<Self>) {
        if let Some(date) = parse_date(&review.period_start) {
            self.anchor = date;
        }
        self.reload(cx);
    }

    /// 当前周期编辑面板
    fn editor_panel(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let (Some(notes), Some(ai)) = (self.notes.as_ref(), self.ai_summary.as_ref()) else {
            return div().into_any_element();
        };
        let exists = self.current.is_some();
        let updated = self
            .current
            .as_ref()
            .and_then(|r| r.updated_at.clone())
            .map(|s| format!("最后保存 {}", s.get(0..16).unwrap_or(&s).replace('T', " ")))
            .unwrap_or_else(|| "本周期尚未保存".to_string());

        let stat_row = div()
            .flex()
            .flex_row()
            .gap_2()
            .child(
                div().flex_1().child(StatCard::new(
                    "完成任务",
                    format!("{}", self.stats.completed_tasks),
                    theme.success,
                )),
            )
            .child(
                div().flex_1().child(StatCard::new(
                    "专注分钟",
                    format!("{}", self.stats.total_minutes),
                    theme.info,
                )),
            )
            .child(
                div().flex_1().child(StatCard::new(
                    "平均能量",
                    format!("{:.1}", self.stats.energy_avg),
                    theme.warning,
                )),
            );

        let mood_row = div()
            .flex()
            .flex_row()
            .flex_wrap()
            .items_center()
            .gap_2()
            .child(
                div()
                    .text_size(gpui_kit::rems(0.8125))
                    .text_color(theme.muted_foreground)
                    .child("心情"),
            )
            .children(MOODS.iter().map(|(value, label)| {
                let selected = self.mood.as_deref() == Some(*value);
                mood_chip(cx, value, label, mood_color(&theme, value), selected)
            }))
            .child(
                Button::new("review-mood-clear")
                    .ghost()
                    .compact()
                    .label("清除")
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.mood = None;
                        cx.notify();
                    })),
            );

        let actions = div()
            .flex()
            .flex_row()
            .items_center()
            .justify_between()
            .child(
                div()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.muted_foreground)
                    .child(updated),
            )
            .child(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_2()
                    .child(
                        Button::new("review-save")
                            .primary()
                            .label(if self.saving { "保存中…" } else { "保存复盘" })
                            .on_click(cx.listener(|this, _, _, cx| {
                                if !this.saving {
                                    this.save(cx);
                                }
                            })),
                    )
                    .when(exists, |s| {
                        if self.pending_delete {
                            s.child(
                                Button::new("review-delete-confirm")
                                    .danger()
                                    .compact()
                                    .label("确认删除")
                                    .on_click(cx.listener(|this, _, _, cx| this.delete(cx))),
                            )
                            .child(
                                Button::new("review-delete-cancel")
                                    .secondary()
                                    .compact()
                                    .label("取消")
                                    .on_click(cx.listener(|this, _, _, cx| {
                                        this.pending_delete = false;
                                        cx.notify();
                                    })),
                            )
                        } else {
                            s.child(
                                Button::new("review-delete-ask")
                                    .danger()
                                    .compact()
                                    .label("删除")
                                    .on_click(cx.listener(|this, _, _, cx| {
                                        this.pending_delete = true;
                                        cx.notify();
                                    })),
                            )
                        }
                    }),
            );

        card()
            .flex_1()
            .min_w_0()
            .gap_3()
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
                                    .text_size(gpui_kit::rems(0.9375))
                                    .font_weight(FontWeight::SEMIBOLD)
                                    .child(format!("{} · 当前周期", self.kind.label())),
                            )
                            .child(if exists {
                                badge(
                                    "已记录",
                                    theme.success,
                                    with_alpha(theme.success, 0.14),
                                )
                                .into_any_element()
                            } else {
                                badge(
                                    "未记录",
                                    theme.muted_foreground,
                                    with_alpha(theme.muted_foreground, 0.14),
                                )
                                .into_any_element()
                            }),
                    )
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(theme.muted_foreground)
                            .child(self.range_label()),
                    ),
            )
            .child(stat_row)
            .child(mood_row)
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.8125))
                            .font_weight(FontWeight::SEMIBOLD)
                            .child("复盘笔记"),
                    )
                    .child(Textarea::new(notes).h(px(220.)).w_full()),
            )
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.8125))
                            .font_weight(FontWeight::SEMIBOLD)
                            .child("AI 总结"),
                    )
                    .child(Textarea::new(ai).h(px(100.)).w_full()),
            )
            .child(actions)
            .into_any_element()
    }

    /// 右侧历史列表
    fn history_panel(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let current_key = self.key();
        let rows = self.list.iter().map(|review| {
            let is_current = review.period_key == current_key;
            let review = review.clone();
            let jump = review.clone();
            let mood = review
                .mood
                .as_deref()
                .map(mood_label)
                .unwrap_or_default();
            let notes = review
                .notes
                .as_deref()
                .map(|n| clip(&n.replace('\n', " "), 28))
                .unwrap_or_default();
            div()
                .id(format!("review-history-{}", review.id))
                .flex()
                .flex_col()
                .gap_1()
                .p_2()
                .rounded_md()
                .cursor_pointer()
                .border_1()
                .when(is_current, |s| {
                    s.border_color(with_alpha(theme.primary, 0.5))
                        .bg(with_alpha(theme.primary, 0.08))
                })
                .when(!is_current, |s| {
                    s.border_color(theme.border)
                        .hover(|s| s.bg(theme.muted))
                })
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
                                .child(review.period_key.clone()),
                        )
                        .when(!mood.is_empty(), |s| {
                            s.child(
                                div()
                                    .text_size(gpui_kit::rems(0.6875))
                                    .text_color(theme.muted_foreground)
                                    .child(mood),
                            )
                        }),
                )
                .when(!notes.is_empty(), |s| {
                    s.child(
                        div()
                            .text_size(gpui_kit::rems(0.6875))
                            .text_color(theme.muted_foreground)
                            .child(notes),
                    )
                })
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.625))
                        .text_color(theme.muted_foreground)
                        .child(review.period_start.clone()),
                )
                .on_click(cx.listener(move |this, _, _, cx| this.jump_to(&jump, cx)))
                .into_any_element()
        });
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
                            .font_weight(FontWeight::SEMIBOLD)
                            .child(format!("历史{}", self.kind.label())),
                    )
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.6875))
                            .text_color(theme.muted_foreground)
                            .child(format!("{} 条", self.list.len())),
                    ),
            )
            .when(self.list.is_empty(), |s| {
                s.child(empty_hint("尚无复盘记录，从当前周期开始吧"))
            })
            .children(rows)
            .into_any_element()
    }
}

impl Render for ReviewPage {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        self.ensure_editors(window, cx);
        if !self.loaded {
            self.reload(cx);
        }
        if let (Some(editor), Some(pending)) = (self.notes.as_ref(), self.pending_notes.take()) {
            editor.update(cx, |state, cx| state.set_value(pending, window, cx));
        }
        if let (Some(editor), Some(pending)) =
            (self.ai_summary.as_ref(), self.pending_ai.take())
        {
            editor.update(cx, |state, cx| state.set_value(pending, window, cx));
        }

        let theme = cx.theme().clone();
        let mut children: Vec<AnyElement> = vec![PageHeader::new("复盘中心")
            .subtitle("日 / 周 / 月 / 年复盘，自动汇总周期数据")
            .action(
                Button::new("review-refresh")
                    .secondary()
                    .label("刷新")
                    .on_click(cx.listener(|this, _, _, cx| this.reload(cx))),
            )
            .into_any_element()];

        children.push(
            div()
                .flex()
                .flex_row()
                .gap_2()
                .children(
                    [
                        ReviewKind::Daily,
                        ReviewKind::Weekly,
                        ReviewKind::Monthly,
                        ReviewKind::Yearly,
                    ]
                    .into_iter()
                    .map(|kind| {
                        let selected = self.kind == kind;
                        let kind_enum = kind;
                        div()
                            .id(format!("review-tab-{}", kind.value()))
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
                                this.set_kind(kind_enum, cx)
                            }))
                            .child(kind.label())
                    }),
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
                    Button::new("review-prev")
                        .secondary()
                        .compact()
                        .label("‹")
                        .on_click(cx.listener(|this, _, _, cx| this.shift(-1, cx))),
                )
                .child(
                    Button::new("review-today")
                        .secondary()
                        .compact()
                        .label("今天")
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.anchor = today();
                            this.reload(cx);
                        })),
                )
                .child(
                    Button::new("review-next")
                        .secondary()
                        .compact()
                        .label("›")
                        .on_click(cx.listener(|this, _, _, cx| this.shift(1, cx))),
                )
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.8125))
                        .text_color(theme.muted_foreground)
                        .child(self.range_label()),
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

        children.push(
            div()
                .flex()
                .flex_row()
                .items_start()
                .gap_4()
                .child(self.editor_panel(cx))
                .child(self.history_panel(cx))
                .into_any_element(),
        );

        div().size_full().child(page("review", children))
    }
}

/// 心情标签
fn mood_chip(
    cx: &mut Context<ReviewPage>,
    value: &'static str,
    label: &'static str,
    color: Hsla,
    selected: bool,
) -> AnyElement {
    let theme = cx.theme().clone();
    div()
        .id(format!("review-mood-{value}"))
        .px_2p5()
        .py_1()
        .rounded_full()
        .cursor_pointer()
        .text_size(gpui_kit::rems(0.75))
        .when(selected, |s| {
            s.bg(with_alpha(color, 0.18))
                .border_1()
                .border_color(color)
                .text_color(color)
        })
        .when(!selected, |s| {
            s.border_1()
                .border_color(theme.border)
                .text_color(theme.muted_foreground)
                .hover(|s| s.bg(theme.muted))
        })
        .on_click(cx.listener(move |this, _, _, cx| {
            this.mood = if selected {
                None
            } else {
                Some(value.to_string())
            };
            cx.notify();
        }))
        .child(label)
        .into_any_element()
}

fn mood_color(theme: &gpui_kit::component::theme::ThemeColor, mood: &str) -> Hsla {
    match mood {
        "great" | "good" => theme.success,
        "steady" => theme.info,
        "tired" => theme.warning,
        _ => theme.danger,
    }
}

fn mood_label(value: &str) -> String {
    MOODS
        .iter()
        .find(|(v, _)| *v == value)
        .map(|(_, label)| (*label).to_string())
        .unwrap_or_else(|| value.to_string())
}

fn non_empty(text: &str) -> Option<String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(text.to_string())
    }
}

fn weekday_cn(date: NaiveDate) -> &'static str {
    match date.weekday().num_days_from_monday() {
        0 => "周一",
        1 => "周二",
        2 => "周三",
        3 => "周四",
        4 => "周五",
        5 => "周六",
        _ => "周日",
    }
}

/// 月份偏移
fn add_months(date: NaiveDate, delta: i32) -> NaiveDate {
    let total = date.year() * 12 + date.month() as i32 - 1 + delta;
    let year = total.div_euclid(12);
    let month = total.rem_euclid(12) as u32 + 1;
    NaiveDate::from_ymd_opt(year, month, 1).unwrap_or(date)
}
