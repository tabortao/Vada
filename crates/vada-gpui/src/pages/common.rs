//! 页面共享 UI 构件（GPUI 版 / 2026-10-20）
//!
//! 提取各页面重复的布局模式：页面容器（滚动）/ 标题栏 / 统计卡片 /
//! 通用卡片 / 空状态 / 加载态。避免复制粘贴（铁律）。

use gpui_kit::component::scroll::ScrollableElement;
use gpui_kit::component::theme::ActiveTheme;
use gpui_kit::prelude::{FluentBuilder, InteractiveElement};
use gpui_kit::{
    div, px, AnyElement, App, Div, FontWeight, Hsla, IntoElement, ParentElement, RenderOnce,
    Styled, Window,
};

/// 页面主体容器：主内容区统一入口（垂直滚动 + padding）
pub fn page(id: &'static str, children: Vec<AnyElement>) -> ScrollableT {
    div()
        .id(id)
        .flex()
        .flex_col()
        .size_full()
        .p_6()
        .gap_4()
        .overflow_y_scrollbar()
        .children(children)
}

/// Scrollable 包装类型别名（调用方无需关心泛型细节）
pub type ScrollableT = gpui_kit::component::scroll::Scrollable<gpui_kit::Stateful<Div>>;

/// 页面头部：标题（+副标题）+ 右侧操作区
#[derive(IntoElement)]
pub struct PageHeader {
    title: String,
    subtitle: Option<String>,
    actions: Vec<AnyElement>,
}

impl PageHeader {
    /// 构建头部（标题必填）
    pub fn new(title: impl Into<String>) -> Self {
        Self {
            title: title.into(),
            subtitle: None,
            actions: Vec::new(),
        }
    }

    /// 副标题（标题下方灰字）
    pub fn subtitle(mut self, subtitle: impl Into<String>) -> Self {
        self.subtitle = Some(subtitle.into());
        self
    }

    /// 追加右侧操作区元素（按钮等）
    pub fn action(mut self, action: impl Into<AnyElement>) -> Self {
        self.actions.push(action.into());
        self
    }
}

impl RenderOnce for PageHeader {
    fn render(self, _window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = cx.theme();
        div()
            .flex()
            .flex_none()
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
                            .text_size(gpui_kit::rems(1.375))
                            .font_weight(FontWeight::BOLD)
                            .child(self.title.clone()),
                    )
                    .when_some(self.subtitle, |this, subtitle| {
                        this.child(
                            div()
                                .text_size(gpui_kit::rems(0.8125))
                                .text_color(theme.muted_foreground)
                                .child(subtitle),
                        )
                    }),
            )
            .child(div().flex().flex_row().gap_2().children(self.actions))
    }
}

/// 统计卡片（仪表盘 / 报告统计等）
#[derive(IntoElement)]
pub struct StatCard {
    label: String,
    value: String,
    /// 数值强调色
    color: Hsla,
    /// 附加说明（如「+3 今日」）
    note: Option<String>,
}

impl StatCard {
    pub fn new(label: impl Into<String>, value: impl Into<String>, color: Hsla) -> Self {
        Self {
            label: label.into(),
            value: value.into(),
            color,
            note: None,
        }
    }

    /// 附加说明（卡片底部灰字）
    #[allow(dead_code)]
    pub fn note(mut self, note: impl Into<String>) -> Self {
        self.note = Some(note.into());
        self
    }
}

impl RenderOnce for StatCard {
    fn render(self, _window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = cx.theme();
        card().child(
            div()
                .flex()
                .flex_col()
                .gap_1()
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.8125))
                        .text_color(theme.muted_foreground)
                        .child(self.label.clone()),
                )
                .child(
                    div()
                        .text_size(gpui_kit::rems(1.625))
                        .font_weight(FontWeight::BOLD)
                        .text_color(self.color)
                        .child(self.value.clone()),
                )
                .when_some(self.note, |this, note| {
                    this.child(
                        div()
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(theme.muted_foreground)
                            .child(note),
                    )
                }),
        )
    }
}

/// 通用卡片容器（圆角 + 主题背景 + 边框）
pub fn card() -> Div {
    div()
        .flex()
        .flex_col()
        .gap_2()
        .rounded_lg()
        .p_4()
        .border_1()
}

/// 空状态提示（列表无数据时）
pub fn empty_hint(text: impl Into<String>) -> Div {
    div()
        .flex()
        .flex_col()
        .flex_1()
        .items_center()
        .justify_center()
        .py_16()
        .child(
            div()
                .text_size(gpui_kit::rems(0.9375))
                .child(text.into()),
        )
}

/// 加载态提示（数据未返回时）
pub fn loading_hint() -> Div {
    div()
        .flex()
        .flex_1()
        .items_center()
        .justify_center()
        .py_16()
        .child(div().child("加载中…"))
}

