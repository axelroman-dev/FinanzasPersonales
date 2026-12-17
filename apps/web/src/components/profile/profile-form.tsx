"use client";

import { useState, useTransition } from "react";
import { useRefreshData } from "@/hooks/use-refresh-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { apiFetch } from "@finanzas/client/api/client";

export function ProfileForm({
  initialName,
  initialEmail,
  role,
  isSystem,
}: {
  initialName: string;
  initialEmail: string;
  role: "USER" | "ADMIN";
  isSystem: boolean;
}) {
  const refreshData = useRefreshData();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [name, setName] = useState(initialName);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!name.trim()) {
      setError("El nombre no puede estar vacío");
      return;
    }

    startTransition(async () => {
      const res = await apiFetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Error al actualizar");
        return;
      }

      setSuccess(true);
      refreshData();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Nombre</Label>
        <Input
          id="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={100}
          disabled={isSystem}
          readOnly={isSystem}
          className={isSystem ? "bg-muted/30" : undefined}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <div className="flex items-center gap-2">
          <Input
            id="email"
            value={initialEmail}
            disabled
            readOnly
            className="bg-muted/30"
          />
          <Badge variant="outline" className="shrink-0">
            {role === "ADMIN" ? "Admin" : "Usuario"}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {isSystem
            ? "El nombre y el email del administrador del sistema no se pueden modificar"
            : "El email no se puede modificar"}
        </p>
      </div>

      {error && (
        <div className="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-md bg-emerald-500/10 border border-emerald-500/20 p-3 text-sm text-emerald-400">
          Perfil actualizado correctamente
        </div>
      )}

      {!isSystem && (
        <Button type="submit" disabled={isPending} className="w-full">
          {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          Guardar cambios
        </Button>
      )}
    </form>
  );
}