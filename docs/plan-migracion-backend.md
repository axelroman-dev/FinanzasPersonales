# Plan: migrar el backend de Next.js a Hono

## Objetivo

Sacar a Next.js del papel de servidor. Al terminar:

- **Backend:** Hono sobre Node + Prisma + `src/lib`, sin ninguna dependencia de Next.
- **Frontend:** Next solo genera un export estático, el mismo para la web, el escritorio y Android. Hono sirve esos archivos y `/api`.
- **Contrato de la API intacto:** mismas rutas, mismos códigos de estado, mismo JSON. El frontend no se entera, salvo el login web (fase 3).

Cada fase es un PR que se puede fusionar y publicar por separado. La app funciona igual al final de cada una.

## Estado actual y siguiente paso

Actualizar esta sección con cada PR del plan.

- **Hecho:** la migración del backend (fases 0 a 5). La API y el servidor son Hono (`src/server`); Next solo genera la interfaz, un export estático que es el mismo para la web y las apps de Tauri.
- **Hecho:** el frontend en SvelteKit con el mismo diseño (`apps/web-svelte`; ver «Migración del frontend»). Next ya no está en el repo. Lo que sigue es el rediseño.
- **Hallazgos de la fase 0, corregidos después de migrar** (con sus tests de contrato ajustados a propósito):
  - El filtro de fechas de `GET /api/transactions` usa días locales (`from` a las 00:00 y `to` a las 23:59:59.999 locales), como se guardan los movimientos. El job de contrato del CI corre con `TZ=America/Mexico_City` para que estos errores se noten.
  - Las categorías principales ya no se pueden repetir (409): el índice único usa `NULLS NOT DISTINCT`. La migración renombra las repetidas que hubiera (`Nombre (2)`…).
- **Cómo se trabaja:** un PR por grupo contra `main`, cada uno con los tests de contrato en verde contra `next dev` y contra el build (`npm run build` + `.next/standalone/server.js`). Los tests de contrato no se cambian para que pasen. Solo se ajustan cuando se corrige a propósito un hallazgo de la fase 0, y eso se anota aquí.

## Punto de partida

- 45 `route.ts` en `src/app/api` (unas 2 800 líneas). La lógica ya vive en `src/lib`.
- Desde #106 las páginas no leen datos en el servidor: todo pasa por `/api`.
- Lo que ata el backend a Next:
  - `src/proxy.ts`: CORS, filtro de auth, rutas públicas, «debes cambiar la contraseña» y redirecciones de páginas.
  - `src/instrumentation.ts`: admin del sistema, verificación del correo y cobros automáticos de suscripciones.
  - `src/lib/auth.ts`: `headers()` de `next/headers`, `cache()` de React y `auth()` de NextAuth.
  - `src/lib/api-route.ts`: `withUser`/`withAdmin` con `NextResponse`.
  - `src/lib/admin.ts`: `unstable_cache`/`revalidateTag`.
  - `src/auth.ts` + `api/auth/[...nextauth]` + `src/app/session-expired`: la sesión web por cookie (NextAuth v5 beta).
- Los tests (vitest) son de `src/lib`. **No hay tests de las rutas.**

## Fase 0: tests de contrato

La red de seguridad de todo el plan: se escriben contra la API actual y deben seguir pasando, sin cambios, después de cada fase.

- Tests HTTP contra un servidor corriendo (`API_URL`), con una base de datos de prueba y datos sembrados (un usuario, un admin, un usuario con `mustChangePassword`).
- Por cada recurso: códigos de estado, forma del JSON (esquemas zod, no snapshots completos) y efectos (crear → listar → editar → borrar).
- Transversales:
  - 401 sin sesión, 403 para no-admin y `MUST_CHANGE_PASSWORD`.
  - Preflight CORS.
  - Las dos formas de sesión: Bearer y cookie.
  - Subida de adjuntos (multipart), import y export.
- CI: servicio de Postgres en `ci.yml`, más un job que levanta la app y corre los tests de contrato.

**Hecho** en `tests/contract` (`npm run test:contract`, job `contract` de CI). Lo que los tests encontraron en la API actual y que conviene corregir al migrar (los tests lo documentan sin fijarlo):