/// 通用小标签（状态徽章等）：给定前景/背景色
pub fn badge(text: impl Into<String>, fg: Hsla, bg: Hsla) -> Div {
    div()
        .flex()
        .flex_none()
        .px_2()
        .py_0p5()
        .rounded_md()
        .text_size(gpui_kit::rems(0.75))
        .text_color(fg)
        .bg(bg)
        .child(text.into())
}

/// 时间显示辅助：ISO 字符串 →「MM-DD」短日期（None → "-"）
pub fn short_date(iso: &Option<String>) -> String {
    iso.as_deref()
        .and_then(|s| s.get(5..10))
        .map(|s| s.replace('-', "/"))
        .unwrap_or_else(|| "-".to_string())
}

/// 主题色辅助：透明度混合（基于前景色）
pub fn with_alpha(color: Hsla, alpha: f32) -> Hsla {
    Hsla {
        h: color.h,
        s: color.s,
        l: color.l,
        a: alpha,
    }
}

/// 解析 `#RRGGBB` 颜色为 RGB 整数（用于项目 / 状态自定义色）
pub fn parse_hex_color(s: &str) -> Option<u32> {
    let hex = s.trim().trim_start_matches('#');
    if hex.len() != 6 {
        return None;
    }
    u32::from_str_radix(hex, 16).ok()
}

/// 进度条（0.0-1.0）：`color` 为填充色，`track` 为底色
pub fn progress_bar(rate: f64, color: Hsla, track: Hsla) -> Div {
    let pct = rate.clamp(0.0, 1.0) as f32;
    div()
        .flex_none()
        .h_1p5()
        .rounded_full()
        .bg(track)
        .overflow_hidden()
        .child(
            div()
                .h_full()
                .w(gpui_kit::DefiniteLength::Fraction(pct))
                .rounded_full()
                .bg(color),
        )
}

/// 弹层遮罩（页面内 modal 用）：绝对定位铺满父容器
pub fn overlay_mask() -> Div {    div()
        .absolute()
        .top_0()
        .left_0()
        .w_full()
        .h_full()
        .flex()
        .items_center()
        .justify_center()
        .bg(Hsla {
            h: 0.,
            s: 0.,
            l: 0.,
            a: 0.35,
        })
}

/// 表单字段（显式传主题色版本）
pub fn form_field_styled(label: &str, color: Hsla, input: impl IntoElement) -> Div {
    div()
        .flex()
        .flex_col()
        .gap_1()
        .child(
            div()
                .text_size(gpui_kit::rems(0.75))
                .text_color(color)
                .child(label.to_string()),
        )
        .child(input)
}

/// 弹层卡片外壳（宽度固定，内容区可滚动）
#[derive(IntoElement)]
pub struct ModalCard {
    title: String,
    width: f32,
    body: Vec<AnyElement>,
    footer: Vec<AnyElement>,
    scroll_id: &'static str,
}

impl ModalCard {
    pub fn new(title: impl Into<String>, scroll_id: &'static str) -> Self {
        Self {
            title: title.into(),
            width: 560.,
            body: Vec::new(),
            footer: Vec::new(),
            scroll_id,
        }
    }

    #[allow(dead_code)]
    pub fn width(mut self, width: f32) -> Self {
        self.width = width;
        self
    }

    pub fn child(mut self, child: impl IntoElement) -> Self {
        self.body.push(child.into_any_element());
        self
    }

    pub fn footer(mut self, child: impl IntoElement) -> Self {
        self.footer.push(child.into_any_element());
        self
    }
}

impl RenderOnce for ModalCard {
    fn render(self, _window: &mut Window, cx: &mut App) -> impl IntoElement {
        use gpui_kit::component::theme::ActiveTheme;
        use gpui_kit::prelude::InteractiveElement;
        let theme = cx.theme().clone();
        div()
            .flex()
            .flex_col()
            .w(px(self.width))
            .max_h(gpui_kit::relative(0.88))
            .rounded_lg()
            .border_1()
            .border_color(theme.border)
            .bg(theme.popover)
            .text_color(theme.popover_foreground)
            .child(
                div()
                    .flex_none()
                    .px_5()
                    .py_3()
                    .border_b_1()
                    .border_color(theme.border)
                    .text_size(gpui_kit::rems(1.0))
                    .font_weight(gpui_kit::FontWeight::SEMIBOLD)
                    .child(self.title),
            )
            .child(
                div()
                    .id(self.scroll_id)
                    .flex()
                    .flex_col()
                    .gap_3()
                    .p_5()
                    .overflow_y_scrollbar()
                    .children(self.body),
            )
            .child(
                div()
                    .flex_none()
                    .flex()
                    .flex_row()
                    .justify_end()
                    .gap_2()
                    .px_5()
                    .py_3()
                    .border_t_1()
                    .border_color(theme.border)
                    .children(self.footer),
            )
    }
}
