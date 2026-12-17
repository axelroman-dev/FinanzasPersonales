import type { SessionUser } from "@finanzas/api/lib/auth";

/** Variables del contexto de Hono compartidas por toda la API */
export type AppEnv = {
  Variables: {
    /** Lo pone requireUser/requireAdmin: el usuario de la sesión */
    user: SessionUser;
    /** Memo por petición de la sesión (undefined = aún no se consultó) */
    sessionUser: SessionUser | null | undefined;
  };
};