- Las rutas con `requireUser()`/`requireAdmin()` dentro de un `try/catch` atrapan el `redirect` y responden **500**. Pasa con un usuario normal en las de admin (y **307** a `/` en `admin/mail-test`) y con un usuario desactivado que aún tiene un token válido. Con los middlewares de Hono (fase 1) deben ser 401/403 como en `withUser`/`withAdmin`. **Corregido** al migrar cada grupo; desde el grupo 5 (`admin/*`) los tests exigen 403.
- El filtro `to=` de `GET /api/transactions` lee la fecha en UTC y luego pone 23:59 en hora local. Con el servidor en una zona detrás de UTC (p. ej. México) deja fuera el último día. En Docker (UTC) no se nota. **Corregido después de la fase 5.**
- `POST /api/categories` permite dos principales con el mismo nombre: el índice único no considera iguales dos `parentId` nulos. Entre subcategorías sí responde 409. **Corregido después de la fase 5.**

## Fase 1: Hono dentro de Next y el primer recurso

- Se agregan `hono` y `@hono/zod-validator`, y el código nuevo va en `src/server/`: la app Hono, las rutas por recurso y los middlewares.
- Una ruta comodín `src/app/api/[[...route]]/route.ts` le entrega las peticiones a Hono. Next prioriza los `route.ts` específicos sobre el comodín, así que **un endpoint se migra borrando su `route.ts`** y lo que no se migró sigue igual.
- `getCurrentUser` deja de depender de `next/headers`: recibe la petición (o sus headers), y el `cache()` de React pasa a un memo por petición en el contexto de Hono. Mientras convivan los dos mundos, la cookie de NextAuth se sigue leyendo con `auth()`.
- `withUser`/`withAdmin` pasan a middlewares de Hono con las mismas respuestas: `401 {error: "Unauthorized"}`, `403 {error: "Forbidden"}` y `500 {error: "Error del servidor"}`.
- `proxy.ts` sigue aplicando CORS y el filtro de auth mientras Hono viva dentro de Next. Sus reglas se portan a un middleware de Hono con sus propios tests, listo para la fase 5.
- **Primer recurso:** `categories` y `categories/month-totals`. Sirve para validar el patrón completo antes de repetirlo.

**Hecho.** Cómo quedó:

- `src/server/app.ts`: la app (`basePath("/api")`) con 404 en JSON (`{error: "No encontrado"}`), 405 con `Allow` para un método no registrado (como Next) y `onError` → `500 {error: "Error del servidor"}`.
- `src/server/middleware/session.ts`: `requireUser`/`requireAdmin` dejan el usuario en `c.var.user`. La sesión sale de `userFromHeaders` (`lib/auth.ts`, ya sin `next/headers` para el Bearer) y se memoriza en el contexto. `getCurrentUser` sigue igual para las rutas de Next que quedan.
- `src/server/validate.ts`: `jsonBody(schema, {details?})`. No se usó `@hono/zod-validator`: el validador de Hono toma el body como `{}` si falta el `Content-Type`, y las rutas actuales leen el JSON siempre.
- `src/server/middleware/cors.ts` y `api-gate.ts`: el CORS y el filtro de `proxy.ts`, con tests, sin montar todavía. Las listas de rutas públicas y permitidas durante el cambio de contraseña viven en `lib/api-access.ts` y las usan los dos.
- Diferencias con el contrato anterior, todas en casos de error: un JSON mal formado responde 400 en vez de 500, y un usuario desactivado con token válido recibe 401 en vez de 500.

**Para migrar un recurso** (fase 2): crear `src/server/routes/<recurso>.ts` con `requireUser`/`requireAdmin` y `jsonBody`, conservando los mensajes de error; registrarlo en `app.ts`; borrar sus `route.ts`; correr los tests de contrato contra `next dev` y contra el build.

## Fase 2: el resto de los recursos

Un PR por grupo, ordenados de menos a más delicados:

