// Ver https://svelte.dev/docs/kit/types#app.d.ts
declare global {
  namespace App {}
  interface ImportMetaEnv {
    /** Versión de la app (package.json de la raíz), ver vite.config.ts */
    readonly APP_VERSION: string;
  }
}

export {};
