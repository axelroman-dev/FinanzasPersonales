import type { MiddlewareHandler } from "hono";
import type { z } from "zod";
import type { AppEnv } from "./env";

const INVALID_JSON = Symbol("invalid-json");

/**
 * Valida el body JSON con un esquema de zod y lo deja en `c.req.valid("json")`.
 *
 * A diferencia del validador de Hono, lee el body sin mirar el Content-Type
 * (como `req.json()` en las rutas de Next): un cliente que no lo mande no
 * recibe un `{}` en silencio. Si no es JSON o no cumple el esquema:
 * `400 {error: "Datos inválidos"}`, más `details` (`error.format()`) si se pide.
 */
export function jsonBody<S extends z.ZodType>(
  schema: S,
  { details = false }: { details?: boolean } = {}
): MiddlewareHandler<AppEnv, string, { in: { json: z.input<S> }; out: { json: z.output<S> } }> {
  return async (c, next) => {
    const raw: unknown = await c.req.json().catch(() => INVALID_JSON);
    if (raw === INVALID_JSON) return c.json({ error: "Datos inválidos" }, 400);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        details
          ? { error: "Datos inválidos", details: parsed.error.format() }
          : { error: "Datos inválidos" },
        400
      );
    }
    c.req.addValidatedData("json", parsed.data as object);
    await next();
  };
}
