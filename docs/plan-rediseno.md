# Plan: rediseño de la interfaz

Implementar el diseño de `docs/diseno/` (hecho en Claude Design) en `apps/web`, un PR por sección. La app funciona completa al final de cada PR: las secciones sin rediseñar usan ya los colores nuevos.

- **Especificación visual:** `docs/diseno/LEEME.md` (tokens y reglas) y los `.dc.html` (una pantalla por archivo). Son referencia, no código para copiar.
- **Si el diseño y este plan se contradicen, gana este plan:** aquí están las decisiones tomadas al compararlo con la app real.

## Estado

Actualizar esta tabla en cada PR.

| # | PR | Estado |
|---|---|---|
| 1 | Base: tokens, tema, componentes, menú lateral, barra inferior y «Más» | Hecho (#151) |
| 2 | Dashboard | Hecho (#155) |
| 3 | Movimientos y «Nuevo movimiento» | Hecho (#158) |
| 4 | Cuentas (con Efectivo e Inversión) | Hecho (#159) |
| 5 | Reportes | Hecho (#160) |
| 6 | Categorías | Hecho (#161) |
| 7 | Suscripciones | Hecho (#162) |
| 8 | Wishlist | Hecho (#163) |
| 9 | Mi perfil | Hecho (#164) |
| 10 | Panel admin | Hecho (#165) |
| 11 | Páginas sin sesión | Hecho (#166) |
| 12 | Cierre: estados, Android, íconos de la app y limpieza | Hecho (#167) |

## Decisiones

1. **Balance real** (`apps/api/src/lib/balance.ts`): dinero disponible − deuda de tarjetas − suscripciones pendientes del mes. El diseño resta los MSI aparte y omite las suscripciones: no se sigue. El desglose muestra los tres conceptos, para que la suma cuadre a la vista, y los MSI como parte de la deuda.
2. **«Balance tras pagar»** (Suscripciones) es el balance real tal cual: ya tiene restado lo pendiente. No se resta otra vez.
3. **Seis tipos de cuenta:** Débito, Efectivo, Ahorro, Inversión, Crédito y Vales. Efectivo e Inversión son nuevos y cuentan en el balance como Débito. Vales sigue fuera del balance.
4. **Tema:** Oscuro, Claro o Sistema, en Mi perfil. Por defecto Oscuro, como hasta ahora. Se guarda por dispositivo.
5. **Contraseñas:** mínimo 8 caracteres, como la API; no los 10 que dice el diseño.
6. **Montos en el celular:** teclado del teléfono (`inputmode="decimal"`), no el teclado numérico dibujado.
7. **Corte entre celular y escritorio:** 1024 px (`lg`). Debajo, barra inferior; desde ahí, menú lateral.
8. **Nada de lo que hoy existe se pierde** aunque el diseño no lo dibuje: aviso de versión nueva, «Sin registrar» (ajustes de cuenta), tasas manuales o con URL propia, aviso de tasas faltantes, vales, editar y borrar.

## Los MSI cuentan una sola vez

Corregido antes del Dashboard, a petición de Axel. La compra entra completa en la deuda de la tarjeta, así que las mensualidades no se restan del balance (`msiMonthlyTotal` es informativo). En el flujo del mes, Reportes y Categorías cuenta la compra y no sus mensualidades (`excludeInstallments`), como ya hacía el total por día de Movimientos. **Toda suma nueva de gastos debe usar ese filtro.**

## Tokens

Los nombres de Tailwind se conservan; cambian sus valores. Van en `apps/web/src/app.css` como canales RGB, para poder usar opacidades (`bg-primary/10`).

| Diseño | Tailwind |
|---|---|
| `--bg` | `background` |
| `--s1` | `card`, `popover` |
| `--s2` | `secondary`, `muted`, `accent` |
| `--ln` | `border`, `input` |
| `--tx` | `foreground` |
| `--t2` | `muted-foreground` |
| `--t3` | `subtle` (nuevo) |
| `--ac`, `--acx` | `primary`, `primary-foreground`, `ring` |
| `--acs` | `primary-soft` (nuevo) |
| `--pos` | `success` |
| `--neg` | `destructive` |
| `--warn` | `warning` (nuevo) |

- **Sin colores fijos** (`text-red-400`, `#…`) en la interfaz: romperían el tema claro. La excepción son los colores de categoría, que elige el usuario.
- **Sin sombras.** Radios: `rounded-md` 8, `rounded-lg` 12, `rounded-xl` 16.
- Gastos en color de texto con `−`; `destructive` se reserva para alertas y deuda. Ingresos en `success` con `+`. Transferencias y pagos de tarjeta en `muted-foreground` con `⇄`.

## Cada PR

En todos: escritorio (1280 px) y celular (390 px), tema oscuro y claro, estados de carga, vacío y error, y los tests e2e de la sección al día. Los cambios de la API llevan test de contrato y solo agregan campos: las apps instaladas con una versión anterior deben seguir funcionando.

### 1. Base
Tokens y tema (`lib/theme.svelte.ts`, sin destello al cargar), componentes de `ui/`, menú lateral de 248/72 px, `TabBar`, página `/more/` y selector de tema en Mi perfil. Colores fijos reemplazados por tokens en toda la app.

### 2. Dashboard
- **API** (`/api/dashboard`): totales del mes anterior para comparar (ingresos y gastos, mismos días del mes), deuda por tarjeta en los eventos y número de cuentas por tipo.
- **Web:** componente de monto (centavos en `subtle`), gráfica de flujo acumulado con etiquetas directas, próximos cortes y pagos agrupados por tarjeta, tabla por tipo de cuenta, primer uso sin cuentas.
- El «pago del corte» no existe como dato: se muestra la deuda total de la tarjeta y se etiqueta así.
- Botón flotante «Nuevo movimiento» en celular (`NewTransactionFab`, también para Movimientos): se esconde al bajar, para no tapar los montos, y la página deja espacio al final.
- Ingresos, gastos y ahorro son lo que va del mes, hasta hoy, para compararlos con los mismos días del mes anterior.
- Componentes para las demás secciones: `Amount` (montos) y `lib/money.ts` (signo `−` y centavos).

### 3. Movimientos
- **API:** `GET /api/transactions/page`, por días completos (`before`), con búsqueda por descripción sin acentos (`q`) y los totales de todo el filtro. `GET /api/transactions` se queda para las apps instaladas.
- **Web:** de entrada muestra el mes en curso (`?period=all` es todo). Lista por día con el neto del día; toda la fila abre el formulario. Filtros en chips en celular y en barra en escritorio.
- Formulario: hoja inferior en celular (`sheet` en `DialogContent`, que se ajusta al teclado), tipos con `Segmented` y MSI de 3, 6, 12 u otro número de meses. La moneda se elige junto al monto, no en un bloque aparte.

### 4. Cuentas
- **API y datos:** migración que agrega `CASH` e `INVESTMENT` a `AccountType`; validación, exportar e importar, etiquetas y orden en `packages/shared`.
- Una app instalada vieja no conoce los tipos nuevos: no falla, pero no lista esas cuentas (su saldo sí suma en el balance). Se resuelve actualizándola.
- `msiPending` en `GET /api/accounts`: mensualidades con fecha futura, para la nota bajo las tarjetas.
- **Web:** tarjetas en tabla desde 1280 px y en fichas debajo (límite, usado, disponible, corte, pago), grupos por tipo, «Pagar tarjeta». Toda la fila abre la edición.
- «En cuentas» es el dinero disponible del Dashboard: sin vales ni cuentas fuera del balance.
- **Archivar en vez de eliminar** (petición de Axel, en lugar de `EliminarCuenta.dc.html`): `DELETE /api/accounts/:id` marca `archivedAt`. La cuenta se oculta y no recibe nada nuevo, pero conserva sus movimientos y su saldo sigue en el balance real. Con suscripciones activas no se archiva. Se reactivan en «Cuentas archivadas», al final de la página.
- Dos cuentas no pueden llamarse igual, aunque una esté archivada (sin distinguir acentos ni mayúsculas).

### 5. Reportes
Periodos, cuatro indicadores con tasa de ahorro, dona de máximo 6 segmentos («Resto») y tabla con subcategorías desplegables. Se conserva el reporte de ingresos por categoría.

- Sin cambios en la API. Al desplegar una categoría hay un enlace a sus movimientos del periodo.
- Los porcentajes de las subcategorías son sobre el total, como los de su categoría.
- La dona no lleva tooltip: al señalar una parte, sus datos salen al centro.

### 6. Categorías
- **API y datos:** ocultar categorías (campo nuevo), promedio de 3 meses, variación contra el mes anterior y número de movimientos.
- Una categoría oculta no sale en los selectores, pero sus movimientos siguen contando en los reportes.
- También se ocultan subcategorías. Los filtros de Movimientos sí muestran las ocultas, para encontrar lo viejo.
- Con movimientos no se elimina: se ofrece ocultarla.
- La variación es contra los mismos días del mes anterior, como en el Dashboard. El promedio es de los 3 meses completos anteriores, o de los que haya.
- **Web:** lista y detalle en escritorio; en celular, lista, detalle y hoja de edición. Colores nuevos por defecto solo para usuarios nuevos.

### 7. Suscripciones
Resumen de cuatro montos (ver la decisión 2) y tabla en escritorio; en celular, grupos «Por cobrar», «Pagadas» y «Otras».

- **API:** `paidAt`, la fecha del cobro de este mes.
- «Ya la pagué el 12 dic» (petición de Axel): si la fecha de cobro de este mes ya pasó, al crear, al editar o desde el menú se puede registrar ese gasto con su fecha (`chargeThisMonth`).
- «Inactiva» ahora se llama «Pausada». Se pausa desde el menú de la fila o desde el formulario.

### 8. Wishlist
Resumen, tabla con objetivo y cambio de precio, «Marcar comprado» y comprados aparte. Los datos ya existen.

- **API:** `purchasedAt` en la lista, para «comprado 2 dic».
- El campo de link de arriba no lee la tienda ni el precio (el diseño lo sugiere): abre el formulario con el link puesto. Leer precios de tiendas sería una función aparte.
- Que un precio suba no se pinta de rojo: solo bajar lleva color.

### 9. Mi perfil
Secciones en dos columnas; en celular, filas que abren cada ajuste. Se conservan todas las opciones del tipo de cambio.

- Sin cambios en la API. «Último cambio hace 4 meses» (Seguridad) no se muestra: no se guarda cuándo cambió la contraseña.
- La contraseña se cambia en una ventana, en celular y escritorio. «Limpiar mis datos» se conserva con su nombre y lo que hace: borra cuentas y movimientos, no solo movimientos como dice el diseño.

### 10. Panel admin
- **API y datos:** último acceso (sale de los refresh tokens o de un campo nuevo) y espacio y número de recibos.
- **Web:** una sola página con usuarios y ajustes. `/admin/users/` y `/admin/settings/` redirigen a ella.

- El último acceso es el refresh token más nuevo de cada usuario: sin migración. Se renueva cada 15 minutos con la app abierta.
- Las acciones de cada usuario siguen en su menú (activar, rol, correo, eliminar), no como botones sueltos. Crear un usuario sigue en una ventana: pide nombre, y con contraseña temporal también la contraseña.
- El correo no muestra «último envío»: no se guarda.

### 11. Páginas sin sesión
Login, registro, código, recuperar, cambio obligatorio, invitación y bienvenida.

- Un marco común (`AuthShell`): la marca arriba, el título al centro y, en la web, «Autoalojado · servidor» abajo. En la app nativa, el servidor va en una tarjeta arriba del login.
- El código se ve en 6 casillas, pero es un solo campo: pegar y autocompletar siguen funcionando.
- No incluido: el medidor de seguridad de la contraseña y las monedas como chips en la bienvenida (usa el mismo formulario de Mi perfil). La regla sigue en 8 caracteres o más.

### 12. Cierre
- **Error al cargar** (`ErrorBox`, en `PageError` y en el marco de la app): sin conexión dice «No pudimos conectar con tu servidor», con Reintentar y, en la app, Cambiar servidor. El tipo de cambio de otro día ya lo avisa `RatesNotice`, y los esqueletos son `PageSkeleton`.
- **Android:** `MainActivity.kt` expone `window.FinanzasAndroid.setLightBars()` y `lib/theme.svelte.ts` lo llama al cambiar el tema: los íconos de las barras se oscurecen con el tema claro y el selector de tema aparece también en Android. Una app sin ese puente sigue en oscuro.
- **Íconos:** la fuente es `apps/desktop/app-icon.svg` (acento del tema claro, `#3b4bd6`). `npm run tauri icon app-icon.json` en `apps/desktop` genera los de escritorio, Android (adaptativo: frente y fondo aparte) e iOS. El favicon y `apple-touch-icon` de la web salen del mismo dibujo.
- **Contraste:** todos los textos (normal, secundario, tenue, acento, error, éxito y aviso) pasan AA (4.5:1) sobre el fondo, las tarjetas y el gris secundario, en los dos temas. Lo más justo es el texto tenue sobre gris secundario: 4.8 en oscuro, 4.9 en claro.

## Descartado por ahora
- **Datos guardados para ver sin conexión** (`EstadosMobile`): guardar saldos en el dispositivo es una función aparte, con su propia decisión de seguridad.
