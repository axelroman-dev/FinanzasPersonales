/**
 * Hook de arranque de Next.js. El servidor de la app ya es el de Hono
 * (src/server/index.ts), que hace el arranque por su cuenta; esto queda para
 * `next start` hasta que se borre en la fase 5 del plan de migración.
 *
 * Con API_PROXY (desarrollo: `next dev` le pasa /api al servidor de Hono) no
 * hace nada: si no, habría dos programadores de cobros de suscripciones.
 */
export async function register() {
  // El import va dentro del if para que no se incluya en el bundle edge
  if (process.env.NEXT_RUNTIME === "nodejs" && !process.env.API_PROXY) {
    const { startup } = await import("@/server/startup");
    await startup();
  }
}
