//! App nativa de Finanzas Personales: muestra el export estático de la web
//! (ver `npm run build:native`), que habla con el servidor por HTTP con
//! tokens Bearer. Aquí solo vive lo que el navegador no puede hacer seguro:
//! guardar la sesión en el llavero del sistema.

use keyring::Entry;

const SERVICE: &str = "finanzas-personales";
const ACCOUNT: &str = "session";

fn entry() -> Result<Entry, String> {
    Entry::new(SERVICE, ACCOUNT).map_err(|e| e.to_string())
}

/// Los tokens guardados (JSON de StoredTokens), o None si no hay sesión
#[tauri::command]
async fn tokens_load() -> Result<Option<String>, String> {
    match entry()?.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
async fn tokens_save(value: String) -> Result<(), String> {
    entry()?.set_password(&value).map_err(|e| e.to_string())
}

#[tauri::command]
async fn tokens_clear() -> Result<(), String> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![tokens_load, tokens_save, tokens_clear])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar la app");
}
