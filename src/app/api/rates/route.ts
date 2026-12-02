import { withUser } from "@/lib/api-route";
import { getUserConverter } from "@/lib/exchange-rates";
import { toSnapshot } from "@/lib/converter";

/** Tasas para convertir a la moneda principal (ver lib/converter) */
export async function GET() {
  return withUser(async (user) => toSnapshot(await getUserConverter(user)));
}
