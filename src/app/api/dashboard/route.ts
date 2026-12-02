import { withUser } from "@/lib/api-route";
import { getDashboard } from "@/lib/queries/dashboard";

/** Balance real, flujo del mes y próximos eventos (página de inicio) */
export async function GET() {
  return withUser(getDashboard);
}
