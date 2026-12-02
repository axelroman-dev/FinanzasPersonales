"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Wallet, ArrowLeftRight, Receipt } from "lucide-react";
import { useAdminStats } from "@/lib/api/queries";

/** Conteos del panel de administración (ver /api/admin/stats) */
export function AdminStatsView() {
  const { data, error } = useAdminStats();
  if (error) {
    return <p className="text-sm text-red-400">No se pudieron cargar los datos: {error.message}</p>;
  }
  if (!data) return <div className="h-32 rounded-lg bg-muted animate-pulse" aria-busy="true" />;

  const stats = [
    { label: "Usuarios totales", value: data.users, icon: Users },
    { label: "Usuarios activos", value: data.activeUsers, icon: Users },
    { label: "Cuentas", value: data.accounts, icon: Wallet },
    { label: "Transacciones", value: data.transactions, icon: ArrowLeftRight },
    { label: "Suscripciones", value: data.subscriptions, icon: Receipt },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-3">
      {stats.map((s) => {
        const Icon = s.icon;
        return (
          <Card key={s.label}>
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {s.label}
              </CardTitle>
              <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{s.value}</p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}