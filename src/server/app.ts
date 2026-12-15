import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { methodNotAllowed } from "hono/method-not-allowed";
import type { AppEnv } from "./env";
import { categories } from "./routes/categories";

/**
 * La API en Hono. Mientras viva dentro de Next la monta
 * src/app/api/[[...route]]/route.ts, y src/proxy.ts sigue aplicando CORS y el
 * filtro de auth antes de llegar aquí. Los route.ts de Next que quedan tienen
 * prioridad sobre el comodín: un endpoint se migra borrando el suyo y
 * registrándolo aquí.
 */
export const app = new Hono<AppEnv>().basePath("/api");

// Una ruta que existe con otro método: 405 con Allow, como en Next
app.use(methodNotAllowed({ app }));

app.route("/categories", categories);

app.notFound((c) => c.json({ error: "No encontrado" }, 404));

app.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse();
  // Igual que withUser en lib/api-route
  console.error("API error:", error);
  return c.json({ error: "Error del servidor" }, 500);
});
