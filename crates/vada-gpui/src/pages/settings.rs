//! 设置页（GPUI 版 / 2026-10-20，对照 React `routes/Settings.tsx` 及各 Section）
//!
//! 左侧分类 + 右侧配置卡片。所有修改直写 `SettingsService`（整份 Settings 更新），
//! 主题 / 主色实时应用到 GPUI 全局 Theme；任务状态走 `TaskStatusService`；
//! 数据页支持一键备份（整目录 ZIP，写入 `last_backups` 历史）。

use std::path::PathBuf;

use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::scroll::ScrollableElement;
use gpui_kit::component::switch::Switch;
use gpui_kit::component::theme::{ActiveTheme, Theme, ThemeColor, ThemeMode};
use gpui_kit::prelude::*;
use gpui_kit::{
    div, px, AnyElement, App, Context, Div, Entity, FontWeight, Hsla, IntoElement, Render,
    Stateful, Styled, Window,
};
use vada_core::backup::zipper::create_backup;
use vada_core::db::models::settings::{AiProvider, BackupHistoryEntry, Settings};
use vada_core::db::models::task_status::{TaskStatus, TaskStatusInput};
use vada_core::services::settings_service::SettingsService;
use vada_core::services::task_status_service::TaskStatusService;

use super::common::{
    badge, card, parse_hex_color, with_alpha, PageHeader,
};
use crate::app_state::{spawn_db_result, VadaApp};
use crate::nav::{ActivePage, Nav};

/// 设置分类
#[derive(Clone, Copy, PartialEq, Eq)]
enum Category {
    General,
    Data,
    Ai,
    Status,
    Focus,
    Hotkey,
    Notification,
    Appearance,
    Api,
    Mcp,
    About,
}

impl Category {
    const ALL: [Category; 11] = [
        Category::General,
        Category::Data,
        Category::Ai,
        Category::Status,
        Category::Focus,
        Category::Hotkey,
        Category::Notification,
        Category::Appearance,
        Category::Api,
        Category::Mcp,
        Category::About,
    ];

    fn label(self) -> &'static str {
        match self {
            Category::General => "通用",
            Category::Data => "数据与备份",
            Category::Ai => "AI 配置",
            Category::Status => "任务状态",
            Category::Focus => "专注计时",
            Category::Hotkey => "快捷键",
            Category::Notification => "通知",
            Category::Appearance => "外观",
            Category::Api => "API 接入",
            Category::Mcp => "MCP 工具",
            Category::About => "关于",
        }
    }

    fn key(self) -> &'static str {
        match self {
            Category::General => "general",
            Category::Data => "data",
            Category::Ai => "ai",
            Category::Status => "status",
            Category::Focus => "focus",
            Category::Hotkey => "hotkey",
            Category::Notification => "notification",
            Category::Appearance => "appearance",
            Category::Api => "api",
            Category::Mcp => "mcp",
            Category::About => "about",
        }
    }
}

/// 设置页
pub struct SettingsPage {
    category: Category,
    settings: Option<Settings>,
    statuses: Vec<TaskStatus>,
    loaded: bool,
    saving: bool,
    backing_up: bool,
    error: Option<String>,
    notice: Option<String>,
    port: Option<Entity<InputState>>,
    quick_add: Option<Entity<InputState>>,
    show_window: Option<Entity<InputState>>,
    accent: Option<Entity<InputState>>,
    ai_name: Option<Entity<InputState>>,
    ai_base: Option<Entity<InputState>>,
    ai_model: Option<Entity<InputState>>,
    ai_key: Option<Entity<InputState>>,
    status_label: Option<Entity<InputState>>,
    status_value: Option<Entity<InputState>>,
    status_color: Option<Entity<InputState>>,
    pending_port: Option<String>,
    pending_quick: Option<String>,
    pending_show: Option<String>,
    pending_accent: Option<String>,
    pending_provider: Option<(String, String, String, String)>,
    pending_status: Option<(String, String, String)>,
    provider_form: bool,
    editing_provider: Option<usize>,
    status_form: bool,
    editing_status: Option<String>,
    pending_status_delete: Option<String>,
}

impl SettingsPage {
    /// 构建页面并监听导航
    pub fn new(nav: Nav, cx: &mut Context<Self>) -> Self {
        cx.observe(&nav, |this, nav, cx| {
            if nav.read(cx).active == ActivePage::Settings {
                this.reload(cx);
            }
        })
        .detach();
        Self {
            category: Category::General,
            settings: None,
            statuses: Vec::new(),
            loaded: false,
            saving: false,
            backing_up: false,
            error: None,
            notice: None,
            port: None,
            quick_add: None,
            show_window: None,
            accent: None,
            ai_name: None,
            ai_base: None,
            ai_model: None,
            ai_key: None,
            status_label: None,
            status_value: None,
            status_color: None,
            pending_port: None,
            pending_quick: None,
            pending_show: None,
            pending_accent: None,
            pending_provider: None,
            pending_status: None,
            provider_form: false,
            editing_provider: None,
            status_form: false,
            editing_status: None,
            pending_status_delete: None,
        }
    }

    fn ensure_inputs(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.port.is_none() {
            self.port = Some(cx.new(|cx| {
                InputState::new(window, cx)
                    .default_value("1421")
                    .placeholder("1421")
            }));
        }
        if self.quick_add.is_none() {
            self.quick_add = Some(cx.new(|cx| {
                InputState::new(window, cx)
                    .default_value("Alt+F")
                    .placeholder("Alt+F")
            }));
        }
        if self.show_window.is_none() {
            self.show_window = Some(cx.new(|cx| {
                InputState::new(window, cx)
                    .default_value("Alt+V")
                    .placeholder("Alt+V")
            }));
        }
        if self.accent.is_none() {
            self.accent = Some(cx.new(|cx| {
                InputState::new(window, cx)
                    .default_value("#5B5BD6")
                    .placeholder("#5B5BD6")
            }));
        }
        if self.ai_name.is_none() {
            self.ai_name = Some(cx.new(|cx| {
                InputState::new(window, cx).placeholder("供应商名称")
            }));
        }
        if self.ai_base.is_none() {
            self.ai_base = Some(cx.new(|cx| {
                InputState::new(window, cx).placeholder("https://api.example.com/v1")
            }));
        }
        if self.ai_model.is_none() {
            self.ai_model = Some(cx.new(|cx| {
                InputState::new(window, cx).placeholder("模型名，如 gpt-4o")
            }));
        }
        if self.ai_key.is_none() {
            self.ai_key = Some(cx.new(|cx| {
                InputState::new(window, cx).placeholder("API Key")
            }));
        }
        if self.status_label.is_none() {
            self.status_label = Some(cx.new(|cx| {
                InputState::new(window, cx).placeholder("显示名，如 等待中")
            }));
        }
        if self.status_value.is_none() {
            self.status_value = Some(cx.new(|cx| {
                InputState::new(window, cx).placeholder("标识，如 waiting")
            }));
        }
        if self.status_color.is_none() {
            self.status_color = Some(cx.new(|cx| {
                InputState::new(window, cx)
                    .default_value("#5B5BD6")
                    .placeholder("#5B5BD6")
            }));
        }
    }

