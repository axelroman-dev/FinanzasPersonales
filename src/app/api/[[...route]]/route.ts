import { app } from "@/server/app";

/**
 * Le entrega a Hono (src/server) las peticiones de /api que no tienen un
 * route.ts propio: Next prioriza los específicos sobre este comodín.
 * OPTIONS no se exporta: el preflight CORS lo responde src/proxy.ts.
 */
const handler = (req: Request) => app.fetch(req);

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
