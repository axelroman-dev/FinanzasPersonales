# Finanzas Personales

App web para gestionar finanzas personales: **Next.js** (interfaz), **Hono** (API) y **PostgreSQL**.

## Características principales

- 🔐 **Auth multi-usuario** con tokens (email + password, bcrypt; access token corto y refresh token renovable)
- 👤 **Panel admin** para gestionar usuarios y configuración
- 💰 **Dashboard** con balance real (dinero disponible − deudas − compromisos del mes)
- 🏦 **Cuentas**: débito, crédito (con límite, % de uso, fechas de corte/pago), ahorro, vales de despensa
- 📊 **Subtotales por tipo de cuenta**
- 🔄 **Movimientos**: gastos, ingresos, transferencias con filtros (fechas, tipo, cuenta, MSI)
- 💳 **MSI** (Meses Sin Intereses): al registrar una compra MSI, se generan automáticamente las mensualidades
- 📺 **Suscripciones**: total mensual + proyección del balance después de pagar
- 🗂️ **Categorías** y subcategorías personalizables
- 📈 **Reportes** con filtros por periodo
- 📦 **Exportar / importar** datos (admin)

## Stack

- Next.js (App Router) + TypeScript para la interfaz, compilada como sitio estático
- PostgreSQL 16 vía Docker
- Prisma ORM
- Hono para la API y el servidor (`apps/api`, con `@hono/node-server`)
- shadcn/ui + Tailwind CSS (modo oscuro minimalista)
- React Hook Form + Zod
- Recharts

## Setup rápido

