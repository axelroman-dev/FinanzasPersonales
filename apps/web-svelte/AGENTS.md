# apps/web-svelte

La interfaz nueva en **SvelteKit 3** (Svelte 5 con runes), en migración desde `apps/web` (ver `docs/plan-migracion-backend.md`, «Migración del frontend a SvelteKit»). Se porta con el mismo diseño: las mismas clases de Tailwind que el componente de React equivalente.

SvelteKit 3 cambió cosas respecto a lo conocido de la versión 2. Antes de escribir código, revisa https://svelte.dev/docs/kit/migrating-to-sveltekit-3:

- La configuración va en `vite.config.ts` (`sveltekit({ ... })`); no hay `svelte.config.js`.
- `$lib` ya no existe: se usa `#lib/...` (los `imports` del `package.json`) con la extensión del archivo, p. ej. `#lib/queries.ts`.
- `$app/stores` ya no existe: se usa `page` de `$app/state` (sin `$`).
- Es una SPA: `ssr = false`. No se prerenderiza nada, así que `page.url.searchParams` se puede leer.

Los tests e2e (`tests/e2e`) buscan por rol y etiqueta: conserva los mismos nombres accesibles que la versión de React. Al portar una sección, agrega su archivo de tests a `test:e2e:svelte` en el `package.json` de la raíz.
