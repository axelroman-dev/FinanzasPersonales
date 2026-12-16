import { app } from "@/server/app";

/**
 * Le entrega a Hono (src/server) todas las peticiones de /api, también el
 * preflight CORS (OPTIONS), que responde su middleware.
 */
const handler = (req: Request) => app.fetch(req);

export {
  handler as GET,
  handler as POST,
  handler as PUT,
  handler as PATCH,
  handler as DELETE,
  handler as OPTIONS,
};