```bash
# 1. Instalar dependencias
npm install

# 2. Copiar variables de entorno de desarrollo
cp .env.local.example .env

# 3. Levantar PostgreSQL con Docker
npm run db:up

# 4. Generar cliente Prisma y correr migraciones
npm run prisma:generate
npm run prisma:migrate

# 5. Sembrar datos iniciales
npm run prisma:seed

# 6. Levantar el servidor de desarrollo
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Primer inicio: el admin

La app crea al arrancar un administrador fijo:

- **Email:** `admin@finanzas.local`
- **Contraseña:** la de `ADMIN_PASSWORD` en el `.env` (obligatoria, mínimo 12 caracteres). Sin ella el servidor no arranca.

Su email y nombre no se pueden modificar, ni se puede desactivar, degradar o eliminar. El `.env` es la fuente de verdad de su contraseña: en cada arranque se sincroniza, así que para cambiarla (o recuperarla) se edita `ADMIN_PASSWORD` y se reinicia el servidor.

El registro público está desactivado por defecto; se puede activar en *Configuración*.

## Adjuntos (recibos)

Cada movimiento puede tener hasta 10 fotos o PDF de hasta 10 MB. Desde el celular, **Tomar foto** abre la cámara. Para activarlos:

1. Genera una clave con `openssl rand -base64 32` y ponla en `ATTACHMENTS_KEY` en el `.env`.
2. En Docker, crea la carpeta del volumen con el dueño correcto:
   ```bash
   sudo mkdir -p ${DATA_PATH}/finanzas/uploads
   sudo chown -R 1001:1001 ${DATA_PATH}/finanzas/uploads
   ```
3. Si usas un reverse proxy, permite subidas de 10 MB o más (en nginx: `client_max_body_size 12m;`).

Sobre los archivos:
- **Cifrado:** se guardan cifrados. Quien copie la carpeta o un respaldo sin la clave no puede abrirlos.
- **Respaldo:** un respaldo completo es **la base de datos + la carpeta `uploads` + `ATTACHMENTS_KEY`**. Si se pierde la clave, los adjuntos no se pueden recuperar.
- **Formatos:** las fotos HEIC no se aceptan. En iPhone, Safari normalmente las convierte a JPEG al subirlas; si no, usa Ajustes › Cámara › Formatos › Más compatible.
- **Exportar / importar:** el export es un `.zip` con `datos.json` y la carpeta `adjuntos/`, con los recibos **descifrados** (para poder restaurarlos en otro servidor con otra clave): guárdalo en un lugar seguro. Al importar, los adjuntos se validan igual que una subida normal. Los `.json` de versiones anteriores se siguen pudiendo importar.
- **Huérfanos:** para limpiar archivos que quedaron sin registro (por ejemplo, tras una caída del servidor):
  ```bash
  docker compose exec app npx tsx scripts/cleanup-attachments.ts          # lista
  docker compose exec app npx tsx scripts/cleanup-attachments.ts --apply  # borra
  ```

## Correo

Con correo configurado, la app:
- **invita a los usuarios nuevos:** el admin pone nombre y email, y la persona recibe un enlace (válido 7 días) para crear su contraseña. La invitación se puede reenviar desde la lista de usuarios;
- permite **recuperar la contraseña** («¿Olvidaste tu contraseña?» en el login, o «Enviar enlace para restablecer contraseña» desde Admin);
- manda **avisos de seguridad** cuando una contraseña cambia;
- **verifica el correo en el registro público** (si está abierto): llega un código de 6 dígitos (válido 15 minutos) y la cuenta se crea hasta escribirlo.

Sin correo, todo lo demás funciona igual: los usuarios nuevos se crean con contraseña temporal y el registro público crea la cuenta sin verificar el correo.

1. Agrega al `.env` los datos SMTP de tu proveedor. Con Hostinger:
   ```bash
   SMTP_HOST=smtp.hostinger.com
   SMTP_PORT=465            # SSL; 587 = STARTTLS
   SMTP_USER=finanzas@tudominio.com
   SMTP_PASSWORD=...
   MAIL_FROM="Finanzas Personales <finanzas@tudominio.com>"
   ```
2. Reinicia la app. En los logs aparece «Correo listo» o el error de conexión.
3. Prueba en **Admin › Configuración › Enviar correo de prueba**.

Para que no lleguen a spam, el dominio necesita registros **SPF, DKIM y DMARC**. Los enlaces de los correos usan `NEXTAUTH_URL`, así que debe ser la URL pública.

En desarrollo, `npm run db:up` también levanta **Mailpit**, un buzón de prueba: con `SMTP_HOST=localhost` y `SMTP_PORT=1026`, los correos se ven en http://localhost:8026 sin enviarse de verdad.

## Comandos útiles

```bash
# ── Desarrollo local ──
npm run dev          # Desarrollo: next dev en :3000 y la API (Hono) en :3001; next dev le pasa /api
npm run dev:svelte   # Lo mismo con la interfaz nueva (SvelteKit, Vite) en lugar de Next
npm run db:up        # Levantar PostgreSQL (docker-compose.dev.yml)
npm run db:down      # Detener PostgreSQL
npm run db:reset     # Reset completo (BORRA DATOS)
npm test             # Tests unitarios (Vitest)
npm run typecheck    # TypeScript de cada workspace

# ── Tests de contrato de la API (tests/contract) ──
# Base aparte, una sola vez (con npm run db:up):
#   docker exec finanzas-dev-postgres createdb -U finanzas finanzas_test
#   DATABASE_URL=postgresql://finanzas:finanzas@localhost:5433/finanzas_test npx prisma migrate deploy
npm run test:contract:server  # Servidor de prueba en :3100 (entorno de tests/contract/server.env)
npm run test:contract         # Tests HTTP contra ese servidor (API_URL para usar otro)

# ── Tests e2e de la interfaz (tests/e2e, Playwright) ──
# Base aparte, una sola vez (con npm run db:up):
#   docker exec finanzas-dev-postgres createdb -U finanzas finanzas_e2e
#   DATABASE_URL=postgresql://finanzas:finanzas@localhost:5433/finanzas_e2e npx prisma migrate deploy
#   npx playwright install chromium
npm run build:web             # La interfaz que se prueba
npm run test:e2e              # Levanta el servidor en :3200 y corre los tests (E2E_STATIC_DIR para otra interfaz)
npm run build:web-svelte && npm run test:e2e:svelte   # Los de las secciones ya migradas, contra la interfaz nueva

