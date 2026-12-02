import { withUser } from "@/lib/api-route";
import { toMe } from "@/lib/queries/me";

export async function GET() {
  return withUser(async (user) => toMe(user));
}
