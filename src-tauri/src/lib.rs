//! App nativa de Finanzas Personales: muestra el export estático de la web
//! (`npm run build:web`, el mismo de la web), que habla con el servidor por HTTP con
//! tokens Bearer. Aquí solo vive lo que el navegador no puede hacer seguro:
//! guardar la sesión fuera del alcance de la página.

use tauri::AppHandle;

/// Escritorio (y iOS): la sesión va al llavero del sistema
#[cfg(not(target_os = "android"))]
mod store {
    use keyring::Entry;
    use tauri::AppHandle;

    const SERVICE: &str = "finanzas-personales";
    const ACCOUNT: &str = "session";

    fn entry() -> Result<Entry, String> {
        Entry::new(SERVICE, ACCOUNT).map_err(|e| e.to_string())
    }

    pub fn load(_app: &AppHandle) -> Result<Option<String>, String> {
        match entry()?.get_password() {
            Ok(value) => Ok(Some(value)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn save(_app: &AppHandle, value: &str) -> Result<(), String> {
        entry()?.set_password(value).map_err(|e| e.to_string())
    }

    pub fn clear(_app: &AppHandle) -> Result<(), String> {
        match entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// Android: un archivo en los datos privados de la app, que el sistema aísla
/// de las demás apps (como SharedPreferences). El manifest desactiva las
/// copias de seguridad para que no salga del teléfono.
#[cfg(target_os = "android")]
mod store {
    use std::{fs, io, path::PathBuf};
    use tauri::{AppHandle, Manager};

    const FILE: &str = "session.json";

    fn path(app: &AppHandle) -> Result<PathBuf, String> {
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        Ok(dir.join(FILE))
    }

    pub fn load(app: &AppHandle) -> Result<Option<String>, String> {
        match fs::read_to_string(path(app)?) {
            Ok(value) => Ok(Some(value)),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn save(app: &AppHandle, value: &str) -> Result<(), String> {
        let file = path(app)?;
        if let Some(dir) = file.parent() {
            fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        // Escribir aparte y renombrar: un cierre a medias no deja el archivo roto
        let tmp = file.with_extension("tmp");
        fs::write(&tmp, value).map_err(|e| e.to_string())?;
        fs::rename(&tmp, &file).map_err(|e| e.to_string())
    }

    pub fn clear(app: &AppHandle) -> Result<(), String> {
        match fs::remove_file(path(app)?) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// Los tokens guardados (JSON de StoredTokens), o None si no hay sesión
#[tauri::command]
async fn tokens_load(app: AppHandle) -> Result<Option<String>, String> {
    store::load(&app)
}

#[tauri::command]
async fn tokens_save(app: AppHandle, value: String) -> Result<(), String> {
    store::save(&app, &value)
}

#[tauri::command]
async fn tokens_clear(app: AppHandle) -> Result<(), String> {
    store::clear(&app)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![tokens_load, tokens_save, tokens_clear])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar la app");
}
