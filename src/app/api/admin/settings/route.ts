import { withAdmin } from "@/lib/api-route";
import { getAdminSettings } from "@/lib/queries/admin";

export async function GET() {
  return withAdmin(getAdminSettings);
}
