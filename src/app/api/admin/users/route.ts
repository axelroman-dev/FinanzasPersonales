import { withAdmin } from "@/lib/api-route";
import { getAdminUsers } from "@/lib/queries/admin";

export async function GET() {
  return withAdmin(getAdminUsers);
}
