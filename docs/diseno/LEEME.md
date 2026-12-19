# Finanzas Personales — Entrega de diseño para implementación

> **Las decisiones y el estado están en [`../plan-rediseno.md`](../plan-rediseno.md), que manda si algo no coincide con este documento.**

Este paquete contiene el diseño completo de la app (escritorio 1280 px y celular 390 px) como archivos HTML de referencia en `diseno/`. Cada archivo `.dc.html` es una pantalla: el marcado y los estilos en línea son la referencia visual exacta (colores, tamaños, espaciados, textos).

> Nota: los archivos usan un formato de componente propio del lienzo de diseño (`<x-dc>`, `<dc-import>`, `{{theme}}`). No hay que reutilizarlos tal cual: son la especificación visual a reproducir con el stack del proyecto.

## Prompt sugerido para Claude Code

```
Lee LEEME-CLAUDE-CODE.md y los archivos de diseno/. Implementa la interfaz de
"Finanzas Personales" siguiendo exactamente ese diseño, empezando por el sistema
de diseño (tokens y componentes base), luego el Dashboard en escritorio y celular,
y después el resto de las pantallas. Usa el stack actual de este repositorio.
Antes de escribir código, dime qué archivos vas a crear y cómo mapeas los tokens.
```

## Tokens (CSS custom properties)

| Token | Oscuro (principal) | Claro | Uso |
|---|---|---|---|
| `--bg` | `#0E0F11` | `#F6F6F4` | Fondo |
| `--s1` | `#15171A` | `#FFFFFF` | Superficie (menú, hojas, campos) |
| `--s2` | `#1C1F23` | `#EFEFEC` | Superficie 2 (activo, pistas de barras) |
| `--ln` | `#272A30` | `#E2E2DE` | Líneas de 1 px |
| `--tx` | `#F3F4F6` | `#121316` | Texto |
| `--t2` | `#A6ABB3` | `#4E535B` | Texto secundario |
| `--t3` | `#858B94` | `#62676F` | Texto terciario / etiquetas |
| `--ac` | `#8E9BFF` | `#3B4BD6` | Único acento |
| `--acs` | `rgba(142,155,255,.14)` | `rgba(59,75,214,.10)` | Fondo suave del acento |
| `--acx` | `#0B0C0E` | `#FFFFFF` | Texto sobre acento |
| `--pos` | `#5DD39E` | `#0E7A49` | Positivo (siempre con `+` o `↑`) |
| `--neg` | `#FF9B7A` | `#B5400F` | Negativo/alerta (siempre con `−` o `↓`) |
| `--warn` | `#F2C46D` | `#8A5A00` | Aviso / pendiente (con `◷`) |

Colores de categoría: Vivienda `#7C8CF8`, Comida `#E7A35C`, Compras `#5FB7C9`, Transporte `#C98BD9`, Salud `#6CC08B`, Entretenimiento `#D98B8B`, Otros `#8A9099`, Suscripciones `#B3A46A` (fondo del ícono = mismo color al 16 %).

## Reglas del sistema

- **Tipografía:** Inter, `font-feature-settings: "tnum" 1` (cifras tabulares) en toda la app.
  - Monto XL 64/68 escritorio, 44/50 celular, peso 600, `letter-spacing: -.035em`, centavos en `--t3`.
  - Título 28/34 600 · Monto M 20–26 600 · Subtítulo 17/24 600 · Cuerpo 15/22 · Etiqueta 12/16 600 mayúsculas `letter-spacing: .08em`.
- **Montos:** formato `$12,345.67` (es-MX, MXN). Gastos en color de texto con `−` (signo menos real U+2212); ingresos en `--pos` con `+`; transferencias y pagos de tarjeta en `--t2` con `⇄`.
- **Espaciado** base 4 (4, 8, 12, 16, 24, 32, 48, 64). **Radios:** 8 controles, 12 paneles, 14–16 tarjetas/diálogos, 20 hojas inferiores, 999 chips.
- **Sin sombras ni degradados:** profundidad con `--s1`/`--s2` y líneas de 1 px.
- **Íconos:** de línea, trazo 1.6, caja 24 (estilo Lucide).
- **Gráficas:** máximo 2 series o 6 segmentos, etiquetas directas, solo línea base, sin cuadrícula.

## Responsivo

- **Escritorio (≥ 1024 px):** menú lateral 248 px colapsable a 72 px (solo íconos), contenido máx. 1040 px con padding 40/48; tablas para datos; diálogos centrados de 480–560 px.
- **Celular (390 px):** zona segura superior 56 px; barra inferior de 84 px (Inicio, Movimientos, Cuentas, Reportes, Más); botón flotante 56 px "Nuevo movimiento" a 20 px del borde y 104 px del fondo; formularios en hojas inferiores; áreas táctiles ≥ 44 px; tablas → listas; `inputmode="decimal"` en montos.
- Suscripciones, Wishlist, Categorías, Mi perfil y Panel admin viven bajo "Más" en celular.

## Mapa de archivos (`diseno/`)

| Pantalla | Escritorio | Celular |
|---|---|---|
| Sistema de diseño | `Main.dc.html` | — |
| Componentes | `Sidebar.dc.html` (props: `active`, `collapsed`, `admin`) | `TabBar.dc.html` (prop: `active`) |
| Dashboard | `DashboardDesktop`, `DashboardDesktopClaro` | `DashboardMobile`, `DashboardMobileClaro` |
| Movimientos | `MovimientosDesktop`, `NuevoMovimientoDesktop` | `MovimientosMobile`, `NuevoMovimientoMobile` |
| Cuentas | `CuentasDesktop`, `EliminarCuenta` | `CuentasMobile` |
| Suscripciones | `SuscripcionesDesktop` | `SuscripcionesMobile` |
| Wishlist | `WishlistDesktop` | `WishlistMobile` |
| Categorías | `CategoriasDesktop` | `CategoriasMobile`, `CategoriaFormMobile` |
| Reportes | `ReportesDesktop` (menú colapsado) | `ReportesMobile` |
| Mi perfil / Más | `PerfilDesktop` | `PerfilMobile`, `MasMobile` |
| Panel admin | `AdminDesktop` | `AdminMobile` |
| Sin sesión | `LoginDesktop`, `AccesoFlujoDesktop` | `LoginMobile`, `AccesoFlujoMobile` |
| Estados | `EstadosDesktop` | `EstadosMobile` |

`AccesoFlujo*` contiene: registro con código de 6 dígitos, recuperar contraseña, cambio obligatorio de contraseña temporal y bienvenida para elegir monedas.

## Lógica de negocio que muestra el diseño

- **Balance real** = saldo de cuentas (débito, efectivo, ahorro, inversión, convertidas a MXN) − deuda de tarjetas − meses sin intereses pendientes por facturar.
- **Nota de tipo de cambio** visible donde haya totales: "Totales en MXN al tipo de cambio del {proveedor} del {fecha}". Proveedores: Banco Central Europeo o Banco de México.
- **Suscripciones:** "Balance tras pagar" = balance real − pendiente del mes; los cobros se registran solos como movimientos.
- **Wishlist:** "En objetivo" cuando precio actual ≤ precio objetivo; la tienda se toma del dominio del link.
- **Eliminar cuenta:** el botón solo se habilita si el texto escrito coincide exactamente con el nombre de la cuenta.

Los datos de ejemplo (Ana López, montos, cuentas) son ficticios: sustitúyelos por datos reales de la API.