# ── Producción (Docker) ──
npm run prod:up      # Descargar la imagen + levantar (docker-compose.yml)
npm run prod:down    # Detener stack
npm run prod:pull    # Solo descargar la imagen
npm run prod:logs    # Tail de logs del contenedor app
npm run prod:reset   # Detener + descargar la imagen + levantar

# ── Prisma ──
npm run prisma:generate  # Generar cliente Prisma
npm run prisma:migrate   # Crear/aplicar migraciones
npm run prisma:seed      # Ejecutar seed (idempotente)
npm run prisma:studio    # UI de Prisma para ver la DB

# ── App nativa (Tauri) ──
npm run tauri dev    # App de escritorio contra el servidor de desarrollo
npm run tauri build  # Instaladores (deb, rpm, AppImage / dmg / msi según el SO)

# ── Setup completo ──
npm run setup        # install + db + migrate + seed
```

## App de escritorio y móvil (Tauri)

La app nativa es la misma interfaz, el mismo sitio estático que sirve el servidor (`npm run build:web`) y empaquetada con [Tauri](https://tauri.app) en `apps/desktop/src-tauri/`. No lleva base de datos: habla por HTTP con tu servidor (el de Docker), así que los datos son los mismos que en la web.

- **Sesión:** tokens (`/api/token`), igual que la web: un access token de 15 minutos y un refresh token de 30 días que se renueva solo. En la web el refresh token va en una cookie httpOnly que solo viaja a `/api/token`; en la app se guarda en el llavero del sistema (Keychain, Credential Manager o Secret Service). En Android, que no tiene llavero para apps, va a un archivo en los datos privados de la app (solo ella lo puede leer) y las copias de seguridad están desactivadas para que no salga del teléfono.
- **Servidor:** se elige en la pantalla de inicio de sesión (como el servidor propio de Bitwarden) y se puede cambiar con «Cambiar»; al cambiarlo se cierra la sesión del anterior. Antes de guardarlo la app comprueba que ahí haya un servidor de Finanzas Personales que la acepte. Debe usar `https://`: `http://` solo se acepta en `localhost`, para desarrollo (además de que la contraseña viajaría sin cifrar, en macOS y Linux el WebView bloquea `http://` desde la app). Para probar desde otro equipo o el celular, sirve el servidor con HTTPS, por ejemplo con un proxy como Caddy o con Tailscale. `NEXT_PUBLIC_API_URL` al compilar es solo la dirección sugerida.
- **CORS:** el servidor debe aceptar el origen de la app en `CORS_ORIGINS`: `tauri://localhost` (Linux y macOS) y `http://tauri.localhost` (Windows y Android).

