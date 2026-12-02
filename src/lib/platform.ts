/**
 * La app se compila para dos destinos: la web (servida por Next, sesión con
 * cookie) y las apps nativas de Tauri (export estático, sesión con token).
 * Se fija al compilar con NEXT_PUBLIC_TARGET=native.
 */
export const IS_NATIVE = process.env.NEXT_PUBLIC_TARGET === "native";
