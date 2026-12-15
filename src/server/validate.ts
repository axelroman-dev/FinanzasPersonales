import type { MiddlewareHandler } from "hono";
import type { z } from "zod";
import type { AppEnv } from "./env";

const INVALID_JSON = Symbol("invalid-json");

type Options = {
  /** Agrega `details: error.format()` a la respuesta */
  details?: boolean;
  /**
   * Mensaje de error a partir de los problemas del esquema (lista vacía si el
   * body no es JSON). Por omisión, "Datos inválidos".
   */
  error?: (issues: z.core.$ZodIssue[]) => string;
};

/**
 * Valida el body JSON con un esquema de zod y lo deja en `c.req.valid("json")`.
 *
 * A diferencia del validador de Hono, lee el body sin mirar el Content-Type
 * (como `req.json()` en las rutas de Next): un cliente que no lo mande no
 * recibe un `{}` en silencio. Si no es JSON o no cumple el esquema responde
 * 400 con `{error}`.
 */
export function jsonBody<S extends z.ZodType>(
  schema: S,
  { details = false, error = () => "Datos inválidos" }: Options = {}
): MiddlewareHandler<AppEnv, string, { in: { json: z.input<S> }; out: { json: z.output<S> } }> {
  return async (c, next) => {
    const raw: unknown = await c.req.json().catch(() => INVALID_JSON);
    if (raw === INVALID_JSON) return c.json({ error: error([]) }, 400);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const message = error(parsed.error.issues);
      return c.json(
        details ? { error: message, details: parsed.error.format() } : { error: message },
        400
      );
    }
    c.req.addValidatedData("json", parsed.data as object);
    await next();
  };
}
