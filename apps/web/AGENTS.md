# apps/web

La interfaz de la app en **SvelteKit 3** (Svelte 5 con runes): una SPA estática, la misma para la web y las apps de Tauri. El servidor de Hono (`apps/api`) sirve su build y `/api`.

SvelteKit 3 cambió cosas respecto a lo conocido de la versión 2. Antes de escribir código, revisa https://svelte.dev/docs/kit/migrating-to-sveltekit-3:

- La configuración va en `vite.config.ts` (`sveltekit({ ... })`); no hay `svelte.config.js`.
- `$lib` ya no existe: se usa `#lib/...` (los `imports` del `package.json`) con la extensión del archivo, p. ej. `#lib/queries.ts`.
- `$app/stores` ya no existe: se usa `page` de `$app/state` (sin `$`).
- Es una SPA: `ssr = false`. No se prerenderiza nada, así que `page.url.searchParams` y `window` se pueden leer.

Los tests e2e (`tests/e2e`) buscan por rol y etiqueta: al cambiar un texto o un control, revisa que sigan encontrándolo.

## Rediseño en curso

Antes de tocar la interfaz lee `docs/plan-rediseno.md`: estado de cada sección, decisiones y tokens. El diseño está en `docs/diseno/`. Usa los colores de Tailwind del tema (`text-success`, `text-destructive`, `text-subtle`…), nunca colores fijos, y revisa los cambios en oscuro y en claro.
