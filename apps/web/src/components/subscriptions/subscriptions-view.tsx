"use client";

import { formatCurrency, formatDate, formatShortDate } from "@finanzas/client/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pencil, Plus, Receipt } from "lucide-react";
import { SubscriptionActions } from "@/components/subscriptions/subscription-actions";
import { RatesNotice } from "@/components/shared/rates-notice";
import { PageError, PageSkeleton } from "@/components/shared/page-states";
import { useAccounts, useCategories, useMe, useSubscriptions } from "@/lib/api/queries";

/** Página de Suscripciones: lee de la API (ver lib/queries/subscriptions) */
export function SubscriptionsView() {
  const me = useMe();
  const subs = useSubscriptions();
  const accountsQuery = useAccounts();
  const categoriesQuery = useCategories();

  const error = me.error ?? subs.error ?? accountsQuery.error ?? categoriesQuery.error;
  if (error) return <PageError what="las suscripciones" error={error} width="max-w-5xl" />;
  if (!me.data || !subs.data || !accountsQuery.data || !categoriesQuery.data) {
    return <PageSkeleton width="max-w-5xl" />;
  }

  const currencies = me.data.currencies;
  const { subscriptions, summary, realBalance, rates } = subs.data;
  const accounts = accountsQuery.data;
  // Las suscripciones son gastos: solo categorías de gasto
  const categories = categoriesQuery.data.filter((c) => c.kind === "EXPENSE");

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Suscripciones</h1>
          <p className="text-muted-foreground">
            Tus cargos recurrentes; se registran solos en su fecha
          </p>
        </div>
        <SubscriptionActions
          mode="create"
          categories={categories}
          currencies={currencies}
          accounts={accounts}
        >
          <Button>
            <Plus className="h-4 w-4" />
            Nueva suscripción
          </Button>
        </SubscriptionActions>
      </div>

      <Card>
        <CardContent className="p-6 space-y-3">
          <div className="flex justify-between items-baseline">
            <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
              Total mensual activo
            </p>
            <p className="text-3xl font-bold">{formatCurrency(summary.activeTotal, rates.base)}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-muted-foreground">Pagado este mes</p>
              <p className="font-semibold text-emerald-400 tabular-nums">
                {formatCurrency(summary.paidTotal, rates.base)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Pendiente este mes</p>
              <p className="font-semibold text-amber-400 tabular-nums">
                {formatCurrency(summary.pendingTotal, rates.base)}
              </p>
            </div>
          </div>
          <div className="pt-3 border-t space-y-1">
            <div className="flex justify-between items-baseline">
              <p className="text-sm text-muted-foreground">
                Después de pagar las pendientes, tu balance quedaría en:
              </p>
              <p
                className={`text-xl font-bold ${
                  realBalance >= 0 ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {formatCurrency(realBalance, rates.base)}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              En su fecha de cobro, cada suscripción activa se registra sola como
              un gasto en su cuenta. Las anuales suman al total mensual 1/12 de su
              monto y solo cuentan como pendientes en su mes.
            </p>
            <RatesNotice rates={rates} />
          </div>
        </CardContent>
      </Card>

      {subscriptions.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <Receipt className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">
              No tienes suscripciones
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              Agrega tus cargos recurrentes para ver el impacto en tu balance
            </p>
            <SubscriptionActions
              mode="create"
              categories={categories}
              currencies={currencies}
              accounts={accounts}
            >
              <Button>
                <Plus className="h-4 w-4" />
                Agregar primera
              </Button>
            </SubscriptionActions>
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        {subscriptions.map((sub) => (
          <Card key={sub.id} className={!sub.isActive ? "opacity-60" : ""}>
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-medium truncate">{sub.name}</p>
                  {!sub.isActive ? (
                    <Badge variant="secondary" className="text-xs">
                      Inactiva
                    </Badge>
                  ) : sub.monthStatus === null ? null : sub.monthStatus === "PAID" ? (
                    <Badge variant="success" className="text-xs">
                      Cobrada este mes
                    </Badge>
                  ) : (
                    <Badge variant="warning" className="text-xs">
                      Pendiente
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {sub.accountName} • {scheduleLabel(sub)}
                  {sub.nextChargeAt && ` • Próximo cobro: ${nextChargeLabel(sub.nextChargeAt)}`}
                  {sub.categoryLabel && ` • ${sub.categoryLabel}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-lg font-semibold tabular-nums">
                    {formatCurrency(sub.amount, sub.currency)}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">
                      {sub.frequency === "YEARLY" ? "/año" : "/mes"}
                    </span>
                  </p>
                  {/* Se cobra convertido a la moneda de la cuenta con la tasa del día */}
                  {sub.currency !== sub.accountCurrency && (
                    <SubscriptionConversion
                      amount={sub.amount}
                      from={sub.currency}
                      to={sub.accountCurrency}
                      rate={sub.accountRate}
                    />
                  )}
                </div>
                <SubscriptionActions
                  mode="edit"
                  categories={categories}
                  currencies={currencies}
                  accounts={accounts}
                  subscription={{
                    id: sub.id,
                    name: sub.name,
                    amount: sub.amount,
                    currency: sub.currency,
                    billingDay: sub.billingDay,
                    frequency: sub.frequency,
                    billingMonth: sub.billingMonth,
                    categoryId: sub.categoryId,
                    isActive: sub.isActive,
                    accountId: sub.accountId,
                  }}
                >
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label={`Editar ${sub.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </SubscriptionActions>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

/** "≈ $357.12 MXN hoy" bajo una suscripción en otra moneda que su cuenta */
function SubscriptionConversion({
  amount,
  from,
  to,
  rate,
}: {
  amount: number;
  from: string;
  to: string;
  rate: number | null;
}) {
  if (!rate) {
    return (
      <p className="text-xs text-amber-400">
        Sin tipo de cambio {from}→{to}: no se cobrará hasta tenerlo
      </p>
    );
  }
  return (
    <p className="text-xs text-muted-foreground tabular-nums">
      ≈ {formatCurrency(amount * rate, to)} hoy
    </p>
  );
}

const monthName = new Intl.DateTimeFormat("es-MX", { month: "long" });

/** "Mensual, día 9" o "Anual, 9 de marzo" */
function scheduleLabel(sub: {
  frequency: "MONTHLY" | "YEARLY";
  billingDay: number;
  billingMonth: number | null;
}): string {
  if (sub.frequency === "MONTHLY") return `Mensual, día ${sub.billingDay}`;
  const month = monthName.format(new Date(2000, (sub.billingMonth ?? 1) - 1, 1));
  return `Anual, ${sub.billingDay} de ${month}`;
}

/** Fecha del próximo cobro; con año si no es este */
function nextChargeLabel(nextChargeAt: string): string {
  const next = new Date(nextChargeAt);
  return next.getFullYear() === new Date().getFullYear()
    ? formatShortDate(next)
    : formatDate(next);
}
