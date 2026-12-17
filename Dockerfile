# syntax=docker/dockerfile:1.7

# ─────────────────────────────────────────────────────────────
# Stage 1: deps — instalar dependencias con cache de capas
# ─────────────────────────────────────────────────────────────
FROM node:24-alpine AS deps
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# Los package.json del monorepo (raíz y workspaces) y el schema de Prisma
# (necesario para su postinstall)
COPY package.json package-lock.json* ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/web-svelte/package.json ./apps/web-svelte/
COPY apps/desktop/package.json ./apps/desktop/
COPY packages/shared/package.json ./packages/shared/
COPY packages/client/package.json ./packages/client/
COPY apps/api/prisma ./apps/api/prisma

# Si tenés package-lock.json usá npm ci (más rápido y reproducible).
# Si no, caés a npm install automáticamente.
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

# ─────────────────────────────────────────────────────────────
# Stage 2: builder — compilar la web y el servidor
# ─────────────────────────────────────────────────────────────
FROM node:24-alpine AS builder
RUN apk add --no-cache openssl
WORKDIR /app

# Copiar dependencias instaladas
# Todo lo de deps: node_modules de la raíz y los que npm dejó en cada workspace
COPY --from=deps /app ./
COPY . .

# Desactivar telemetría en builds
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Generar cliente Prisma
RUN npx prisma generate

# Build: export estático de la web (apps/web/.next-web) y servidor de Hono
# (apps/api/dist)
RUN npm run build

# Dependencias que el servidor no empaqueta (binarios nativos: Prisma y
# sharp) más lo que usa el start.sh (Prisma CLI y tsx para el seed), con las
# versiones exactas instaladas
RUN node -e 'const v=(n)=>require("./node_modules/"+n+"/package.json").version; \
  const deps=Object.fromEntries(["@prisma/client","prisma","sharp","tsx"].map((n)=>[n,v(n)])); \
  require("fs").mkdirSync("runtime"); \
  const pkg=require("./apps/api/package.json"); \
  require("fs").writeFileSync("runtime/package.json", JSON.stringify({private:true,dependencies:deps,prisma:pkg.prisma}));'

# ─────────────────────────────────────────────────────────────
# Stage 3: runner — imagen final ligera (~180 MB)
# ─────────────────────────────────────────────────────────────
FROM node:24-alpine AS runner
RUN apk add --no-cache openssl dumb-init
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV LISTEN_HOST=0.0.0.0
ENV STATIC_DIR=/app/web

# Crear usuario no-root
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Dependencias de ejecución primero: cambian poco y la capa queda en caché.
# El cliente de Prisma se genera aquí y queda a nombre de nextjs porque el
# start.sh lo vuelve a generar al arrancar
COPY --from=builder --chown=nextjs:nodejs /app/runtime/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/apps/api/prisma/schema.prisma ./prisma/schema.prisma
RUN npm install --omit=dev --no-audit --no-fund --no-package-lock \
    && npx prisma generate \
    && chown -R nextjs:nodejs node_modules/.prisma node_modules/@prisma \
    && npm cache clean --force

# Copiar solo lo necesario desde el builder
# El runner tiene la forma de apps/api: dist, prisma y scripts, más la web
COPY --from=builder --chown=nextjs:nodejs /app/apps/api/dist ./dist
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next-web ./web
COPY --from=builder --chown=nextjs:nodejs /app/apps/api/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/apps/api/scripts ./scripts

# Asegurar permisos en scripts
RUN chmod +x ./scripts/start.sh

# Carpeta de adjuntos (se monta como volumen; ver docker-compose.yml)
RUN mkdir -p /app/data/uploads && chown -R nextjs:nodejs /app/data

USER nextjs

EXPOSE 3000

# dumb-init propaga señales correctamente (importante para docker stop)
ENTRYPOINT ["dumb-init", "--", "./scripts/start.sh"]