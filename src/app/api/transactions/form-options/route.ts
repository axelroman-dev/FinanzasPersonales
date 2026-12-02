import { withUser } from "@/lib/api-route";
import { getTransactionFormOptions } from "@/lib/transaction-form-options";

/** Lo que necesita el formulario de movimientos (cuentas, categorías, tasas…) */
export async function GET() {
  return withUser((user) => getTransactionFormOptions(user));
}
