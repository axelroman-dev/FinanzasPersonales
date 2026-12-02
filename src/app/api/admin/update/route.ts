import { withAdmin } from "@/lib/api-route";
import { getAvailableUpdate } from "@/lib/update-check";

/** Versión nueva disponible del servidor, o null (solo admins: ellos actualizan) */
export async function GET() {
  return withAdmin(() => getAvailableUpdate());
}
