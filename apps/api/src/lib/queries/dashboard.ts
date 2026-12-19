import type { SessionUser } from "@finanzas/api/lib/auth";
import {
  calculateBalance,
  getFlowTotals,
  getMonthlyFlow,
  getUnrecordedTotal,
  getUpcomingCreditEvents,
} from "@finanzas/api/lib/balance";
import { getUserConverter } from "@finanzas/api/lib/exchange-rates";
import { samePeriodLastMonth } from "@finanzas/api/lib/month-period";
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
  const lastMonth = samePeriodLastMonth(now);
  const [balance, events, flow, unrecorded, previous] = await Promise.all([
    calculateBalance(user.id, converter),
    getUpcomingCreditEvents(user.id),
    getMonthlyFlow(user.id, converter),
    getUnrecordedTotal(
      user.id,
      new Date(now.getFullYear(), now.getMonth(), 1),
      new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59),
      converter
    ),
    getFlowTotals(user.id, lastMonth.from, lastMonth.to, converter),
  ]);
  return {
    balance,
    events: events.map((e) => ({ ...e, date: e.date.toISOString() })),
    // El día de hoy en el servidor, que es con el que se armó `flow`
    period: { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() },
    flow,
    // Ingresos y gastos de los mismos días del mes anterior
    previous,
    unrecorded,
    rates: ratesInfo(converter),
  };
}

export type DashboardDTO = Awaited<ReturnType<typeof getDashboard>>;
