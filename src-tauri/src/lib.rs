//! Vada 应用入口

use std::path::PathBuf;
use std::sync::Arc;
use tauri::{Emitter, Manager};

mod ai;
mod backup;
mod commands;
mod db;
mod services;
mod utils;

use db::DbPool;
use sea_orm::DatabaseConnection;
use services::reminder_service::ReminderService;
use services::settings_service::SettingsService;

pub struct AppState {
    /// 旧 rusqlite 连接池（settings / 渐进式迁移中的表仍在用）
    pub db: Arc<DbPool>,
    /// SeaORM 异步连接（projects 等已迁移模块使用）
    pub sea: Arc<DatabaseConnection>,
    pub settings: Arc<SettingsService>,
    /// v2.5.0：应用数据目录（v2.5.8：全局报告落盘于 ${data_dir}/报告/{周报|月报|年报|临时}/）
    pub data_dir: PathBuf,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // 日志初始化
    utils::logger::init();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            // 解析数据目录
            let data_dir = utils::paths::resolve_data_dir(app.handle())?;
            std::fs::create_dir_all(&data_dir).ok();
            let db_path = data_dir.join("vada.db");

            // 初始化 rusqlite 连接池
            let pool = db::init_pool(&db_path).expect("数据库初始化失败");
            db::migrations::run(&pool, &data_dir).expect("数据库迁移失败");

            // 初始化 SeaORM 异步连接（同步上下文用 block_on 启动）
            let sea = tauri::async_runtime::block_on(async {
                db::init_sea(&db_path).await.expect("SeaORM 初始化失败")
            });
            let sea_poll = sea.clone(); // 克隆一份给后台轮询使用

            // 初始化设置
            let settings_service = Arc::new(SettingsService::new(Arc::new(sea.clone()), data_dir.clone()));
            tauri::async_runtime::block_on(async {
                settings_service.bootstrap().await.expect("设置初始化失败");
            });

            app.manage(AppState {
                db: pool.clone(),
                sea: Arc::new(sea),
                settings: settings_service,
                data_dir: data_dir.clone(),
            });

            tracing::info!("Vada 启动完成 - 数据目录: {}", data_dir.display());

            // 后台任务提醒轮询（每 30 秒检查一次到期提醒）
            let app_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let mut interval = tokio::time::interval(std::time::Duration::from_secs(30));
                // 跳过首次立即触发（给应用启动留缓冲）
                interval.tick().await;
                loop {
                    interval.tick().await;
                    let service = ReminderService::new(Arc::new(sea_poll.clone()));
                    match service.check_due().await {
                        Ok(due) => {
                            for d in due {
                                tracing::info!("任务提醒到期: {} - {}", d.task_id, d.task_title);
                                if let Err(e) = app_handle.emit("reminder:due", &d) {
                                    tracing::error!("emit reminder:due 失败: {e}");
                                }
                            }
                        }
                        Err(e) => {
                            tracing::error!("check_due 轮询失败: {e}");
                        }
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::project::project_list,
            commands::project::project_get,
            commands::project::project_create,
            commands::project::project_update,
            commands::project::project_archive,
            commands::project::project_unarchive,
            commands::project::project_delete,
            commands::project::project_progress,
            commands::task::task_list,
            commands::task::task_get,
            commands::task::task_create,
            commands::task::task_update,
            commands::task::task_complete,
            commands::task::task_reopen,
            commands::task::task_set_status,
            commands::task::task_delete,
            commands::task::task_move,
            commands::tag::tag_list,
            commands::tag::tag_create,
            commands::tag::tag_update,
            commands::tag::tag_delete,
            commands::tag::tag_reorder,
            commands::tag::tag_set_pinned,
            commands::focus::focus_start,
            commands::focus::focus_stop,
            commands::focus::focus_pause,
            commands::focus::focus_resume,
            commands::focus::focus_list,
            commands::focus::focus_stats,
            commands::energy::energy_create,
            commands::energy::energy_delete,
            commands::energy::energy_list,
            commands::energy::energy_stats,
            commands::attachment::attachment_upload,
            commands::attachment::attachment_list,
            commands::attachment::attachment_delete,
            commands::attachment::attachment_open,
            commands::attachment::attachment_rename,
            commands::attachment::attachment_open_location,
            commands::floating_ball::floating_ball_show,
            commands::floating_ball::floating_ball_hide,
            commands::payment::payment_create,
            commands::payment::payment_update,
            commands::payment::payment_mark_received,
            commands::payment::payment_delete,
            commands::payment::payment_list,
            commands::payment::payment_summary,
            commands::payment::payment_overdue,
            commands::review::review_upsert,
            commands::review::review_create,
            commands::review::review_get,
            commands::review::review_get_by_period,
            commands::review::review_list,
            commands::review::review_update,
            commands::review::review_delete,
            commands::review::review_aggregate,
            commands::project_note::project_note_list,
            commands::project_note::project_note_get,
            commands::project_note::project_note_create,
            commands::project_note::project_note_update,
            commands::project_note::project_note_delete,
            commands::project_review::project_review_list,
            commands::project_review::project_review_get,
            commands::project_review::project_review_create,
            commands::project_review::project_review_update,
            commands::project_review::project_review_delete,
            commands::report::report_create,
            commands::report::report_get,
            commands::report::report_list,
            commands::report::report_update,
            commands::report::report_delete,
            commands::report::report_render,
            commands::report::report_mark_polished,
            commands::report::report_stats,
            commands::report::report_placeholders_list,
            commands::report::report_aggregate,
            commands::report::report_ai_generate,
            commands::report::report_get_content,
            commands::report::report_update_content,
            commands::settings::settings_get,
            commands::settings::settings_update,
            commands::settings::settings_open_data_dir,
            commands::backup::backup_create,
            commands::backup::backup_list,
            commands::dashboard::dashboard_stats,
            commands::ai::ai_chat,
            commands::ai::ai_test_connection,
            commands::ai::ai_placeholders_list,
            commands::util::util_open,
            commands::reminder::reminder_set,
            commands::reminder::reminder_get,
            commands::reminder::reminder_remove,
            commands::reminder::reminder_show,
            commands::reminder::reminder_snooze,
            commands::reminder::reminder_dismiss,
            // v2.6.8 / 任务 41-22：稍后提醒独立弹窗
            commands::reminder::reminder_show_snooze,
            commands::reminder::reminder_dismiss_snooze,
            // v2.6.9 / 任务 41-23：仅关闭 snooze 弹窗（不影响主弹窗）
            commands::reminder::reminder_dismiss_snooze_only,
            commands::sub_task::sub_task_create,
            commands::sub_task::sub_task_list,
            commands::sub_task::sub_task_update,
            commands::sub_task::sub_task_toggle_complete,
            commands::sub_task::sub_task_delete,
            // T-1071 / v2.6.20：任务状态自定义字典
            commands::task_status::task_status_list,
            commands::task_status::task_status_create,
            commands::task_status::task_status_update,
            commands::task_status::task_status_delete,
            commands::task_status::task_status_reorder,
        ])
        .run(tauri::generate_context!())
        .expect("Tauri 启动失败");
}
