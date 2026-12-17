import type { SessionUser } from "@finanzas/api/lib/auth";
import {
  calculateBalance,
  getMonthlyFlow,
  getUnrecordedTotal,
  getUpcomingCreditEvents,
} from "@finanzas/api/lib/balance";
import { getUserConverter } from "@finanzas/api/lib/exchange-rates";
import { ratesInfo } from "@finanzas/shared/converter";
import { chargeDueSubscriptions } from "@finanzas/api/lib/subscription-charges";

/**
 * Todo lo del Dashboard en la moneda principal. Antes registra los cobros de
 * suscripciones que ya tocan, igual que hacía la página.
 */
export async function getDashboard(user: SessionUser) {
  await chargeDueSubscriptions(user.id);
  const now = new Date();
  const converter = await getUserConverter(user);
  const [balance, events, flow, unrecorded] = await Promise.all([
    calculateBalance(user.id, converter),
    getUpcomingCreditEvents(user.id),
    getMonthlyFlow(user.id, converter),
    getUnrecordedTotal(
      user.id,
      new Date(now.getFullYear(), now.getMonth(), 1),
      new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59),
      converter
    ),
  ]);
  return {
    balance,
    events: events.map((e) => ({ ...e, date: e.date.toISOString() })),
    flow,
    unrecorded,
    rates: ratesInfo(converter),
  };
}

export type DashboardDTO = Awaited<ReturnType<typeof getDashboard>>;
