mod commands;
mod db;
mod error;
mod models;

use tauri::Manager;
use tauri_specta::{collect_commands, Builder};

use commands::{anime, backup, image, platform, settings, tag, voice_actor};

fn specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new().commands(collect_commands![
        anime::list_animes,
        anime::recent_animes,
        anime::list_schedule_candidates,
        anime::get_anime,
        anime::create_anime,
        anime::update_anime,
        anime::delete_anime,
        anime::list_favorites,
        anime::set_anime_favorite,
        anime::reorder_anime_favorites,
        platform::list_platforms,
        platform::create_platform,
        platform::update_platform,
        platform::delete_platform,
        tag::list_tags,
        tag::create_tag,
        tag::rename_tag,
        tag::delete_tag,
        voice_actor::list_voice_actors,
        voice_actor::create_voice_actor,
        voice_actor::update_voice_actor,
        voice_actor::delete_voice_actor,
        image::import_image,
        image::discard_image,
        image::images_dir,
        settings::get_settings,
        settings::set_setting,
        settings::data_dir,
        settings::open_data_dir,
        backup::export_data,
        backup::import_data,
    ])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = specta_builder();

    #[cfg(debug_assertions)]
    builder
        .export(specta_typescript::Typescript::default(), "../src/bindings.ts")
        .expect("failed to export typescript bindings");

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .invoke_handler(builder.invoke_handler())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let pool = tauri::async_runtime::block_on(db::open(&data_dir.join("shiori.db")))?;
            app.manage(db::AppState {
                pool,
                images_dir: data_dir.join("images"),
                data_dir,
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    /// Regenerates `src/bindings.ts` without launching the app: `cargo test export_bindings`.
    #[test]
    fn export_bindings() {
        super::specta_builder()
            .export(specta_typescript::Typescript::default(), "../src/bindings.ts")
            .expect("failed to export typescript bindings");
    }
}
