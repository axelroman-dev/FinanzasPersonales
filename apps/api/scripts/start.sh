#!/bin/sh
set -e

echo "═══════════════════════════════════════════"
echo "  Iniciando Finanzas..."
echo "═══════════════════════════════════════════"

# Verificar variables de entorno requeridas
missing=""
# AUTH_SECRET antes se llamaba NEXTAUTH_SECRET: vale cualquiera de los dos
[ -z "$AUTH_SECRET" ] && [ -n "$NEXTAUTH_SECRET" ] && AUTH_SECRET="$NEXTAUTH_SECRET"
for var in DATABASE_URL AUTH_SECRET; do
  if [ -z "$(eval echo \$$var)" ]; then
    missing="$missing $var"
  fi
done
if [ -n "$missing" ]; then
  echo "✗ ERROR: variables de entorno faltantes:$missing"
  echo "  Asegúrate de tener un .env con estos valores."
  exit 1
fi

# Adjuntos: si están activos, la carpeta tiene que ser escribible por este
# usuario (uid 1001). Un volumen creado por Docker queda a nombre de root.
if [ -n "$ATTACHMENTS_KEY" ]; then
  dir="${ATTACHMENTS_DIR:-/app/data/uploads}"
  if ! mkdir -p "$dir" 2>/dev/null || ! [ -w "$dir" ]; then
    echo "✗ ERROR: no se puede escribir en $dir (carpeta de adjuntos)."
    echo "  En el host: sudo chown -R 1001:1001 \${DATA_PATH}/finanzas/uploads"
    exit 1
  fi
fi

# Generar cliente Prisma (necesario por si el schema cambió)
echo "→ Generando cliente Prisma..."
npx prisma generate

# Aplicar migraciones pendientes
echo "→ Aplicando migraciones..."
npx prisma migrate deploy

# Ejecutar seed si está definido (idempotente: el seed.ts no duplica datos)
if [ -f "prisma/seed.ts" ]; then
  echo "→ Ejecutando seed..."
  npx prisma db seed || echo "  (seed omitido o ya aplicado)"
fi

echo "→ Iniciando servidor..."
echo "═══════════════════════════════════════════"

# El servidor de Hono (dist/server.cjs): la API y la web (STATIC_DIR)
exec node --enable-source-maps dist/server.cjs