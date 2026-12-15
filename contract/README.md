# Tests de contrato de la API

Fijan lo que la API responde hoy: rutas, códigos de estado, mensajes de error, forma del JSON y efectos en la base de datos. Son la red de seguridad de la migración del backend a Hono (ver [docs/plan-migracion-backend.md](../docs/plan-migracion-backend.md)): deben pasar **sin cambios** antes y después de cada fase.

Son tests HTTP contra un servidor real, no llaman a los handlers por dentro. Así sirven igual con Next que con Hono.

## Cómo correrlos

```bash
npm run db:up          # Postgres de desarrollo
npm run build          # el servidor de prueba usa el build de producción
npm run test:contract
```

`global-setup.ts`:
1. **Borra y recrea** la base `finanzas_contract` (en el mismo Postgres, no toca la de desarrollo), con migraciones y seed.
2. Levanta el servidor en el puerto 3999 con variables propias (ver `env.ts`): sin correo, con adjuntos en una carpeta temporal, CORS para `http://tauri.localhost` y sin llamadas a internet. Lo que haya en el `.env` del proyecto no influye.
3. Al terminar, lo apaga.

Variables opcionales:

| Variable | Para qué |
|---|---|
| `CONTRACT_DATABASE_URL` | Otra base de datos de prueba (se borra en cada corrida). |
| `CONTRACT_SERVER_CMD` | Otro comando para levantar el servidor (p. ej. el de Hono en la fase 4). Recibe `PORT`. |
| `API_URL` | Usar un servidor que ya corre (con la misma base y las variables de `env.ts`) en vez de levantar uno. |
| `CONTRACT_SERVER_LOGS=1` | Mostrar la salida del servidor, útil cuando un test da 500. |

## Cómo están escritos

- Cada test crea sus propios usuarios directo en la base (`createUser`, `newSession`). No dependen entre sí ni del orden.
- La sesión es un token Bearer (`/api/token`). La cookie de NextAuth se prueba aparte en `auth.test.ts` (`webCookie`) y desaparece en la fase 3.
- Los límites de intentos son por IP: cada llamada lleva una `X-Forwarded-For` distinta, salvo en los tests de esos límites.
- **Forma del JSON:** `expectShape` guarda en `__snapshots__/` las claves y los tipos del cuerpo, sin los valores. Si una clave cambia de nombre o un valor de tipo (p. ej. un `Decimal` que pasa de `"string"` a `"number"`), el snapshot falla. **No se actualizan los snapshots durante la migración**: si fallan, el contrato cambió.

## Comportamientos de hoy que conviene corregir al migrar

Los tests los toleran para no fijar errores en el contrato:

- **Rutas de admin con un usuario normal.** Las que usan `requireAdmin()` responden 500, porque su `try/catch` atrapa la redirección: `users/create`, `users/:id/:action`, `settings/registration` y `export`. `mail-test` responde 307 a `/`. Las que usan `withAdmin` responden 403. En Hono deberían quedar todas en `403 {error: "Forbidden"}`. `admin.test.ts` solo exige que no sea 2xx.
- **Categorías principales con el mismo nombre.** Se aceptan, porque el índice único `(userId, name, parentId)` no choca con `parentId` NULL. `categories.test.ts` lo marca como comportamiento actual.