    /// 拉取设置与任务状态
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        self.loaded = true;
        self.error = None;
        let state = VadaApp::global(cx).state();
        let sea = state.sea.clone();
        let data_dir = state.data_dir.clone();
        spawn_db_result(
            cx,
            async move {
                let settings = SettingsService::new(sea.clone(), data_dir).get().await?;
                let statuses = TaskStatusService::new(sea).list().await?;
                Ok((settings, statuses))
            },
            |this, cx, (settings, statuses)| {
                this.pending_port = Some(settings.api.port.to_string());
                this.pending_quick =
                    Some(settings.quick_add_hotkey.clone().unwrap_or_default());
                this.pending_show = Some(
                    settings
                        .show_window_hotkey
                        .clone()
                        .unwrap_or_default(),
                );
                this.pending_accent = Some(settings.accent_color.clone());
                this.settings = Some(settings);
                this.statuses = statuses;
                this.notice = None;
                cx.notify();
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn reload_statuses(&mut self, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move { TaskStatusService::new(sea).list().await },
            |this, cx, statuses| {
                this.statuses = statuses;
                cx.notify();
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    /// 整份设置写回（失败回显）
    fn update_settings(&mut self, cx: &mut Context<Self>, next: Settings) {
        let state = VadaApp::global(cx).state();
        let svc = SettingsService::new(state.sea.clone(), state.data_dir.clone());
        self.settings = Some(next.clone());
        self.saving = true;
        self.error = None;
        spawn_db_result(
            cx,
            async move { svc.update(next).await },
            |this, cx, saved| {
                this.settings = Some(saved);
                this.saving = false;
                this.notice = Some("设置已保存".into());
                cx.notify();
            },
            |this, cx, err| {
                this.saving = false;
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn mutate(&mut self, cx: &mut Context<Self>, change: impl FnOnce(&mut Settings)) {
        let Some(mut settings) = self.settings.clone() else {
            return;
        };
        change(&mut settings);
        self.update_settings(cx, settings);
    }

    fn set_theme(&mut self, theme: &str, window: &mut Window, cx: &mut Context<Self>) {
        let mode: ThemeMode = match theme {
            "light" => ThemeMode::Light,
            "dark" => ThemeMode::Dark,
            _ => window.appearance().into(),
        };
        Theme::change(mode, Some(window), cx);
        if let Some(accent) = self.settings.as_ref().map(|s| s.accent_color.clone()) {
            apply_accent(cx, &accent);
        }
        self.mutate(cx, move |s| s.theme = theme.to_string());
    }

    fn set_accent(&mut self, hex: String, cx: &mut Context<Self>) {
        if parse_hex_color(&hex).is_none() {
            self.error = Some("主色需为 #RRGGBB 格式".into());
            cx.notify();
            return;
        }
        apply_accent(cx, &hex);
        self.mutate(cx, move |s| s.accent_color = hex);
    }

    fn apply_custom_accent(&mut self, cx: &mut Context<Self>) {
        let Some(input) = self.accent.as_ref() else { return };
        let hex = input.read(cx).value().trim().to_string();
        self.set_accent(hex, cx);
    }

    fn save_hotkeys(&mut self, cx: &mut Context<Self>) {
        let (Some(quick), Some(show)) = (self.quick_add.as_ref(), self.show_window.as_ref())
        else {
            return;
        };
        let quick = optional_text(quick.read(cx).value().as_ref());
        let show = optional_text(show.read(cx).value().as_ref());
        self.mutate(cx, move |s| {
            s.quick_add_hotkey = quick;
            s.show_window_hotkey = show;
        });
    }

    fn save_port(&mut self, cx: &mut Context<Self>) {
        let Some(input) = self.port.as_ref() else { return };
        let raw = input.read(cx).value().trim().to_string();
        match raw.parse::<u16>() {
            Ok(port) if port > 0 => self.mutate(cx, move |s| s.api.port = port),
            _ => {
                self.error = Some("端口需为 1-65535 的整数".into());
                cx.notify();
            }
        }
    }

    fn run_backup(&mut self, cx: &mut Context<Self>) {
        let Some(settings) = self.settings.clone() else {
            return;
        };
        let state = VadaApp::global(cx).state();
        let data_dir = state.data_dir.clone();
        let backup_dir = settings
            .backup_dir
            .as_deref()
            .filter(|d| !d.is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| data_dir.join("backups"));
        let svc = SettingsService::new(state.sea.clone(), data_dir.clone());
        self.backing_up = true;
        self.error = None;
        spawn_db_result(
            cx,
            async move {
                let result =
                    create_backup(&data_dir, &backup_dir, &time::OffsetDateTime::now_utc())?;
                let file_name = std::path::Path::new(&result.zip_path)
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_else(|| "backup.zip".into());
                let entry = BackupHistoryEntry {
                    path: result.zip_path.clone(),
                    file_name,
                    size_bytes: result.total_bytes,
                    created_at: chrono::Local::now().to_rfc3339(),
                    total_files: result.total_files,
                };
                svc.record_backup_history(entry).await
            },
            |this, cx, saved| {
                this.settings = Some(saved);
                this.backing_up = false;
                this.notice = Some("备份完成".into());
                cx.notify();
            },
            |this, cx, err| {
                this.backing_up = false;
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn toggle_autostart(&mut self, enabled: bool, cx: &mut Context<Self>) {
        match sync_autostart(enabled) {
            Ok(()) => self.mutate(cx, move |s| s.autostart_enabled = enabled),
            Err(err) => {
                self.error = Some(err);
                cx.notify();
            }
        }
    }

    // === AI 供应商 ===

    fn begin_provider_new(&mut self, cx: &mut Context<Self>) {
        self.provider_form = true;
        self.editing_provider = None;
        self.pending_provider = Some((String::new(), String::new(), String::new(), String::new()));
        cx.notify();
    }

    fn begin_provider_edit(&mut self, index: usize, cx: &mut Context<Self>) {
        let Some(provider) = self
            .settings
            .as_ref()
            .and_then(|s| s.ai_providers.get(index))
            .cloned()
        else {
            return;
        };
        self.provider_form = true;
        self.editing_provider = Some(index);
        self.pending_provider = Some((
            provider.name,
            provider.base_url,
            provider.model,
            provider.api_key,
        ));
        cx.notify();
    }

    fn save_provider(&mut self, cx: &mut Context<Self>) {
        let (Some(name), Some(base), Some(model), Some(key)) = (
            self.ai_name.as_ref(),
            self.ai_base.as_ref(),
            self.ai_model.as_ref(),
            self.ai_key.as_ref(),
        ) else {
            return;
        };
        let name = name.read(cx).value().trim().to_string();
        let base = base.read(cx).value().trim().to_string();
        let model = model.read(cx).value().trim().to_string();
        let key = key.read(cx).value().trim().to_string();
        if name.is_empty() {
            self.error = Some("供应商名称不能为空".into());
            cx.notify();
            return;
        }
        let editing = self.editing_provider;
        let old_name = editing
            .and_then(|i| self.settings.as_ref()?.ai_providers.get(i))
            .map(|p| p.name.clone());
        self.mutate(cx, move |s| {
            if let Some(i) = editing {
                if let Some(p) = s.ai_providers.get_mut(i) {
                    p.name = name.clone();
                    p.base_url = base.clone();
                    p.model = model.clone();
                    p.api_key = key.clone();
                }
                if old_name.as_deref() == s.active_ai.as_deref() {
                    s.active_ai = Some(name.clone());
                }
            } else {
                s.ai_providers.push(AiProvider {
                    name: name.clone(),
                    base_url: base,
                    model,
                    api_key: key,
                    enabled: true,
                });
                if s.active_ai.is_none() {
                    s.active_ai = Some(name);
                }
            }
        });
        self.provider_form = false;
        self.editing_provider = None;
    }

    fn set_provider_enabled(&mut self, index: usize, enabled: bool, cx: &mut Context<Self>) {
        self.mutate(cx, move |s| {
            if let Some(p) = s.ai_providers.get_mut(index) {
                p.enabled = enabled;
            }
        });
    }

    fn set_active_provider(&mut self, name: String, cx: &mut Context<Self>) {
        self.mutate(cx, move |s| s.active_ai = Some(name));
    }

    fn delete_provider(&mut self, index: usize, cx: &mut Context<Self>) {
        self.mutate(cx, move |s| {
            if index < s.ai_providers.len() {
                let removed = s.ai_providers.remove(index);
                if s.active_ai.as_deref() == Some(removed.name.as_str()) {
                    s.active_ai = s.ai_providers.first().map(|p| p.name.clone());
                }
            }
        });
    }

    // === 任务状态 ===

    fn begin_status_new(&mut self, cx: &mut Context<Self>) {
        self.status_form = true;
        self.editing_status = None;
        self.pending_status = Some((
            String::new(),
            String::new(),
            "#5B5BD6".to_string(),
        ));
        cx.notify();
    }

    fn begin_status_edit(&mut self, id: String, cx: &mut Context<Self>) {
        let Some(status) = self.statuses.iter().find(|s| s.id == id).cloned() else {
            return;
        };
        self.status_form = true;
        self.editing_status = Some(id);
        self.pending_status = Some((status.label, status.value, status.color));
        cx.notify();
    }

    fn save_status(&mut self, cx: &mut Context<Self>) {
        let (Some(label), Some(value), Some(color)) = (
            self.status_label.as_ref(),
            self.status_value.as_ref(),
            self.status_color.as_ref(),
        ) else {
            return;
        };
        let label = label.read(cx).value().trim().to_string();
        let value = value.read(cx).value().trim().to_string();
        let color = color.read(cx).value().trim().to_string();
        if label.is_empty() || value.is_empty() || color.is_empty() {
            self.error = Some("状态显示名 / 标识 / 颜色均不能为空".into());
            cx.notify();
            return;
        }
        let sea = VadaApp::global(cx).state().sea.clone();
        let editing = self
            .editing_status
            .as_ref()
            .and_then(|id| self.statuses.iter().find(|s| &s.id == id))
            .cloned();
        let task = async move {
            let svc = TaskStatusService::new(sea);
            if let Some(existing) = editing {
                svc.update(
                    &existing.id,
                    TaskStatusInput {
                        id: Some(existing.id.clone()),
                        value: existing.value.clone(),
                        label,
                        icon: existing.icon.clone(),
                        color,
                        kind: existing.kind.clone(),
                        sort_order: Some(existing.sort_order),
                    },
                )
                .await?;
            } else {
                svc.create(TaskStatusInput {
                    id: None,
                    value,
                    label,
                    icon: None,
                    color,
                    kind: "active".to_string(),
                    sort_order: None,
                })
                .await?;
            }
            Ok(())
        };
        spawn_db_result(
            cx,
            task,
            |this, cx, _| {
                this.status_form = false;
                this.editing_status = None;
                this.reload_statuses(cx);
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn delete_status(&mut self, id: String, cx: &mut Context<Self>) {
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                TaskStatusService::new(sea).delete(&id).await?;
                Ok(())
            },
            |this, cx, _| {
                this.pending_status_delete = None;
                this.reload_statuses(cx);
            },
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn move_status(&mut self, index: usize, delta: i32, cx: &mut Context<Self>) {
        let target = index as i32 + delta;
        if target < 0 || target >= self.statuses.len() as i32 {
            return;
        }
        let mut items: Vec<(String, i32)> = self
            .statuses
            .iter()
            .enumerate()
            .map(|(i, s)| (s.id.clone(), i as i32))
            .collect();
        items.swap(index, target as usize);
        let sea = VadaApp::global(cx).state().sea.clone();
        spawn_db_result(
            cx,
            async move {
                TaskStatusService::new(sea).reorder(items).await?;
                Ok(())
            },
            |this, cx, _| this.reload_statuses(cx),
            |this, cx, err| {
                this.error = Some(err);
                cx.notify();
            },
        );
    }

    fn tab_item(&self, category: Category, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let selected = self.category == category;
        div()
            .id(format!("settings-tab-{}", category.key()))
            .mx_2()
            .px_3()
            .py_2()
            .rounded_md()
            .cursor_pointer()
            .text_size(gpui_kit::rems(0.8125))
            .when(selected, |s| {
                s.bg(theme.primary)
                    .text_color(theme.primary_foreground)
                    .font_weight(FontWeight::MEDIUM)
            })
            .when(!selected, |s| {
                s.text_color(theme.sidebar_foreground)
                    .hover(|s| s.bg(theme.sidebar_accent))
            })
            .on_click(cx.listener(move |this, _, _, cx| {
                this.category = category;
                this.notice = None;
                this.error = None;
                cx.notify();
            }))
            .child(category.label())
            .into_any_element()
    }

    fn section(&self, settings: &Settings, cx: &mut Context<Self>) -> AnyElement {
        match self.category {
            Category::General => self.general_section(settings, cx),
            Category::Data => self.data_section(settings, cx),
            Category::Ai => self.ai_section(settings, cx),
            Category::Status => self.status_section(cx),
            Category::Focus => self.focus_section(settings, cx),
            Category::Hotkey => self.hotkey_section(cx),
            Category::Notification => self.notification_section(settings, cx),
            Category::Appearance => self.appearance_section(settings, cx),
            Category::Api => self.api_section(settings, cx),
            Category::Mcp => self.mcp_section(settings, cx),
            Category::About => self.about_section(cx),
        }
    }

    fn general_section(&self, settings: &Settings, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let routes = [
            ("/", "工作台"),
            ("/tasks", "任务台"),
            ("/projects", "项目"),
            ("/calendar", "日历"),
            ("/review", "复盘"),
            ("/reports", "报告"),
        ];
        let chips = routes.into_iter().map(|(value, label)| {
            let selected = settings.default_route == value;
            let target = value.to_string();
            chip(&theme, format!("route-{}", value), label, selected)
                .on_click(cx.listener(move |this, _, _, cx| {
                    let target = target.clone();
                    this.mutate(cx, move |s| s.default_route = target);
                }))
                .into_any_element()
        });

        section_card(&theme, "通用", "应用启动行为与系统级开关")
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.8125))
                            .font_weight(FontWeight::MEDIUM)
                            .child("默认启动页"),
                    )
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(theme.muted_foreground)
                            .child("应用启动后自动展示的页面（下次启动生效）"),
                    ),
            )
            .child(
                div()
                    .flex()
                    .flex_row()
                    .flex_wrap()
                    .gap_2()
                    .children(chips),
            )
            .child(divider(&theme))
            .child(setting_row(
                &theme,
                "开机自启",
                "登录系统后自动启动 Vada（写入 Windows 启动项）",
                Switch::new("set-autostart")
                    .checked(settings.autostart_enabled)
                    .on_click(cx.listener(|this, checked: &bool, _window, cx| {
                        this.toggle_autostart(*checked, cx);
                    }))
                    .into_any_element(),
            ))
            .into_any_element()
    }

    fn data_section(&self, settings: &Settings, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let data_dir = settings
            .data_dir
            .clone()
            .filter(|d| !d.is_empty())
            .unwrap_or_else(|| "（默认数据目录）".to_string());
        let backup_dir = settings
            .backup_dir
            .clone()
            .filter(|d| !d.is_empty())
            .unwrap_or_else(|| "数据目录 / backups".to_string());
        let keep = settings.auto_backup.keep_count;
        let history = settings
            .last_backups
            .iter()
            .take(10)
            .cloned()
            .collect::<Vec<_>>();
        let history_rows = history.into_iter().map(|entry| {
            div()
                .flex()
                .flex_row()
                .items_center()
                .justify_between()
                .gap_3()
                .py_1p5()
                .text_size(gpui_kit::rems(0.75))
                .child(
                    div()
                        .flex()
                        .flex_col()
                        .gap_1()
                        .child(entry.file_name)
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.6875))
                                .text_color(theme.muted_foreground)
                                .child(entry.path),
                        ),
                )
                .child(
                    div()
                        .flex()
                        .flex_col()
                        .items_end()
                        .gap_1()
                        .child(human_size(entry.size_bytes))
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.6875))
                                .text_color(theme.muted_foreground)
                                .child(entry.created_at.get(0..16).unwrap_or("").replace('T', " ")),
                        ),
                )
                .into_any_element()
        });

        div()
            .flex()
            .flex_col()
            .gap_4()
            .child(
                section_card(&theme, "数据目录", "业务数据、附件与数据库位置")
                    .child(setting_row(
                        &theme,
                        "当前数据目录",
                        "启动时可通过 settings 自定义；GPUI 版暂不支持在界面内迁移",
                        div()
                            .max_w(px(420.))
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(theme.muted_foreground)
                            .child(data_dir)
                            .into_any_element(),
                    )),
            )
            .child(
                section_card(&theme, "备份", "整目录 ZIP 备份，包含数据库 / 项目文件 / 配置")
                    .child(setting_row(
                        &theme,
                        "自动备份",
                        "按计划保留最近若干份备份",
                        Switch::new("set-autobackup")
                            .checked(settings.auto_backup.enabled)
                            .on_click(cx.listener(|this, checked: &bool, _window, cx| {
                                let value = *checked;
                                this.mutate(cx, move |s| s.auto_backup.enabled = value);
                            }))
                            .into_any_element(),
                    ))
                    .child(setting_row(
                        &theme,
                        "保留份数",
                        format!("当前保留 {keep} 份 · 计划 {}", settings.auto_backup.cron),
                        div()
                            .flex()
                            .flex_row()
                            .items_center()
                            .gap_2()
                            .child(step_button(
                                "backup-keep-minus",
                                "−",
                                cx.listener(|this, _, _, cx| {
                                    this.mutate(cx, |s| {
                                        s.auto_backup.keep_count =
                                            (s.auto_backup.keep_count - 1).max(1)
                                    });
                                }),
                            ))
                            .child(
                                div()
                                    .w(px(32.))
                                    .text_size(gpui_kit::rems(0.875))
                                    .font_weight(FontWeight::SEMIBOLD)
                                    .text_center()
                                    .child(keep.to_string()),
                            )
                            .child(step_button(
                                "backup-keep-plus",
                                "+",
                                cx.listener(|this, _, _, cx| {
                                    this.mutate(cx, |s| {
                                        s.auto_backup.keep_count =
                                            (s.auto_backup.keep_count + 1).min(30)
                                    });
                                }),
                            ))
                            .into_any_element(),
                    ))
                    .child(setting_row(
                        &theme,
                        "备份目录",
                        "备份 ZIP 输出位置",
                        div()
                            .max_w(px(420.))
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(theme.muted_foreground)
                            .child(backup_dir)
                            .into_any_element(),
                    ))
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .items_center()
                            .gap_3()
                            .child(
                                Button::new("run-backup")
                                    .primary()
                                    .compact()
                                    .label(if self.backing_up {
                                        "备份中…"
                                    } else {
                                        "立即备份"
                                    })
                                    .on_click(cx.listener(|this, _, _, cx| {
                                        if !this.backing_up {
                                            this.run_backup(cx);
                                        }
                                    })),
                            )
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.6875))
                                    .text_color(theme.muted_foreground)
                                    .child("备份在后台线程执行，完成后写入下方历史"),
                            ),
                    ),
            )
            .child(
                section_card(&theme, "备份历史", "最近 10 条手动备份记录")
                    .when(history_rows.len() == 0, |s| {
                        s.child(
                            div()
                                .text_size(gpui_kit::rems(0.75))
                                .text_color(theme.muted_foreground)
                                .child("暂无备份记录"),
                        )
                    })
                    .children(history_rows),
            )
            .into_any_element()
    }

    fn ai_section(&self, settings: &Settings, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let providers = settings.ai_providers.clone();
        let active = settings.active_ai.clone();
        let rows = providers
            .into_iter()
            .enumerate()
            .map(|(index, provider)| {
                provider_row(&theme, cx, index, provider, active.as_deref())
            })
            .collect::<Vec<_>>();

        let mut card = section_card(&theme, "AI 供应商", "OpenAI 兼容接口；当前供应商用于 AI 总结 / 报告润色")
            .child(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_2()
                    .child(
                        Button::new("ai-provider-new")
                            .primary()
                            .compact()
                            .label("新增供应商")
                            .on_click(cx.listener(|this, _, _, cx| this.begin_provider_new(cx))),
                    )
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.6875))
                            .text_color(theme.muted_foreground)
                            .child(
                                active
                                    .as_deref()
                                    .map(|a| format!("当前：{a}"))
                                    .unwrap_or_else(|| "尚未选择当前供应商".into()),
                            ),
                    ),
            )
            .when(rows.is_empty(), |s| {
                s.child(
                    div()
                        .text_size(gpui_kit::rems(0.75))
                        .text_color(theme.muted_foreground)
                        .child("暂无供应商，点击「新增供应商」添加"),
                )
            })
            .children(rows);

        if self.provider_form {
            let title = if self.editing_provider.is_some() {
                "编辑供应商"
            } else {
                "新增供应商"
            };
            card = card.child(
                div()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .p_3()
                    .rounded_md()
                    .border_1()
                    .border_color(theme.border)
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.8125))
                            .font_weight(FontWeight::SEMIBOLD)
                            .child(title),
                    )
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .gap_2()
                            .child(field(&theme, "名称", self.ai_name.as_ref().unwrap()))
                            .child(field(
                                &theme,
                                "接口地址",
                                self.ai_base.as_ref().unwrap(),
                            )),
                    )
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .gap_2()
                            .child(field(&theme, "模型", self.ai_model.as_ref().unwrap()))
                            .child(field(
                                &theme,
                                "API Key",
                                self.ai_key.as_ref().unwrap(),
                            )),
                    )
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .items_center()
                            .gap_2()
                            .child(
                                Button::new("ai-provider-save")
                                    .primary()
                                    .compact()
                                    .label("保存供应商")
                                    .on_click(cx.listener(|this, _, _, cx| {
                                        this.save_provider(cx)
                                    })),
                            )
                            .child(
                                Button::new("ai-provider-cancel")
                                    .secondary()
                                    .compact()
                                    .label("取消")
                                    .on_click(cx.listener(|this, _, _, cx| {
                                        this.provider_form = false;
                                        this.editing_provider = None;
                                        cx.notify();
                                    })),
                            ),
                    ),
            );
        }

        card.into_any_element()
    }

    fn status_section(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let len = self.statuses.len();
        let rows = self
            .statuses
            .iter()
            .enumerate()
            .map(|(index, status)| {
                status_row(
                    &theme,
                    cx,
                    index,
                    len,
                    status,
                    self.pending_status_delete.as_deref(),
                )
            })
            .collect::<Vec<_>>();

        let mut card = section_card(&theme, "任务状态", "任务台状态字典；系统状态可改名/改色，不可删除")
            .child(
                Button::new("status-new")
                    .primary()
                    .compact()
                    .label("新增状态")
                    .on_click(cx.listener(|this, _, _, cx| this.begin_status_new(cx))),
            )
            .children(rows);

        if self.status_form {
            let editing = self.editing_status.is_some();
            let mut form = div()
                .flex()
                .flex_col()
                .gap_2()
                .p_3()
                .rounded_md()
                .border_1()
                .border_color(theme.border)
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.8125))
                        .font_weight(FontWeight::SEMIBOLD)
                        .child(if editing { "编辑状态" } else { "新增状态" }),
                )
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .gap_2()
                        .child(field(
                            &theme,
                            "显示名",
                            self.status_label.as_ref().unwrap(),
                        ))
                        .child(if editing {
                            div()
                                .flex()
                                .flex_col()
                                .gap_1()
                                .flex_1()
                                .child(
                                    div()
                                        .text_size(gpui_kit::rems(0.75))
                                        .text_color(theme.muted_foreground)
                                        .child("标识（不可修改）"),
                                )
                                .child(
                                    div()
                                        .px_2()
                                        .py_1()
                                        .rounded_md()
                                        .bg(theme.muted)
                                        .text_size(gpui_kit::rems(0.8125))
                                        .child(
                                            self.status_value
                                                .as_ref()
                                                .map(|i| i.read(cx).value().to_string())
                                                .unwrap_or_default(),
                                        ),
                                )
                                .into_any_element()
                        } else {
                            field(
                                &theme,
                                "标识（小写英文）",
                                self.status_value.as_ref().unwrap(),
                            )
                            .into_any_element()
                        })
                        .child(field(
                            &theme,
                            "颜色",
                            self.status_color.as_ref().unwrap(),
                        )),
                )
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .items_center()
                        .gap_2()
                        .child(
                            Button::new("status-save")
                                .primary()
                                .compact()
                                .label("保存状态")
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.save_status(cx)
                                })),
                        )
                        .child(
                            Button::new("status-cancel")
                                .secondary()
                                .compact()
                                .label("取消")
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.status_form = false;
                                    this.editing_status = None;
                                    cx.notify();
                                })),
                        ),
                );
            if !editing {
                form = form.child(
                    div()
                        .text_size(gpui_kit::rems(0.6875))
                        .text_color(theme.muted_foreground)
                        .child("新增状态默认为进行中类型；保存后可在任务台使用"),
                );
            }
            card = card.child(form);
        }

        card.into_any_element()
    }

    fn focus_section(&self, settings: &Settings, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let minutes = settings.pomodoro_default_minutes.clamp(5, 120);
        let presets = [15, 25, 30, 45, 60, 90];
        let preset_chips = presets.into_iter().map(|value| {
            let selected = minutes == value;
            chip(&theme, format!("focus-{value}"), &format!("{value}m"), selected)
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.mutate(cx, move |s| s.pomodoro_default_minutes = value);
                }))
                .into_any_element()
        });
        section_card(&theme, "专注计时", "番茄钟默认时长，影响任务台与详情面板倒计时")
            .child(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_3()
                    .child(step_button(
                        "focus-minus",
                        "−5",
                        cx.listener(|this, _, _, cx| {
                            this.mutate(cx, |s| {
                                s.pomodoro_default_minutes =
                                    (s.pomodoro_default_minutes - 5).clamp(5, 120)
                            });
                        }),
                    ))
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .items_center()
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(2.0))
                                    .font_weight(FontWeight::BOLD)
                                    .text_color(theme.primary)
                                    .child(minutes.to_string()),
                            )
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.6875))
                                    .text_color(theme.muted_foreground)
                                    .child("分钟"),
                            ),
                    )
                    .child(step_button(
                        "focus-plus",
                        "+5",
                        cx.listener(|this, _, _, cx| {
                            this.mutate(cx, |s| {
                                s.pomodoro_default_minutes =
                                    (s.pomodoro_default_minutes + 5).clamp(5, 120)
                            });
                        }),
                    ))
                    .child(
                        div()
                            .flex()
                            .flex_row()
                            .flex_wrap()
                            .gap_2()
                            .children(preset_chips),
                    ),
            )
            .child(
                div()
                    .text_size(gpui_kit::rems(0.6875))
                    .text_color(theme.muted_foreground)
                    .child("范围 5–120 分钟，步进 5 分钟"),
            )
            .into_any_element()
    }

    fn hotkey_section(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        section_card(&theme, "全局快捷键", "格式如 Alt+F / CommandOrControl+Shift+A；留空表示禁用")
            .child(
                div()
                    .flex()
                    .flex_row()
                    .gap_3()
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .gap_1()
                            .flex_1()
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.75))
                                    .text_color(theme.muted_foreground)
                                    .child("快捷录入"),
                            )
                            .child(Input::new(self.quick_add.as_ref().unwrap())),
                    )
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .gap_1()
                            .flex_1()
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.75))
                                    .text_color(theme.muted_foreground)
                                    .child("显示主窗口"),
                            )
                            .child(Input::new(self.show_window.as_ref().unwrap())),
                    ),
            )
            .child(
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_2()
                    .child(
                        Button::new("hotkeys-save")
                            .primary()
                            .compact()
                            .label("保存快捷键")
                            .on_click(cx.listener(|this, _, _, cx| this.save_hotkeys(cx))),
                    )
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.6875))
                            .text_color(theme.muted_foreground)
                            .child("GPUI 版全局快捷键注册将在后续批次随窗口管理接入"),
                    ),
            )
            .into_any_element()
    }

    fn notification_section(&self, settings: &Settings, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        section_card(&theme, "通知与提醒", "任务到期、复盘提醒等桌面通知")
            .child(setting_row(
                &theme,
                "启用桌面通知",
                "关闭后通过应用内提示展示，不弹系统通知",
                Switch::new("set-notification")
                    .checked(settings.notification_enabled)
                    .on_click(cx.listener(|this, checked: &bool, _window, cx| {
                        let value = *checked;
                        this.mutate(cx, move |s| s.notification_enabled = value);
                    }))
                    .into_any_element(),
            ))
            .into_any_element()
    }

    fn appearance_section(&self, settings: &Settings, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let themes = [
            ("light", "浅色"),
            ("dark", "深色"),
            ("system", "跟随系统"),
        ];
        let theme_chips = themes.into_iter().map(|(value, label)| {
            let selected = settings.theme == value;
            chip(&theme, format!("theme-{value}"), label, selected)
                .on_click(cx.listener(move |this, _, window, cx| {
                    this.set_theme(value, window, cx);
                }))
                .into_any_element()
        });
        let presets = [
            ("#5B5BD6", "蓝紫"),
            ("#F59E0B", "橙黄"),
            ("#10B981", "薄荷绿"),
            ("#F87171", "珊瑚红"),
        ];
        let accent_chips = presets.into_iter().map(|(hex, label)| {
            let color: Hsla = parse_hex_color(hex)
                .map(|v| gpui_kit::rgb(v).into())
                .unwrap_or(theme.primary);
            let selected = settings.accent_color.eq_ignore_ascii_case(hex);
            let target = hex.to_string();
            div()
                .id(format!("accent-{hex}"))
                .flex()
                .flex_row()
                .items_center()
                .gap_2()
                .px_2p5()
                .py_1()
                .rounded_full()
                .cursor_pointer()
                .border_1()
                .when(selected, |s| s.border_color(theme.foreground))
                .when(!selected, |s| s.border_color(theme.border))
                .child(div().size(px(12.)).rounded_full().bg(color))
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.75))
                        .child(label),
                )
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.set_accent(target.clone(), cx);
                }))
                .into_any_element()
        });

        div()
            .flex()
            .flex_col()
            .gap_4()
            .child(
                section_card(&theme, "主题与外观", "调整 Vada 的视觉风格")
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .gap_1()
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.8125))
                                    .font_weight(FontWeight::MEDIUM)
                                    .child("主题"),
                            )
                            .child(
                                div()
                                    .flex()
                                    .flex_row()
                                    .gap_2()
                                    .children(theme_chips),
                            ),
                    )
                    .child(divider(&theme))
                    .child(
                        div()
                            .flex()
                            .flex_col()
                            .gap_2()
                            .child(
                                div()
                                    .text_size(gpui_kit::rems(0.8125))
                                    .font_weight(FontWeight::MEDIUM)
                                    .child("主色"),
                            )
                            .child(
                                div()
                                    .flex()
                                    .flex_row()
                                    .flex_wrap()
                                    .items_center()
                                    .gap_2()
                                    .children(accent_chips),
                            )
                            .child(
                                div()
                                    .flex()
                                    .flex_row()
                                    .items_center()
                                    .gap_2()
                                    .child(
                                        div()
                                            .w(px(150.))
                                            .child(Input::new(
                                                self.accent.as_ref().unwrap(),
                                            )),
                                    )
                                    .child(
                                        Button::new("accent-apply")
                                            .secondary()
                                            .compact()
                                            .label("应用自定义主色")
                                            .on_click(cx.listener(|this, _, _, cx| {
                                                this.apply_custom_accent(cx)
                                            })),
                                    ),
                            ),
                    ),
            )
            .into_any_element()
    }

    fn api_section(&self, settings: &Settings, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        let binds = [
            ("127.0.0.1", "仅本机"),
            ("0.0.0.0", "局域网可访问"),
        ];
        let bind_chips = binds.into_iter().map(|(value, label)| {
            let selected = settings.api.bind == value;
            let target = value.to_string();
            chip(&theme, format!("bind-{value}"), label, selected)
                .on_click(cx.listener(move |this, _, _, cx| {
                    let target = target.clone();
                    this.mutate(cx, move |s| s.api.bind = target);
                }))
                .into_any_element()
        });
        let base = settings.api.bind.clone();
        let port = settings.api.port;
        section_card(&theme, "API 接入", "RESTful API 服务；修改启用 / 端口 / 地址后重启应用生效")
            .child(setting_row(
                &theme,
                "启用 API 服务",
                "启用后第三方工具可通过 Token 调用本地接口",
                Switch::new("set-api-enabled")
                    .checked(settings.api.enabled)
                    .on_click(cx.listener(|this, checked: &bool, _window, cx| {
                        let value = *checked;
                        this.mutate(cx, move |s| s.api.enabled = value);
                    }))
                    .into_any_element(),
            ))
            .child(setting_row(
                &theme,
                "监听地址",
                "0.0.0.0 将暴露到局域网，请确认 Token 安全",
                div()
                    .flex()
                    .flex_row()
                    .gap_2()
                    .children(bind_chips)
                    .into_any_element(),
            ))
            .child(setting_row(
                &theme,
                "端口",
                format!("当前 {base}:{port} · 默认 1421"),
                div()
                    .flex()
                    .flex_row()
                    .items_center()
                    .gap_2()
                    .child(div().w(px(100.)).child(Input::new(self.port.as_ref().unwrap())))
                    .child(
                        Button::new("api-port-save")
                            .secondary()
                            .compact()
                            .label("保存端口")
                            .on_click(cx.listener(|this, _, _, cx| this.save_port(cx))),
                    )
                    .into_any_element(),
            ))
            .child(
                div()
                    .text_size(gpui_kit::rems(0.6875))
                    .text_color(theme.muted_foreground)
                    .child(format!(
                        "Token 数量：{} · Token 管理可在 Tauri 版或 CLI 中完成",
                        settings.api.tokens.len()
                    )),
            )
            .into_any_element()
    }

    fn mcp_section(&self, settings: &Settings, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        section_card(&theme, "MCP 工具", "与 RESTful API 共享端口与 Token；供 Claude Desktop / Cursor 等调用")
            .child(setting_row(
                &theme,
                "启用 MCP 端点",
                "同时在 API 接入中启用 API 服务",
                Switch::new("set-mcp-enabled")
                    .checked(settings.mcp.enabled)
                    .on_click(cx.listener(|this, checked: &bool, _window, cx| {
                        let value = *checked;
                        this.mutate(cx, move |s| {
                            s.mcp.enabled = value;
                            if value {
                                s.api.enabled = true;
                            }
                        });
                    }))
                    .into_any_element(),
            ))
            .child(setting_row(
                &theme,
                "启用 CORS",
                "浏览器 / 手机客户端跨域访问时需要",
                Switch::new("set-mcp-cors")
                    .checked(settings.mcp.cors_enabled)
                    .on_click(cx.listener(|this, checked: &bool, _window, cx| {
                        let value = *checked;
                        this.mutate(cx, move |s| s.mcp.cors_enabled = value);
                    }))
                    .into_any_element(),
            ))
            .child(
                div()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.muted_foreground)
                    .child(format!(
                        "端点：http://{}:{}/mcp · 允许来源：{}",
                        settings.api.bind,
                        settings.api.port,
                        if settings.mcp.cors_origins.is_empty() {
                            "无".to_string()
                        } else {
                            settings.mcp.cors_origins.join(", ")
                        }
                    )),
            )
            .into_any_element()
    }

    fn about_section(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme().clone();
        section_card(&theme, "关于 Vada", "项目信息与版本")
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .items_center()
                    .py_6()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(2.5))
                            .font_weight(FontWeight::BOLD)
                            .text_color(theme.primary)
                            .child("Vada"),
                    )
                    .child(
                        div()
                            .text_size(gpui_kit::rems(1.0))
                            .font_weight(FontWeight::SEMIBOLD)
                            .child(format!("v{}", env!("CARGO_PKG_VERSION"))),
                    )
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.75))
                            .text_color(theme.muted_foreground)
                            .child("本地优先的项目 / 任务 / 复盘工作台"),
                    )
                    .child(
                        Button::new("about-github")
                            .secondary()
                            .compact()
                            .label("打开 GitHub 仓库")
                            .on_click(cx.listener(|_, _, _, _| {
                                open_url("https://github.com/tabortao/Vada");
                            })),
                    ),
            )
            .child(divider(&theme))
            .child(
                div()
                    .flex()
                    .flex_col()
                    .gap_1()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.muted_foreground)
                    .child("GPUI 重写版：业务直连 vada-core，无 IPC 层")
                    .child("数据目录与 Tauri 版共用，可直接切换使用"),
            )
            .into_any_element()
    }
}