1. `accounts`, `wishlist`, `subscriptions` **(hecho)**
2. `transactions`, `transactions/form-options`, adjuntos (`transactions/[id]/attachments`, `attachments/[id]`): multipart y archivos cifrados **(hecho)**
3. `dashboard`, `reports`, `rates` **(hecho)**
4. `me`, `profile/*` (incluye `profile/export`, `profile/clear`, `profile/delete`) **(hecho)**
5. `admin/*`: usuarios, ajustes, stats, export, mail-test, update. Aquí `unstable_cache` de `lib/admin.ts` pasa a un caché en memoria con invalidación explícita. **(hecho)** El caché vive en `globalThis` para que lo compartan las rutas que siguen en Next.
6. Rutas públicas: `public/config`, `register/*`, `password/*`, `invite/accept`, `import` **(hecho)**
7. `token`, `token/refresh`, `token/revoke`: el login de las apps nativas. Va último porque, si se rompe, nadie entra. **(hecho)** El límite de intentos del login sigue siendo por IP y correo, después de validar el body.

Al cerrar la fase solo queda en `src/app/api` el `[...nextauth]` de la web.

## Fase 3: la web pasa a tokens y se elimina NextAuth

- La web usa el mismo flujo que las apps: `POST /api/token` en el login.
  - El **refresh token** va en una cookie `httpOnly`, `Secure`, `SameSite=Strict`, con `path=/api/token`. Así JavaScript no lo ve y solo viaja a la renovación.
  - El **access token** vive en memoria. Al recargar la página se pide uno nuevo con la cookie.
- En el cliente: un `AuthAdapter` para la web, junto al de `token-auth.ts`.
- Las redirecciones de páginas de `proxy.ts` (`pageRules`) pasan al cliente, como ya funcionan en la app nativa, que no tiene `proxy`.
- `session-expired` pasa a ser una acción del cliente: revocar, borrar la cookie e ir a `/login`.
- Se borran `src/auth.ts`, `api/auth/[...nextauth]`, `next-auth` y `@auth/prisma-adapter`.
- Variables de entorno: se mantienen los nombres actuales (`AUTH_SECRET`, `NEXTAUTH_URL` para los enlaces de correo) o se aceptan los viejos como alias. Un servidor existente no debe tener que cambiar su `.env`.
- **Efecto visible:** las sesiones web abiertas se cierran una vez al actualizar. Hay que anotarlo en la release.

**Hecho.** Cómo quedó:

- `/api/token`, `/api/token/refresh` y `/api/token/revoke` aceptan el encabezado `X-Web-Session: 1` (ver `lib/web-session.ts`). Con él, el refresh token va en la cookie `finanzas_refresh` (`httpOnly`, `SameSite=Strict`, `path=/api/token`, 30 días) y nunca en el cuerpo. Sin él, el contrato de las apps no cambia.
  - `Secure` solo cuando la petición llega por HTTPS (`X-Forwarded-Proto` o la URL). Si se pusiera siempre, un servidor en la LAN por `http://` no podría guardar la cookie.
  - El encabezado propio es además la defensa contra CSRF: desde otro origen obliga a un preflight, y CORS no lo permite.
- Cliente: `token-auth.ts` tiene un modo web (`refreshCookie`). El access token vive en memoria y al cargar la página se pide con la cookie. Las pestañas renuevan de a una (`navigator.locks`), porque el refresh token es de un solo uso y reusarlo anula la sesión. Al cerrar sesión se avisa a las otras pestañas (`BroadcastChannel`).
- Las redirecciones de `proxy.ts` pasaron al cliente: `AppShell` (contraseña por cambiar y bienvenida, como ya hacía), la sesión perdida manda a `/login?callbackUrl=…`, y el login con una sesión vigente manda a la app. Los recibos se muestran desde un `blob:` también en la web.
- **Adelantado de la fase 5:** se borró `src/proxy.ts` y se montaron en Hono los middlewares de CORS y del filtro de sesión de la fase 1. El comodín también le entrega OPTIONS a Hono.
- Se borraron `src/auth.ts`, `api/auth/[...nextauth]`, `session-expired`, `lib/api-route.ts`, `types/next-auth.d.ts`, `next-auth` y `@auth/prisma-adapter`. `lib/auth.ts` ya no importa nada de Next.
- Las variables no cambian: `NEXTAUTH_SECRET` (o `AUTH_SECRET`) firma los tokens y `NEXTAUTH_URL` arma los enlaces de los correos.
- **Tests de contrato:** se reemplazaron a propósito los de la cookie de NextAuth por los de la cookie del refresh token. Las rutas `/api/auth/*` ahora responden 401 como cualquier ruta no pública.