Requisitos: [Rust](https://rustup.rs) y las [dependencias de sistema de Tauri](https://tauri.app/start/prerequisites/) (en Linux, WebKitGTK 4.1).

```bash
# Desarrollo: levanta `npm run dev` y abre la app sobre http://localhost:3000
# (con recarga en caliente). Sugiere ese mismo servidor, sin CORS: es el mismo origen
npm run tauri dev

# Instaladores (el servidor se elige al abrir la app; la variable lo sugiere)
NEXT_PUBLIC_API_URL=https://finanzas.midominio.com npm run tauri build
```

### Android

El proyecto de Android vive en `apps/desktop/src-tauri/gen/android` (generado con `tauri android init` y con cambios propios: tema oscuro, barras del sistema, teclado y sin copias de seguridad). iOS necesita macOS y Xcode, así que no se compila desde Linux.

Requisitos: Android SDK con NDK, un JDK y los targets de Rust para Android (`tauri android init` los instala). Tauri necesita estas variables en el shell:

```bash
export ANDROID_HOME=$HOME/Android/Sdk
export NDK_HOME=$ANDROID_HOME/ndk/<versión>
export JAVA_HOME=/usr/lib/jvm/java-25-openjdk   # o el JBR de Android Studio
```

Para probar con el teléfono (USB o adb por Wi-Fi) o el emulador, sin HTTPS, se usa un túnel de adb: así la app llega al servidor como `http://localhost:3000`, que sí se acepta.

```bash
CORS_ORIGINS=http://tauri.localhost npm run dev   # servidor, en una terminal
adb reverse tcp:3000 tcp:3000                     # el localhost:3000 del teléfono es esta computadora
npm run android:dev                               # compila, instala y abre la app (con logs)
```

`android:dev` instala el export estático, sin recarga en caliente: con Next 16 la página de desarrollo no arranca detrás del proxy de Tauri en Android (no pasa WebSockets y queda en negro). Tras un cambio en la interfaz, vuelve a correrlo; para iterar rápido en el diseño usa la web o `npm run tauri dev`, que son la misma interfaz.

```bash
# APK de release, sin firmar (universal; ver tauri android build --help para AAB y arquitecturas)
NEXT_PUBLIC_API_URL=https://finanzas.midominio.com npm run android:build
```

Para instalar un APK de release en el teléfono hay que firmarlo: ver [firmar apps de Android](https://tauri.app/distribute/sign/android/).

## Variables de entorno

Hay dos plantillas: `.env.local.example` (desarrollo local) y `.env.prod.example` (Docker/producción).

| Variable | Dónde | Descripción |
|---|---|---|
| `DATABASE_URL` | Desarrollo | URL de conexión a PostgreSQL. En producción la arma `docker-compose.yml` a partir de `DB_PASSWORD` |
| `DB_PASSWORD` | Producción | Password de PostgreSQL |
| `NEXTAUTH_SECRET` | Ambos | Genera con `openssl rand -base64 32` |
| `NEXTAUTH_URL` | Ambos | URL base (ej. `http://localhost:3000`) |
| `ADMIN_PASSWORD` | Ambos | Contraseña de `admin@finanzas.local` (obligatoria, mínimo 12 caracteres) |
| `ATTACHMENTS_KEY` | Ambos | Clave para cifrar los adjuntos (opcional; sin ella están desactivados). Genera con `openssl rand -base64 32` |
| `ATTACHMENTS_DIR` | Ambos | Carpeta de adjuntos (opcional; por defecto `./data/uploads`, en Docker `/app/data/uploads`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Ambos | Correo (opcional; sin `SMTP_HOST` está desactivado). Ver [Correo](#correo) |
| `BANXICO_TOKEN` | Ambos | Token del SIE de Banxico compartido por todos los usuarios (opcional; si no, cada uno escribe el suyo en Mi perfil) |
| `EXCHANGE_RATES_URL` | Ambos | Otra instancia de Frankfurter para el proveedor «Banco Central Europeo» (opcional) |
| `ALLOW_PRIVATE_RATE_URLS` | Ambos | `true` deja que una URL personalizada de tipos de cambio apunte a la red local (opcional; solo si confías en todos los usuarios) |
| `TZ` | Producción | Zona horaria del servidor (por defecto `America/Mexico_City`) |
| `DATA_PATH` | Producción | Carpeta del host donde se guardan los datos de PostgreSQL y los adjuntos (por defecto `/data`) |
| `IMAGE_TAG` | Producción | Versión de la imagen a usar (por defecto `latest`) |
| `CORS_ORIGINS` | Ambos | Orígenes de la app nativa que pueden llamar a la API, separados por comas (opcional). Ver [App de escritorio y móvil](#app-de-escritorio-y-móvil-tauri) |
| `NEXT_PUBLIC_API_URL` | App nativa | Servidor sugerido en la app de Tauri (opcional, solo al compilarla; el usuario lo puede cambiar) |

## Estructura

Un monorepo con workspaces de npm. Los comandos (`npm run dev`, `build`, `test`…) se corren desde la raíz.

```
apps/
├── api/                      # @finanzas/api: la API y el servidor (Hono + Prisma)
│   ├── src/server/           # Servidor, rutas y middlewares (CORS, sesión)
│   ├── src/lib/              # Lógica: balance, MSI, suscripciones, correo, adjuntos, export/import…
│   ├── prisma/               # Schema, migraciones y seed
│   └── scripts/              # Build del servidor, start.sh de Docker, limpieza de adjuntos
├── web/                      # @finanzas/web: la interfaz (Next, export estático)
│   └── src/
│       ├── app/              # Páginas: login, registro, (app)/ con el menú lateral…
│       ├── components/       # ui/ (shadcn) y una carpeta por sección
│       ├── hooks/
│       └── lib/              # Consultas (TanStack Query) y plataforma
├── web-svelte/               # @finanzas/web-svelte: la interfaz nueva (SvelteKit, SPA estática), en migración
└── desktop/                  # @finanzas/desktop: Tauri (escritorio y Android) en src-tauri/
packages/
├── shared/                   # @finanzas/shared: lo que usan la API y las interfaces (monedas, filtros, rutas…)
└── client/                   # @finanzas/client: lo que comparten las interfaces sin framework (cliente de la API, sesión, tokens)
tests/contract/               # Tests de contrato de la API
tests/e2e/                    # Tests e2e de la interfaz (Playwright)
scripts/dev.mjs               # npm run dev: Hono y next dev (o Vite) juntos
```

## Fórmula del balance real

```
Balance real =
  (suma débitos + ahorro)
  − (suma deuda usada en créditos)
  − (total suscripciones activas del mes)
  − (total mensualidades MSI pendientes del mes)
```

Los **vales de despensa** no cuentan en el balance.

## Seguridad

- Sin credenciales por defecto: la contraseña del admin del sistema es obligatoria y viene del `.env`
- El registro público está desactivado por defecto
- Passwords hasheados con **bcrypt** (10 rounds)
- Sesiones JWT firmadas
- Middleware protege todas las rutas excepto `/login`, `/register`, `/forgot-password`, `/reset-password` e `/invite`
- Usuarios con `mustChangePassword` son redirigidos a `/change-password` hasta que la cambien
- Cambiar o restablecer la contraseña cierra las sesiones abiertas en otros dispositivos
- Registro público con correo configurado: código de 6 dígitos (15 minutos, 5 intentos, guardado como HMAC) y la cuenta se crea hasta confirmarlo, así no quedan cuentas con correos ajenos
- Recuperar contraseña: enlace de un solo uso que vence en 1 hora; en la base solo se guarda su SHA-256; la respuesta no revela si un correo tiene cuenta; límite de solicitudes por correo y por IP
- Todas las queries filtran por `userId` desde la sesión (nunca del cliente)
- `isActive` y el rol se verifican contra la DB en cada request: desactivar, eliminar o cambiar el rol de un usuario aplica de inmediato aunque tenga una sesión abierta
- Validación con **Zod** en todos los endpoints
- Adjuntos (recibos):
  - cifrados en disco con **AES-256-GCM** (`ATTACHMENTS_KEY`);
  - el tipo se detecta por el contenido, no por la extensión;
  - las fotos se recodifican sin metadatos (EXIF, GPS);
  - solo se sirven al dueño, por la API y con headers que impiden ejecutar contenido

## Flujo de trabajo

`main` está protegida: no se puede hacer push directo. Todo cambio entra por pull request.

```bash
# 1. Partir de main actualizado
git checkout main && git pull

# 2. Crear una rama (prefijo según el tipo de cambio: feat/, fix/, docs/, chore/, ci/)
git checkout -b feat/nombre-del-cambio

# 3. Commits y push de la rama
git push -u origin feat/nombre-del-cambio

# 4. Abrir el PR
gh pr create --fill

# 5. (Opcional) Esperar el CI
gh pr checks --watch

# 6. Mergear y borrar la rama
gh pr merge --squash --delete-branch
```

### Reglas de `main`

| Regla | Detalle |
|---|---|
| Pull request obligatorio | Sin approvals requeridos |
| Método de merge | Solo **Squash**: un commit por PR |
| Check requerido | `check` (workflow de CI) debe pasar |
| Protecciones | No se permite borrar `main` ni hacer force push |

### GitHub Actions

| Workflow | Cuándo corre | Qué hace |
|---|---|---|
| `ci.yml` | En cada PR hacia `main` | `check`: `npm ci` → `prisma generate` → `npm run typecheck` → `npm test` → `npm run build` (interfaz y servidor). `contract`: Postgres de prueba → `npm run build:server` → levanta el servidor → `npm run test:contract`. `e2e`: Postgres de prueba → `npm run build:web` → Chromium → `npm run test:e2e` |
| `release.yml` | Al mergear a `main` | Mantiene el PR de release; al mergear ese PR crea el tag, el GitHub Release y publica la imagen en GitHub Container Registry (y, durante la transición, en Docker Hub) |

## Versionado

El proyecto usa [SemVer](https://semver.org/lang/es/) y [release-please](https://github.com/googleapis/release-please). La versión se calcula a partir de los títulos de los PRs (que con squash son el mensaje del commit en `main`), así que deben seguir [Conventional Commits](https://www.conventionalcommits.org/es/):

| Prefijo | Efecto en `0.x` | Aparece en el CHANGELOG |
|---|---|---|
| `fix:` | 0.1.0 → 0.1.1 | Sí (Correcciones) |
| `feat:` | 0.1.0 → 0.2.0 | Sí (Nuevas funciones) |
| `feat!:` / `BREAKING CHANGE:` | 0.1.0 → 0.2.0 | Sí |
| `docs:`, `chore:`, `ci:`, `refactor:` | Ninguno | No |

**Cómo sale una versión:**

1. Al mergear PRs con `feat:` o `fix:`, release-please abre (o actualiza) un PR `chore(main): release X.Y.Z` con la nueva versión en `package.json` y las notas en `CHANGELOG.md`.
2. Cuando quieras publicar, mergea ese PR.
3. Se crea el tag `vX.Y.Z`, el GitHub Release y se publica la imagen con los tags `X.Y.Z`, `X.Y` y `latest`.

**Imagen pública en GHCR:** el paquete está ligado a este repo (etiqueta `org.opencontainers.image.source`) y es público como él, así que los servidores la bajan sin `docker login` y el aviso de versión nueva lee sus tags de forma anónima. Si alguna vez quedara privado: perfil de GitHub → *Packages* → `finanzas-personales` → *Package settings* → *Change visibility* → **Public**.

**Pasar a 1.0.0:** mergea un PR cuyo commit incluya en el cuerpo la línea `Release-As: 1.0.0`.

Requiere el secret `RELEASE_PLEASE_TOKEN`: un fine-grained PAT con permisos de lectura/escritura en *Contents*, *Pull requests* e *Issues* sobre este repo. Se usa en lugar de `GITHUB_TOKEN` para que el PR de release dispare el CI.

## Despliegue

### Opción A — Docker (recomendado para self-hosting)

El proyecto incluye dos archivos compose:

| Archivo | Propósito |
|---|---|
| `docker-compose.yml` | **Producción**: la app (servidor de Hono con la web) + PostgreSQL |
| `docker-compose.dev.yml` | **Desarrollo**: solo PostgreSQL (la app corre con `npm run dev`) |

#### Producción

`docker-compose.yml` usa la imagen pública de GitHub Container Registry (`ghcr.io/axelroman-dev/finanzas-personales`) y no publica puertos en el host: la app se expone a través de un reverse proxy (nginx, Caddy, Cloudflare Tunnel, etc.) conectado a la red externa `proxy`, que llega al contenedor como `finanzas-app:3000`.

```bash
# 1. Preparar el servidor
docker network create proxy   # si todavía no existe

# 2. Preparar variables
cp .env.prod.example .env
nano .env  # cambiar NEXTAUTH_SECRET, DB_PASSWORD y NEXTAUTH_URL

# 3. Descargar la imagen + levantar
npm run prod:up
# equivalente a: docker compose pull && docker compose up -d

# 4. Ver logs
npm run prod:logs
# equivalente a: docker compose logs -f app
```

**Con cambios propios** (por ejemplo, si hiciste un fork): construye tu propia imagen y ajusta `image:` en `docker-compose.yml`.
```bash
docker build -t finanzas-personales .
```

**Solo imagen de la app** (sin PostgreSQL incluido, usando una DB externa):
```bash
docker run -d --name finanzas \
  -p 3000:3000 \
  -e DATABASE_URL="postgresql://user:pass@db-host:5432/finanzas" \
  -e NEXTAUTH_SECRET="tu-secreto" \
  -e NEXTAUTH_URL="http://tu-servidor:3000" \
  --restart unless-stopped \
  finanzas-personales
```

#### Desarrollo

```bash
# Solo levantar la DB
npm run db:up
# equivalente a: docker compose -f docker-compose.dev.yml up -d

# Arrancar Next.js (en otra terminal)
npm run dev

# Detener DB
npm run db:down
```

### Características del Dockerfile

- Multi-stage build (deps → builder → runner)
- Imagen final basada en `node:20-alpine` (~700 MB con engines de Prisma)
- Usuario no-root (`nextjs`, UID 1001)
- `dumb-init` para propagación correcta de señales (graceful shutdown)
- `prisma generate`, `migrate deploy` y `db seed` corren automáticamente al arrancar
- Healthchecks incluidos en el compose
- Datos de PostgreSQL en `${DATA_PATH}/finanzas/postgres` del host (bind mount)

### Actualizar el despliegue

Cada release publica una imagen nueva (ver [Versionado](#versionado)).

```bash
# Última versión (latest)
npm run prod:up

# O fijar una versión específica
IMAGE_TAG=0.25.0 npm run prod:up   # o definir IMAGE_TAG en el .env

# Ver logs
npm run prod:logs
```

**Mudanza a GitHub Container Registry:** la imagen se publica en `ghcr.io` desde la versión 0.25.0; las anteriores (0.24.0 y antes) solo están en Docker Hub (`axelromandev/finanzas-personales`). Para pasar un servidor existente:

1. En el `docker-compose.yml` del servidor cambia `image:` a `ghcr.io/axelroman-dev/finanzas-personales:${IMAGE_TAG:-latest}`. Si tu `.env` fija `IMAGE_TAG`, pon `0.25.0` o una más nueva.
2. `npm run prod:up`.

### Opción B — Despliegue manual (sin Docker)

1. Configura un PostgreSQL gestionado (Supabase, Neon, Railway, etc.)
2. Setea las variables de entorno en tu plataforma
3. Corre las migraciones: `npx prisma migrate deploy`
4. Ejecuta el seed una vez: `npx prisma db seed`
5. Build: `npm run build` (la web en `apps/web/.next-web` y el servidor en `apps/api/dist/server.cjs`)
6. Inicia: `npm run start` (lee el `.env`; `PORT` y `LISTEN_HOST` eligen dónde escucha). Prisma y sharp quedan fuera del servidor compilado: necesitan los `node_modules` instalados.

## Licencia

[MIT](LICENSE)