impl Render for SettingsPage {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        self.ensure_inputs(window, cx);
        if !self.loaded {
            self.reload(cx);
        }
        apply_pending(self, window, cx);

        let theme = cx.theme().clone();
        let sidebar = div()
            .flex()
            .flex_col()
            .flex_none()
            .w(px(200.))
            .h_full()
            .bg(theme.sidebar)
            .border_r_1()
            .border_color(theme.sidebar_border)
            .child(
                div()
                    .px_4()
                    .pt_5()
                    .pb_4()
                    .child(
                        div()
                            .text_size(gpui_kit::rems(0.9375))
                            .font_weight(FontWeight::BOLD)
                            .child("设置"),
                    ),
            )
            .children(
                Category::ALL
                    .into_iter()
                    .map(|category| self.tab_item(category, cx)),
            )
            .into_any_element();

        let content: AnyElement = if let Some(settings) = self.settings.clone() {
            let mut children: Vec<AnyElement> = vec![PageHeader::new("设置")
                .subtitle(format!(
                    "{} · {}",
                    self.category.label(),
                    if self.saving { "保存中…" } else { "修改即时保存" }
                ))
                .action(
                    Button::new("settings-refresh")
                        .secondary()
                        .label("重新加载")
                        .on_click(cx.listener(|this, _, _, cx| this.reload(cx))),
                )
                .into_any_element()];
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
            if let Some(notice) = &self.notice {
                children.push(
                    div()
                        .p_2()
                        .rounded_md()
                        .bg(with_alpha(theme.success, 0.12))
                        .text_size(gpui_kit::rems(0.75))
                        .text_color(theme.success)
                        .child(notice.clone())
                        .into_any_element(),
                );
            }
            children.push(self.section(&settings, cx));
            div()
                .id("settings-content")
                .flex()
                .flex_col()
                .flex_1()
                .min_w_0()
                .h_full()
                .p_6()
                .gap_4()
                .overflow_y_scrollbar()
                .children(children)
                .into_any_element()
        } else {
            div()
                .flex()
                .flex_col()
                .flex_1()
                .p_6()
                .gap_4()
                .child(PageHeader::new("设置"))
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.8125))
                        .text_color(theme.muted_foreground)
                        .child("加载设置…"),
                )
                .into_any_element()
        };

        div()
            .flex()
            .flex_row()
            .size_full()
            .bg(theme.background)
            .text_color(theme.foreground)
            .child(sidebar)
            .child(content)
    }
}

