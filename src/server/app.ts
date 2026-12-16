import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { methodNotAllowed } from "hono/method-not-allowed";
import type { AppEnv } from "./env";
import { accounts } from "./routes/accounts";
import { admin } from "./routes/admin";
import { attachments } from "./routes/attachments";
import { categories } from "./routes/categories";
import { importRoutes } from "./routes/import";
import { me, profile } from "./routes/profile";
import { publicRoutes } from "./routes/public";
import { reports } from "./routes/reports";
import { subscriptions } from "./routes/subscriptions";
import { token } from "./routes/token";
import { transactions } from "./routes/transactions";
import { wishlist } from "./routes/wishlist";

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

app.route("/accounts", accounts);
app.route("/admin", admin);
app.route("/attachments", attachments);
app.route("/categories", categories);
app.route("/import", importRoutes);
app.route("/me", me);
app.route("/profile", profile);
app.route("/subscriptions", subscriptions);
// Login, renovación y cierre de sesión de las apps nativas: sin sesión
app.route("/token", token);
app.route("/transactions", transactions);
// dashboard, reports y rates
app.route("/", reports);
// public/config, register, password e invite: sin sesión
app.route("/", publicRoutes);
app.route("/wishlist", wishlist);

app.notFound((c) => c.json({ error: "No encontrado" }, 404));

app.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse();
  // Igual que withUser en lib/api-route
  console.error("API error:", error);
  return c.json({ error: "Error del servidor" }, 500);
});
