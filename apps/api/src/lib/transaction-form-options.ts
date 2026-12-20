import type { Account } from "@prisma/client";
import type { SessionUser } from "@finanzas/api/lib/auth";
import { getCategoryTree } from "@finanzas/api/lib/categories";
import { attachmentsEnabled } from "@finanzas/api/lib/storage/crypto";
import { getKnownDescriptions } from "@finanzas/api/lib/known-descriptions";
import { allowedCurrencies } from "@finanzas/shared/currencies";
import { getUserConverter } from "@finanzas/api/lib/exchange-rates";
import { prisma } from "@finanzas/api/lib/db";

/**
 * Lo que necesita el formulario de movimientos, para cualquier página que lo
 * abra (movimientos, cuentas). Sin `accounts` las consulta.
 */
export async function getTransactionFormOptions(
  user: SessionUser,
  accounts?: Account[]
) {
  accounts ??= await prisma.account.findMany({ where: { userId: user.id } });
  const [categories, descriptions, converter] = await Promise.all([
    getCategoryTree(user.id),
    getKnownDescriptions(user.id),
    getUserConverter(user),
  ]);

  // Para capturar montos en otra moneda que la cuenta: cuánto vale 1 de cada
  // moneda en la principal, con la tasa de hoy
  const currencies = allowedCurrencies(user);
  const rates: Record<string, number> = {};
  for (const c of new Set([...currencies, ...accounts.map((a) => a.currency)])) {
    const r = converter.rate(c, user.primaryCurrency);
    if (r) rates[c] = r;
  }

  // En los selectores, por nombre
  const byName = [...accounts].sort((a, b) => a.name.localeCompare(b.name));
  const sorted = byName.filter((a) => !a.archivedAt);
  const option = (a: Account) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    balance: Number(a.balance),
    currency: a.currency,
  });

  return {
    accounts: sorted.map(option),
    // Para filtrar y corregir sus movimientos; no reciben nuevos
    archivedAccounts: byName.filter((a) => a.archivedAt).map(option),
    creditAccounts: sorted
      .filter((a) => a.type === "CREDIT")
      .map((a) => ({
        id: a.id,
        name: a.name,
        creditLimit: a.creditLimit ? Number(a.creditLimit) : null,
      })),
    categories,
    attachmentsEnabled: attachmentsEnabled(),
    descriptions,
    currencies,
    rates,
  };
}