// === 渲染辅助 ===

fn section_card(theme: &ThemeColor, title: &str, desc: &str) -> Div {
    card().gap_3().child(
        div()
            .flex()
            .flex_col()
            .gap_1()
            .child(
                div()
                    .text_size(gpui_kit::rems(0.9375))
                    .font_weight(FontWeight::SEMIBOLD)
                    .child(title.to_string()),
            )
            .child(
                div()
                    .text_size(gpui_kit::rems(0.75))
                    .text_color(theme.muted_foreground)
                    .child(desc.to_string()),
            ),
    )
}

fn divider(theme: &ThemeColor) -> Div {
    div().h(px(1.)).w_full().bg(theme.border)
}

fn setting_row(theme: &ThemeColor, title: &str, desc: impl Into<String>, control: AnyElement) -> Div {
    div()
        .flex()
        .flex_row()
        .items_center()
        .justify_between()
        .gap_4()
        .child(
            div()
                .flex()
                .flex_col()
                .gap_1()
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.8125))
                        .font_weight(FontWeight::MEDIUM)
                        .child(title.to_string()),
                )
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.75))
                        .text_color(theme.muted_foreground)
                        .child(desc.into()),
                ),
        )
        .child(control)
}

fn field(theme: &ThemeColor, label: &str, input: &Entity<InputState>) -> Div {
    div()
        .flex()
        .flex_col()
        .gap_1()
        .flex_1()
        .min_w_0()
        .child(
            div()
                .text_size(gpui_kit::rems(0.75))
                .text_color(theme.muted_foreground)
                .child(label.to_string()),
        )
        .child(Input::new(input))
}