## Fase 4: servidor propio

- `src/server/index.ts` con `@hono/node-server`:
  - Al arrancar hace lo que hoy hace `instrumentation.ts`: admin del sistema, aviso de adjuntos y correo, y cobros de suscripciones.
  - Sirve el export estático (`serveStatic`) con la misma convención de `trailingSlash` y su 404, más `/api`.
  - Aplica el middleware de CORS y auth de la fase 1.
- Build: `esbuild` empaqueta el servidor en `dist/server.js`, con Prisma como externo.
- Revisar `rate-limit.ts`: en memoria sirve mientras haya un solo proceso, igual que hoy.
- **Docker:** la imagen corre `node dist/server.js` con el export estático al lado, en vez del `standalone` de Next. Se mantienen el puerto 3000, el healthcheck y las variables.
- **Desarrollo:** `npm run dev` levanta el servidor (`tsx watch`, `:3000`) y `next dev` en paralelo. Falta decidir cómo llega `next dev` a la API: un proxy en desarrollo, o `NEXT_PUBLIC_API_URL` con CORS como ya hace `dev:native`. Ojo con la cookie del refresh entre puertos.

**Hecho.** Cómo quedó:

- `src/server/index.ts`: la API en `/api` y, con `STATIC_DIR`, el export de la web (`src/server/static.ts`: `trailingSlash` con redirección 308, el `404.html` con estado 404, caché de un año para `/_next/static` y `no-cache` para el HTML). Escucha en `PORT` y `LISTEN_HOST` (no `HOSTNAME`, que la shell ya define). Con SIGTERM termina lo que está en curso y cierra Prisma.
- El arranque pasó a `src/server/startup.ts`; `instrumentation.ts` lo llama solo si Next es el servidor (`next dev` sin proxy, o el standalone que todavía se puede generar).
- Sin un proxy inverso delante no llega `X-Forwarded-For`, y los límites de intentos contaban a todos como el mismo cliente: el servidor lo agrega con la IP de la conexión, como hacía Next. `rate-limit.ts` sigue en memoria (un solo proceso).
- Build: `npm run build` = `build:web` (`NEXT_OUTPUT=export`, en `.next-web`) + `build:server` (`esbuild`, `dist/server.cjs`; quedan fuera Prisma y sharp, que traen binarios nativos). Para no meter React y los íconos en el servidor, los nombres de los íconos de categoría pasaron a `lib/category-icon-names.ts` (de 5 MB a 1.5 MB).
- **Docker:** la imagen corre `dist/server.cjs` con la web en `/app/web`. Instala aparte, con las versiones exactas del build, `@prisma/client`, `prisma`, `sharp` y `tsx` (para el `start.sh`). Siguen el puerto 3000, el healthcheck, las variables y el `start.sh` (migraciones y seed).
- **Desarrollo:** `npm run dev` (`scripts/dev.mjs`) levanta el servidor con `tsx watch` en `:3001` y `next dev` en `:3000`, que le pasa `/api` con un rewrite (`API_PROXY`). La web y la API comparten origen, así que la cookie del refresh funciona igual que en producción. 
- **Tests de contrato:** `npm run test:contract:server` levanta el servidor de Hono con `tsx`, y CI prueba el compilado (`dist/server.cjs`). Se probaron también contra la imagen de Docker. No cambió ningún test.


## Fase 5: quitar el backend de Next

- Se borran `src/app/api` y `src/instrumentation.ts` (`src/proxy.ts` y `lib/api-route.ts` ya se fueron en la fase 3). El rewrite de `API_PROXY` (desarrollo) se queda.
- `next.config.js`: solo `output: "export"`. Desaparece el modo `standalone` y la diferencia web/nativa (`NEXT_PUBLIC_TARGET`): un solo build.
- CI: un solo build del frontend, más el build y los tests de contrato del servidor.
- README: desarrollo, Docker y variables.
- Comprobar que `next` ya no aparezca en ningún import de `src/server` ni de `src/lib`.

**Hecho.** Cómo quedó:

