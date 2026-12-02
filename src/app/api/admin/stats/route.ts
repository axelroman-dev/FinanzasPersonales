import { withAdmin } from "@/lib/api-route";
import { getAdminStats } from "@/lib/queries/admin";

export async function GET() {
  return withAdmin(() => getAdminStats());
}