fn chip(theme: &ThemeColor, id: String, label: &str, selected: bool) -> Stateful<Div> {
    div()
        .id(id)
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
                .text_color(theme.foreground)
                .hover(|s| s.bg(theme.muted))
        })
        .child(label.to_string())
}

fn step_button(
    id: &'static str,
    label: &'static str,
    on_click: impl Fn(&gpui_kit::ClickEvent, &mut Window, &mut App) + 'static,
) -> Button {
    Button::new(id)
        .secondary()
        .compact()
        .label(label)
        .on_click(on_click)
}

fn provider_row(
    theme: &ThemeColor,
    cx: &mut Context<SettingsPage>,
    index: usize,
    provider: AiProvider,
    active: Option<&str>,
) -> AnyElement {
    let is_active = active == Some(provider.name.as_str());
    let enabled = provider.enabled;
    let name = provider.name.clone();
    let set_active = name.clone();
    div()
        .flex()
        .flex_row()
        .items_center()
        .justify_between()
        .gap_3()
        .p_2()
        .rounded_md()
        .border_1()
        .border_color(if is_active {
            with_alpha(theme.primary, 0.5)
        } else {
            theme.border
        })
        .child(
            div()
                .flex()
                .flex_col()
                .gap_1()
                .child(
                    div()
                        .flex()
                        .flex_row()
                        .items_center()
                        .gap_2()
                        .child(
                            div()
                                .text_size(gpui_kit::rems(0.8125))
                                .font_weight(FontWeight::SEMIBOLD)
                                .child(provider.name),
                        )
                        .when(is_active, |s| {
                            s.child(badge(
                                "当前",
                                theme.success,
                                with_alpha(theme.success, 0.14),
                            ))
                        }),
                )
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.6875))
                        .text_color(theme.muted_foreground)
                        .child(format!("{} · {}", provider.model, provider.base_url)),
                ),
        )
        .child(
            div()
                .flex()
                .flex_row()
                .items_center()
                .gap_2()
                .child(
                    Switch::new(format!("provider-enabled-{index}"))
                        .checked(enabled)
                        .on_click(cx.listener(move |this, checked: &bool, _w, cx| {
                            this.set_provider_enabled(index, *checked, cx);
                        })),
                )
                .when(!is_active, |s| {
                    s.child(
                        Button::new(format!("provider-active-{index}"))
                            .secondary()
                            .compact()
                            .label("设为当前")
                            .on_click(cx.listener(move |this, _, _, cx| {
                                this.set_active_provider(set_active.clone(), cx);
                            })),
                    )
                })
                .child(
                    Button::new(format!("provider-edit-{index}"))
                        .ghost()
                        .compact()
                        .label("编辑")
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.begin_provider_edit(index, cx);
                        })),
                )
                .child(
                    Button::new(format!("provider-del-{index}"))
                        .danger()
                        .compact()
                        .label("删除")
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.delete_provider(index, cx);
                        })),
                ),
        )
        .into_any_element()
}