- Se borraron el comodín `src/app/api/[[...route]]` y `src/instrumentation.ts`. En `src/server` y `src/lib` no queda ningún import de `next`.
- `next.config.js`: siempre `output: "export"` en `.next-web`. En desarrollo (`API_PROXY`) no se exporta porque Next no permite rewrites con el export, y se usa `skipTrailingSlashRedirect` para que `trailingSlash` no le agregue la barra a `/api/...` antes del rewrite.
- **Un solo build** para la web y las apps: `IS_NATIVE` (fijado al compilar) pasó a `isNative()` / `useIsNative()` en `lib/platform`, que miran `__TAURI_INTERNALS__` al ejecutar. El hook da `false` al prerenderizar y al hidratar, como el HTML del export. Las peticiones que dependen de tener servidor elegido miran `isNative()` directamente para no salir en ese primer render. `viewport-fit=cover` queda siempre (los `--safe-*` valen 0 en un navegador de escritorio).
- Tauri: `frontendDist` es `.next-web` y `tauri dev` levanta `npm run dev` y carga `http://localhost:3000`, con recarga en caliente y sin CORS (mismo origen). Sin servidor guardado, en ese caso sugiere ese mismo origen. Se quitaron `dev:native` y `build:native`; `android:dev` usa `build:web`.
- CI: un solo build (`npm run build`: interfaz y servidor) y los tests de contrato contra `dist/server.cjs`. Los tests de contrato también pasan a través del proxy de `npm run dev`.


## Fase posterior: monorepo

No es parte de la migración del backend: va después de la fase 5, cuando Hono ya corre como servidor aparte. Hacerlo antes de la fase 3 complicaría la migración en curso.

**Estructura:**

```
apps/
  api/        Hono + Prisma (lo que hoy es src/server y src/lib)
  web/        el frontend estático (hoy Next; después SvelteKit)
  desktop/    Tauri, que empaqueta el build de apps/web
  mobile/     opcional, Flutter (ver más abajo)
packages/
  design-tokens/   la fuente única del diseño
  api-client/      el cliente de la API generado
tests/contract/    los tests de contrato, sin cambios
```

Los proyectos de JS se manejan con workspaces de npm o pnpm. Flutter, si llega, vive en el mismo repo con sus propias herramientas.

**Orden:**

1. **Mover sin cambiar nada:** `src/server` y `src/lib` a `apps/api`, el frontend a `apps/web` y `src-tauri` a `apps/desktop`. Ajustar CI, Docker y release-please. Los tests de contrato y los unitarios deben pasar igual.
2. **Contrato en OpenAPI:** las rutas de Hono pasan a `@hono/zod-openapi`, que genera la especificación desde los mismos esquemas zod. De ahí sale `packages/api-client`, con el cliente tipado en TS para la web y, si hace falta, en Dart para Flutter.
3. **Tokens de diseño:** `packages/design-tokens` guarda en un JSON (formato estándar de *design tokens*) los colores, la tipografía, los espacios, los radios y las sombras. Style Dictionary genera desde ahí las variables CSS y la configuración de Tailwind (y un `ThemeData` de Dart si hay Flutter). Junto a los tokens va un **`DESIGN.md`** con las reglas que un JSON no captura: formularios, diálogos o pantallas completas, estados vacíos y de error, textos y tono. Se menciona desde `AGENTS.md`/`CLAUDE.md` para que los agentes lo sigan. Este paso conviene hacerlo antes del rediseño (o como su primer paso), para que el diseño nuevo nazca en los tokens.

**Paso 1, hecho.** Cómo quedó:

