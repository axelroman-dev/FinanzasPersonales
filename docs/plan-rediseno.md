# Plan: rediseño de la interfaz

Implementar el diseño de `docs/diseno/` (hecho en Claude Design) en `apps/web`, un PR por sección. La app funciona completa al final de cada PR: las secciones sin rediseñar usan ya los colores nuevos.

- **Especificación visual:** `docs/diseno/LEEME.md` (tokens y reglas) y los `.dc.html` (una pantalla por archivo). Son referencia, no código para copiar.
- **Si el diseño y este plan se contradicen, gana este plan:** aquí están las decisiones tomadas al compararlo con la app real.

## Estado

Actualizar esta tabla en cada PR.

| # | PR | Estado |
|---|---|---|
| 1 | Base: tokens, tema, componentes, menú lateral, barra inferior y «Más» | En curso |
| 2 | Dashboard | Pendiente |
| 3 | Movimientos y «Nuevo movimiento» | Pendiente |
| 4 | Cuentas (con Efectivo e Inversión) | Pendiente |
| 5 | Reportes | Pendiente |
| 6 | Categorías | Pendiente |
| 7 | Suscripciones | Pendiente |
| 8 | Wishlist | Pendiente |
| 9 | Mi perfil | Pendiente |
| 10 | Panel admin | Pendiente |
| 11 | Páginas sin sesión | Pendiente |
| 12 | Cierre: estados, Android, íconos de la app y limpieza | Pendiente |

## Decisiones

1. **El balance real se calcula como hasta ahora** (`apps/api/src/lib/balance.ts`): dinero disponible − deuda de tarjetas − suscripciones pendientes del mes − mensualidades MSI del mes. El diseño resta todos los MSI pendientes y omite las suscripciones: no se sigue. El desglose muestra los cuatro conceptos, para que la suma cuadre a la vista.
2. **«Balance tras pagar»** (Suscripciones) es el balance real tal cual: ya tiene restado lo pendiente. No se resta otra vez.
3. **Seis tipos de cuenta:** Débito, Efectivo, Ahorro, Inversión, Crédito y Vales. Efectivo e Inversión son nuevos y cuentan en el balance como Débito. Vales sigue fuera del balance.
4. **Tema:** Oscuro, Claro o Sistema, en Mi perfil. Por defecto Oscuro, como hasta ahora. Se guarda por dispositivo.
5. **Contraseñas:** mínimo 8 caracteres, como la API; no los 10 que dice el diseño.
6. **Montos en el celular:** teclado del teléfono (`inputmode="decimal"`), no el teclado numérico dibujado.
7. **Corte entre celular y escritorio:** 1024 px (`lg`). Debajo, barra inferior; desde ahí, menú lateral.
8. **Nada de lo que hoy existe se pierde** aunque el diseño no lo dibuje: aviso de versión nueva, «Sin registrar» (ajustes de cuenta), tasas manuales o con URL propia, aviso de tasas faltantes, vales, editar y borrar.

## Pendiente de decidir: los MSI cuentan doble

Encontrado al revisar el balance. No es del rediseño y no se cambia sin que Axel lo pida:

- Al comprar a MSI, `createMsiPurchase` suma el total a la deuda de la tarjeta. `calculateBalance` resta esa deuda y, además, las mensualidades del mes: la mensualidad de cada mes se resta dos veces.
- `getMonthlyFlow` y los totales por categoría no distinguen la compra de sus mensualidades: el mes de la compra suma el total y también la primera mensualidad.

Si se corrige, va en un PR propio de la API con tests, y afecta los números del Dashboard, Reportes y Categorías.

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
- Botón flotante «Nuevo movimiento» en celular. Las listas dejan espacio abajo y los montos no quedan debajo del botón.

### 3. Movimientos
- **API:** búsqueda por descripción (`q`) y páginas por fecha (hoy hay un tope de 500), con los totales del filtro completo y no solo de lo cargado.
- **Web:** lista por día, filtros en chips en celular y en barra en escritorio, «Cargar días anteriores», formulario en hoja inferior en celular (revisar que el teclado de Android no tape los campos).

### 4. Cuentas
- **API y datos:** migración que agrega `CASH` e `INVESTMENT` a `AccountType`; validación, exportar e importar, etiquetas y orden en `packages/shared`.
- Una app instalada vieja no conoce los tipos nuevos: comprobar que no se rompa.
- **Web:** tabla de tarjetas (límite, usado, disponible, corte, pago), grupos por tipo, «Pagar tarjeta» y eliminar escribiendo el nombre de la cuenta.

### 5. Reportes
Periodos, cuatro indicadores con tasa de ahorro, dona de máximo 6 segmentos («Resto») y tabla con subcategorías desplegables. Se conserva el reporte de ingresos por categoría.

### 6. Categorías
- **API y datos:** ocultar categorías (campo nuevo), promedio de 3 meses, variación contra el mes anterior y número de movimientos.
- Una categoría oculta no sale en los selectores, pero sus movimientos siguen contando en los reportes.
- **Web:** lista y detalle en escritorio; lista y hoja de edición en celular. Colores nuevos por defecto solo para cuentas nuevas.

### 7. Suscripciones
Resumen de cuatro montos (ver la decisión 2) y tabla en escritorio; en celular, grupos «Por cobrar», «Pagadas» y «Otras».

### 8. Wishlist
Resumen, tabla con objetivo y cambio de precio, «Marcar comprado» y comprados aparte. Los datos ya existen.

### 9. Mi perfil
Secciones en dos columnas; en celular, filas que abren cada ajuste. Se conservan todas las opciones del tipo de cambio.

### 10. Panel admin
- **API y datos:** último acceso (sale de los refresh tokens o de un campo nuevo) y espacio y número de recibos.
- **Web:** una sola página con usuarios y ajustes. `/admin/users/` y `/admin/settings/` redirigen a ella.

### 11. Páginas sin sesión
Login, registro, código, recuperar, cambio obligatorio, invitación y bienvenida.

### 12. Cierre
- Estados compartidos: sin conexión, tipo de cambio de otro día, esqueletos.
- **Android:** los íconos de las barras del sistema son siempre claros (`MainActivity.kt`); hay que cambiarlos con el tema. Hasta entonces la app de Android se queda en oscuro.
- Favicon e íconos de las apps con el acento nuevo.
- Contraste y teclado revisados en los dos temas.

## Descartado por ahora
- **Datos guardados para ver sin conexión** (`EstadosMobile`): guardar saldos en el dispositivo es una función aparte, con su propia decisión de seguridad.