fn status_row(
    theme: &ThemeColor,
    cx: &mut Context<SettingsPage>,
    index: usize,
    len: usize,
    status: &TaskStatus,
    confirming: Option<&str>,
) -> AnyElement {
    let color: Hsla = parse_hex_color(&status.color)
        .map(|v| gpui_kit::rgb(v).into())
        .unwrap_or(theme.primary);
    let id_edit = status.id.clone();
    let id_delete = status.id.clone();
    let id_confirm = status.id.clone();
    let is_confirming = confirming == Some(status.id.as_str());
    div()
        .flex()
        .flex_row()
        .items_center()
        .justify_between()
        .gap_3()
        .py_1p5()
        .child(
            div()
                .flex()
                .flex_row()
                .items_center()
                .gap_2()
                .child(div().size(px(10.)).rounded_full().bg(color))
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.8125))
                        .font_weight(FontWeight::MEDIUM)
                        .child(status.label.clone()),
                )
                .child(
                    div()
                        .text_size(gpui_kit::rems(0.6875))
                        .text_color(theme.muted_foreground)
                        .child(format!("{} · {}", status.value, status.kind)),
                )
                .when(status.is_system, |s| {
                    s.child(
                        div()
                            .text_size(gpui_kit::rems(0.625))
                            .text_color(theme.muted_foreground)
                            .child("系统"),
                    )
                }),
        )
        .child(
            div()
                .flex()
                .flex_row()
                .items_center()
                .gap_1()
                .when(index > 0, |s| {
                    s.child(
                        Button::new(format!("status-up-{index}"))
                            .ghost()
                            .compact()
                            .label("↑")
                            .on_click(cx.listener(move |this, _, _, cx| {
                                this.move_status(index, -1, cx);
                            })),
                    )
                })
                .when(index + 1 < len, |s| {
                    s.child(
                        Button::new(format!("status-down-{index}"))
                            .ghost()
                            .compact()
                            .label("↓")
                            .on_click(cx.listener(move |this, _, _, cx| {
                                this.move_status(index, 1, cx);
                            })),
                    )
                })
                .child(
                    Button::new(format!("status-edit-{index}"))
                        .secondary()
                        .compact()
                        .label("编辑")
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.begin_status_edit(id_edit.clone(), cx);
                        })),
                )
                .when(!status.is_system, |s| {
                    s.when(is_confirming, |s| {
                        s.child(
                            Button::new(format!("status-del-confirm-{index}"))
                                .danger()
                                .compact()
                                .label("确认删除")
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.delete_status(id_confirm.clone(), cx);
                                })),
                        )
                        .child(
                            Button::new(format!("status-del-cancel-{index}"))
                                .secondary()
                                .compact()
                                .label("取消")
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.pending_status_delete = None;
                                    cx.notify();
                                })),
                        )
                    })
                    .when(!is_confirming, |s| {
                        s.child(
                            Button::new(format!("status-del-{index}"))
                                .danger()
                                .compact()
                                .label("删除")
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.pending_status_delete = Some(id_delete.clone());
                                    cx.notify();
                                })),
                        )
                    })
                }),
        )
        .into_any_element()
}