- Workspaces de npm: `apps/api` (`@finanzas/api`), `apps/web` (`@finanzas/web`), `apps/desktop` (`@finanzas/desktop`, con `src-tauri` adentro) y `packages/shared` (`@finanzas/shared`). Los tests de contrato y `scripts/dev.mjs` quedan en la raíz, igual que los comandos.
- `src/lib` se repartió según quién importa cada archivo: lo que solo usa el servidor va a `apps/api/src/lib`, lo que solo usa la interfaz a `apps/web/src/lib` y los 14 que usan los dos a `packages/shared`.
- **Imports:** la API y lo compartido se importan por nombre de paquete (`@finanzas/api/lib/db`, `@finanzas/shared/currencies`), que resuelve igual desde cualquier workspace (los paquetes exportan `./*` → `./src/*.ts`, sin compilar). Solo la web conserva `@/`. La web importa de `@finanzas/api` únicamente tipos (los DTO), hasta que llegue el cliente OpenAPI del paso 2.
- Un cambio fuera de lo mecánico: `transaction-form-options` (API) comprobaba su resultado con `satisfies` contra un tipo de la interfaz. Se quitó, porque la API no puede depender de la web; los tests de contrato cubren esa respuesta.
- La versión de la app sigue en el `package.json` de la raíz (release-please); Next, el build del servidor y Tauri la leen de ahí. `prisma` en el `package.json` de la raíz apunta al schema, así que `npx prisma …` sigue funcionando desde la raíz.
- Typecheck por workspace (`npm run typecheck`), un solo Vitest y un solo ESLint en la raíz. La imagen de Docker sigue con la misma forma por dentro.

**Móvil con Flutter (opcional):**

