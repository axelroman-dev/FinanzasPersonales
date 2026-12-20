import { isNative } from "@finanzas/client/platform";

/**
 * Tema de la interfaz, guardado en este dispositivo. app.html pone la clase
 * .dark antes de pintar con esta misma regla: si cambia aquí, cambia allá.
 */
export type Theme = "dark" | "light" | "system";

const STORAGE_KEY = "finanzas.theme";
/** --background de cada tema: la barra del navegador en el móvil */
const BAR_COLOR = { dark: "#0e0f11", light: "#f6f6f4" };

/** En la app de Android, el puente para el color de los íconos de las barras (MainActivity.kt) */
const androidBars = (window as { FinanzasAndroid?: { setLightBars(light: boolean): void } }).FinanzasAndroid;

/**
 * Una app de Android sin ese puente no puede oscurecer los íconos de las
 * barras, que no se verían sobre un fondo claro: se queda en oscuro.
 */
export const themeLocked = isNative() && /android/i.test(navigator.userAgent) && !androidBars;

const systemLight = window.matchMedia("(prefers-color-scheme: light)");

function read(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "light" || saved === "system" ? saved : "dark";
  } catch {
    return "dark";
  }
}

export const theme = $state({ value: read() });

function apply() {
  const light = !themeLocked && (theme.value === "light" || (theme.value === "system" && systemLight.matches));
  document.documentElement.classList.toggle("dark", !light);
  androidBars?.setLightBars(light);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", light ? BAR_COLOR.light : BAR_COLOR.dark);
}

export function setTheme(value: Theme) {
  theme.value = value;
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Sin almacenamiento: vale hasta recargar
  }
  apply();
}

/** Sigue los cambios del sistema y de otras pestañas. Devuelve cómo dejar de hacerlo */
export function watchTheme(): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY && e.key !== null) return;
    theme.value = read();
    apply();
  };
  apply();
  systemLight.addEventListener("change", apply);
  window.addEventListener("storage", onStorage);
  return () => {
    systemLight.removeEventListener("change", apply);
    window.removeEventListener("storage", onStorage);
  };
}