/// 应用主色到 GPUI 全局主题（主按钮 / 激活态 / 聚焦环）
pub(crate) fn apply_accent(cx: &mut App, hex: &str) {
    let Some(value) = parse_hex_color(hex) else {
        return;
    };
    let base: Hsla = gpui_kit::rgb(value).into();
    let hover = Hsla {
        l: (base.l + 0.06).min(1.0),
        ..base
    };
    let active = Hsla {
        l: (base.l - 0.06).max(0.0),
        ..base
    };
    let foreground = if base.l > 0.65 {
        gpui_kit::black()
    } else {
        gpui_kit::white()
    };
    Theme::update(cx, |theme| {
        theme.primary = base;
        theme.primary_hover = hover;
        theme.primary_active = active;
        theme.primary_foreground = foreground;
        theme.ring = base;
        theme.selection = Hsla { a: 0.2, ..base };
        theme.button_primary = base;
        theme.button_primary_hover = hover;
        theme.button_primary_active = active;
        theme.button_primary_foreground = foreground;
        theme.sidebar_primary = base;
        theme.sidebar_primary_foreground = foreground;
    });
}

fn apply_pending(page: &mut SettingsPage, window: &mut Window, cx: &mut Context<SettingsPage>) {
    fill_input(
        page.port.as_ref(),
        page.pending_port.take(),
        window,
        cx,
    );
    fill_input(
        page.quick_add.as_ref(),
        page.pending_quick.take(),
        window,
        cx,
    );
    fill_input(
        page.show_window.as_ref(),
        page.pending_show.take(),
        window,
        cx,
    );
    fill_input(
        page.accent.as_ref(),
        page.pending_accent.take(),
        window,
        cx,
    );
    if let (Some(name), Some(base), Some(model), Some(key), Some(values)) = (
        page.ai_name.as_ref(),
        page.ai_base.as_ref(),
        page.ai_model.as_ref(),
        page.ai_key.as_ref(),
        page.pending_provider.take(),
    ) {
        let (n, b, m, k) = values;
        fill_input(Some(name), Some(n), window, cx);
        fill_input(Some(base), Some(b), window, cx);
        fill_input(Some(model), Some(m), window, cx);
        fill_input(Some(key), Some(k), window, cx);
    }
    if let (Some(label), Some(value), Some(color), Some(values)) = (
        page.status_label.as_ref(),
        page.status_value.as_ref(),
        page.status_color.as_ref(),
        page.pending_status.take(),
    ) {
        let (l, v, c) = values;
        fill_input(Some(label), Some(l), window, cx);
        fill_input(Some(value), Some(v), window, cx);
        fill_input(Some(color), Some(c), window, cx);
    }
}