- Se decide más adelante. Mientras tanto, Android sigue con Tauri (#116), con el mismo código de interfaz que la web y el escritorio.
- **A favor:** sensación nativa, buen rendimiento, recarga en caliente en el teléfono y un camino más directo a iOS (que igual necesita macOS).
- **En contra:** cada pantalla, función y arreglo de interfaz se escribe dos veces (Svelte y Dart), y se rehace lo que ya resuelve la app de Tauri (sesión segura, barras del sistema, teclado).
- Con el monorepo, el cliente OpenAPI y los tokens listos, agregar `apps/mobile` no obliga a reestructurar nada.

## Migración del frontend a SvelteKit

La interfaz nueva vivió en `apps/web-svelte` junto a la de Next hasta tener paridad; entonces se cambió y se borró `apps/web`. Se portó con el mismo diseño (las mismas clases de Tailwind y el mismo tema), y el rediseño va después.

**Esqueleto, hecho.** Cómo quedó:

- **SvelteKit 3** (Svelte 5 con runes, Vite 8). En SvelteKit 3 la configuración va en `vite.config.ts` (ya no hay `svelte.config.js`), `$lib` se reemplaza por `#lib` (los `imports` del `package.json`, con la extensión del archivo) y `$app/stores` por `$app/state`. Pide TypeScript 6, que se instala solo en ese workspace: el resto del repo sigue con 5.9.
- **SPA estática:** `ssr = false` y `trailingSlash = "always"` en el layout raíz, y `adapter-static` con `fallback: "index.html"`. El servidor de Hono sirve `index.html` para cualquier ruta que no sea un archivo cuando la carpeta no trae `404.html` (así distingue la SPA del export de Next), y guarda en caché un año lo de `/_app/immutable`.
- **`packages/client` (`@finanzas/client`):** lo que no depende de React salió de `apps/web/src/lib` para que lo usen las dos interfaces: el cliente de la API, la sesión con tokens, el servidor y el llavero de las apps nativas, el correo recordado, las sugerencias de descripción y las utilidades.
- **Componentes:** bits-ui (los equivalentes de Radix: diálogo, casilla, tooltip), `@lucide/svelte` y TanStack Query para Svelte, con las mismas llaves de consulta que la web. Inter se incluye en `lib/fonts`: los mismos archivos que next/font baja de Google Fonts (la versión de fontsource tiene otras métricas).
- **Hecho:** el login, el marco de la app (la barra lateral con el menú del móvil, el modo colapsado y la confirmación al cerrar sesión) y la protección de las páginas. Las secciones muestran solo su título por ahora.
- **Paridad:** mientras duró la migración, los mismos tests e2e corrieron contra las dos interfaces, también en el CI, y cada pantalla se comparó en capturas con la de Next.
- **TanStack Query para Svelte** avisa por defecto solo de las propiedades que ya se leyeron. Una plantilla que corta antes (`!me.data || !accounts.data`) nunca lee las demás, y si esa respuesta llega primero la página se queda cargando. Por eso el cliente usa `notifyOnChangeProps: "all"`.

**Secciones portadas:**

- **Cuentas:** el listado por tipo con subtotales, la tarjeta de crédito (disponible, % usado, corte y pago), crear, editar y eliminar escribiendo el nombre. Trajo el diálogo de confirmación global (`confirm()` de `#lib/confirm.svelte.ts`), el selector, la tarjeta, la insignia, la barra de progreso y las reglas de los campos numéricos (ahora en `@finanzas/client/number-input`, compartidas). El botón «Pagar tarjeta» llegó con movimientos.
- **Movimientos:** la lista agrupada por día con los totales del día (tabla en escritorio y tarjetas en móvil), los filtros en la URL (fechas, tipo, cuenta y categoría) y el formulario completo: gasto, ingreso, transferencia y pago de tarjeta, MSI, monto en otra moneda con el tipo de cambio, sugerencias de descripción, categoría y recibos (subirlos, verlos y borrarlos). Trajo el selector con búsqueda (`Combobox`, con los de cuenta y categoría), el calendario, los selectores de fecha y de fecha y hora, y la subida de recibos en `@finanzas/client/attachments`, compartida.
- **Dashboard:** el balance real con su desglose, los indicadores, el flujo del mes, los próximos cortes y pagos, y los subtotales por tipo de cuenta. La gráfica es un `BarChart` propio en SVG (`lib/components/charts`) que copia el aspecto de recharts: las marcas del eje Y salen del mismo algoritmo (`niceTicks`, de recharts-scale) y las que caben en cada eje, del mismo cálculo (`preserveEndTicks`, el «preserveEnd» de recharts); los dos se compararon con recharts en miles de casos. El pastel de reportes irá igual.
- **Suscripciones:** el resumen del mes (total activo, pagado, pendiente y el balance después de pagar), la lista con su estado y próximo cobro, y el formulario (mensual o anual, otra moneda que la cuenta, categoría, activa). El `Select` ganó las flechas de desplazamiento de Radix cuando la lista no cabe.
- **Wishlist:** el resumen (total, por comprar y en precio objetivo), la lista con la tienda del link, el cambio de precio y los comprados aparte, y el formulario (link, precio con su moneda, objetivo y comprado).
- **Categorías:** la barra lateral con el total del mes (en móvil, un selector agrupado), el panel con los KPIs y la tabla de subcategorías, los menús de opciones (editar, ocultar, eliminar o «En uso») y el formulario con color e icono. Componentes nuevos de menú desplegable sobre bits-ui.
- **Reportes:** el rango en la URL con los atajos de meses, los totales del período, los ajustes sin registrar y el desglose por categoría con sus subcategorías. La dona es un SVG propio (`DonutChart.svelte` y `pie.ts`) con la geometría de recharts: sus trazos coinciden con los de Next a menos de 0.002 px.
- **Perfil:** nombre, monedas y proveedor del tipo de cambio, cambio de contraseña, exportar e importar mis datos y la zona de peligro. `ChangePasswordForm` (en `components/auth`) y `CurrencySettingsForm` (con su modo de bienvenida) quedan listos para las páginas sin sesión. En Svelte la tarjeta del usuario se resalta en `/profile`, como pretendía Next (allí `usePathname` trae la barra final y nunca coincide).
- **Administración:** el layout con la guarda de admin, los conteos, la lista de usuarios (tabla y, en móvil, tarjetas) con su menú de acciones y la creación por invitación o con contraseña temporal, y los ajustes (registro, correo con su prueba, exportar e importar todo el sistema). Componentes nuevos: `Switch` y `DropdownMenuLabel`. Como en el perfil, Svelte resalta «Panel admin» en `/admin/`, lo que Next pretendía y no logra por la barra final.
- **Páginas sin sesión:** registro (con el paso del código cuando hay correo), invitación, recuperar y restablecer la contraseña, el cambio obligatorio y la bienvenida. El marco de la app ya navega a esas dos últimas sin recargar. Con esto no queda ninguna página de Next sin portar.
- **Dos detalles de bits-ui frente a Radix:** el diálogo trae en línea `contain: layout`, que recorta y desplaza lo que flota dentro (calendario, listas); `DialogContent` lo quita. Y el contenedor flotante de un popover sin portal es hijo del elemento donde está, así que un `space-y-*` del padre le pone margen: va dentro de un `<div class="contents">`.

**El cambio, hecho:**

- Las apps nativas: el selector de servidor bajo el login (`ServerPicker.svelte`, con el servidor elegido en `#lib/native-server.svelte.ts`). Sin servidor, el marco de la app manda al login y no se pide nada a la API.
- Tauri empaqueta `apps/web-svelte/build`, el Dockerfile copia esa carpeta, `npm run dev` levanta Vite y `npm run build:web` compila SvelteKit. El servidor de Hono solo sirve la SPA (ya no las convenciones del export de Next).
- `NEXT_PUBLIC_API_URL` pasó a `APP_SERVER_URL` y `NEXT_PUBLIC_APP_VERSION` a `APP_VERSION`.
- Se borraron `apps/web`, Next y `eslint-config-next`. ESLint usa `typescript-eslint` y `eslint-plugin-svelte`, y el CI lo corre.
- Después, `apps/web-svelte` pasó a llamarse `apps/web` (`@finanzas/web`), y `NEXTAUTH_SECRET` y `NEXTAUTH_URL` pasaron a `AUTH_SECRET` y `APP_URL` (`apps/api/src/lib/env.ts`). Los nombres viejos siguen funcionando, con un aviso al arrancar.

## Riesgos y cómo se cubren

| Riesgo | Cobertura |
|---|---|
| Cambia sin querer un código de estado o un campo del JSON | Tests de contrato (fase 0) en cada PR. |
| Login roto en la web o en las apps | Token al final de la fase 2. La fase 3 va en su propio PR y se prueba a mano en la web, el escritorio y Android. |
| Cobros de suscripciones duplicados o perdidos al mover el arranque | Hay un solo punto de arranque en cada fase. Probarlo con la base de datos de desarrollo antes de publicar la fase 4. |
| Un servidor en producción que no arranca tras actualizar | Variables compatibles y la imagen con el mismo puerto y volumen. Publicar la fase 4 como versión propia para poder volver a la anterior. |

## Notas sobre el plan completo

- **Orden:** primero el backend (este documento), después el monorepo (fase posterior) y el frontend. Al terminar la fase 5, el frontend es solo una carpeta de estáticos que consume la API, y se puede reemplazar sin tocar el servidor.
- **Frontend nuevo:** SvelteKit con `adapter-static` y `ssr = false` sobre Vite. Sería el mismo build para la web, el escritorio y Android. Con el HMR de Vite configurable (`TAURI_DEV_HOST`) se resuelve la falta de recarga en caliente en Android.
- **Rediseño:** se hace junto con el cambio de framework, así no hay que copiar la interfaz actual. Primero un sistema de diseño (colores, tipografía, componentes) y las pantallas principales, pensando en móvil primero. Luego el esqueleto (auth, cliente de API, navegación) y después pantalla por pantalla, con la interfaz actual funcionando hasta lograr paridad.
- **Tests e2e** (Playwright, en `tests/e2e`) de los flujos clave antes de cambiar el frontend, para validar la paridad: sesión (login, error, recargar, cerrar sesión, recordar el correo), navegación por todas las secciones, cuentas (crear, crédito, editar, eliminar), movimientos (gasto, ingreso, transferencia, editar y eliminar), categorías, el dashboard y suscripciones (crear, desactivar y eliminar) la wishlist (agregar, cambio de precio, comprado y eliminar) y categorías (subcategorías, menús, totales del mes y protección por uso) reportes (rango, totales y la dona) y perfil (nombre, monedas, contraseña, exportar e importar, limpiar y eliminar la cuenta) administración (guarda, usuarios, ajustes y export global) y las páginas sin sesión (registro, invitación, restablecer, cambio obligatorio y bienvenida). Corren contra el servidor de Hono sirviendo una interfaz compilada (`E2E_STATIC_DIR`), así que los mismos tests prueban la de Next y la de SvelteKit. Buscan por rol y por etiqueta (como un lector de pantalla), no por clases: la interfaz nueva debe conservar esos nombres accesibles.
- **Lo que no cambia en todo el plan:** Prisma y el esquema, `src/lib`, Tauri (escritorio y Android) y el contrato de la API.
