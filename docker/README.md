# Finanzas Personales

App web para gestionar finanzas personales, construida con **SvelteKit + Hono + PostgreSQL + Prisma**.

Imagen pensada para uso personal / self-hosted.

> **La imagen se mudó a GitHub Container Registry:** `ghcr.io/axelroman-dev/finanzas-personales`. Es pública, no hace falta `docker login`. Allá hay versiones desde la 0.25.0; aquí en Docker Hub siguen las anteriores, y las nuevas se publican por un tiempo más antes de dejar de actualizarse.

## Uso rápido

```bash
docker network create proxy   # si todavía no existe

curl -O https://raw.githubusercontent.com/axelroman-dev/FinanzasPersonales/main/.env.prod.example
cp .env.prod.example .env
nano .env                     # editar AUTH_SECRET, DB_PASSWORD, APP_URL

docker compose pull
docker compose up -d
docker compose logs app       # copiar el código de configuración inicial
```

Luego abre la app en el navegador: pedirá el código de los logs para crear la cuenta de administrador. No hay credenciales por defecto.

El `docker-compose.yml` de referencia está en el [repo del código fuente](https://github.com/axelroman-dev/FinanzasPersonales) y levanta la app + una base PostgreSQL 16.

## Variables de entorno requeridas

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | URL de conexión a PostgreSQL |
| `AUTH_SECRET` | Generar con `openssl rand -base64 32` (antes `NEXTAUTH_SECRET`) |
| `APP_URL` | URL pública de la app (antes `NEXTAUTH_URL`) |
| `ADMIN_PASSWORD` | Contraseña de `admin@finanzas.local` (obligatoria, mínimo 12 caracteres) |
| `ATTACHMENTS_KEY` | Clave de cifrado de los adjuntos (opcional). Generar con `openssl rand -base64 32` |
| `TZ` | Zona horaria (opcional, por defecto `America/Mexico_City`) |

Al arrancar, el contenedor corre automáticamente `prisma migrate deploy` y el seed inicial (idempotente).

Para cambiar o recuperar la contraseña del admin, edita `ADMIN_PASSWORD` en el `.env` y reinicia el contenedor.

Los adjuntos se guardan cifrados en `/app/data/uploads`. Monta ahí un volumen que pertenezca al uid 1001. Un respaldo completo es la base de datos, esa carpeta y `ATTACHMENTS_KEY`; sin la clave, los adjuntos no se pueden recuperar.

## Tags

- `latest` — última versión publicada
- `X.Y.Z` — versión exacta (ej. `0.2.0`)
- `X.Y` — última versión de esa serie (ej. `0.2`)

## Código fuente

https://github.com/axelroman-dev/FinanzasPersonales

Imagen construida automáticamente vía GitHub Actions en cada release.