fn fill_input(
    input: Option<&Entity<InputState>>,
    value: Option<String>,
    window: &mut Window,
    cx: &mut App,
) {
    if let (Some(input), Some(value)) = (input, value) {
        input.update(cx, |state, cx| state.set_value(value, window, cx));
    }
}

fn optional_text(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

fn human_size(bytes: u64) -> String {
    if bytes >= 1024 * 1024 {
        format!("{:.1} MB", bytes as f64 / (1024.0 * 1024.0))
    } else if bytes >= 1024 {
        format!("{:.1} KB", bytes as f64 / 1024.0)
    } else {
        format!("{bytes} B")
    }
}

/// 开机自启：写入 / 删除 Windows 当前用户启动项（其他平台暂为空操作）
fn sync_autostart(enable: bool) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::process::Command;
        let exe = std::env::current_exe()
            .map_err(|e| format!("获取程序路径失败: {e}"))?;
        let key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
        if enable {
            let quoted = format!("\"{}\"", exe.display());
            let status = Command::new("reg")
                .args([
                    "add",
                    key,
                    "/v",
                    "Vada",
                    "/t",
                    "REG_SZ",
                    "/d",
                    &quoted,
                    "/f",
                ])
                .status()
                .map_err(|e| format!("写入开机自启失败: {e}"))?;
            if !status.success() {
                return Err("写入开机自启失败（reg 返回非零）".into());
            }
        } else {
            let _ = Command::new("reg")
                .args(["delete", key, "/v", "Vada", "/f"])
                .status();
        }
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
    }
    Ok(())
}

/// 打开外部链接（不引入额外依赖）
fn open_url(url: &str) {
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("cmd")
            .args(["/C", "start", "", url])
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(url).spawn();
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
}
