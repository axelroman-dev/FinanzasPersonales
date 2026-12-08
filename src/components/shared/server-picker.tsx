"use client";

import { useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Server, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkServer, getServerUrl, isInsecureServer, parseServerUrl } from "@/lib/native/server";
import { changeServer } from "@/lib/session";

/**
 * Elegir el servidor en la app nativa, como el "servidor propio" de
 * Bitwarden: bajo el login muestra a cuál se conecta y deja cambiarlo. Antes
 * de guardar comprueba que ahí haya un servidor de la app que la acepte.
 */
export function ServerPicker() {
  const queryClient = useQueryClient();
  const current = useServerUrl();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEditing() {
    setValue(current ?? "");
    setError(null);
    setEditing(true);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseServerUrl(value);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const check = await checkServer(parsed.url);
      if (!check.ok) {
        setError(check.error);
        return;
      }
      await changeServer(parsed.url);
      notify();
      // Todo lo leído era del servidor anterior
      queryClient.clear();
      setEditing(false);
    } catch {
      setError("No se pudo cambiar de servidor. Inténtalo de nuevo.");
    } finally {
      setChecking(false);
    }
  }

  if (!editing && current) {
    // Discreto bajo el formulario: casi nunca se cambia
    return (
      <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Server className="h-3 w-3 shrink-0" />
        <span className="truncate" title={current}>
          {new URL(current).host}
        </span>
        {isInsecureServer(current) && (
          <span title="Conexión sin cifrar (http)">
            <TriangleAlert className="h-3 w-3 shrink-0 text-amber-500" />
          </span>
        )}
        <span aria-hidden>·</span>
        <button
          type="button"
          onClick={startEditing}
          className="hover:text-foreground hover:underline"
        >
          Cambiar servidor
        </button>
      </p>
    );
  }

  const parsed = parseServerUrl(value);
  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-3 rounded-md border p-3">
      <div className="space-y-2">
        <Label htmlFor="server-url">Servidor</Label>
        <Input
          id="server-url"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="finanzas.midominio.com"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
        />
        <p className="text-xs text-muted-foreground">
          La dirección de tu instalación de Finanzas Personales.
        </p>
      </div>
      {parsed.ok && isInsecureServer(parsed.url) && (
        <p className="flex gap-2 text-xs text-amber-500">
          <TriangleAlert className="h-4 w-4 shrink-0" />
          Con http:// tu contraseña y tus datos viajan sin cifrar. Úsalo solo en tu red de confianza.
        </p>
      )}
      {error && (
        <div className="rounded-md border border-destructive/20 bg-destructive/10 p-2 text-xs text-destructive">
          {error}
        </div>
      )}
      {current && current !== (parsed.ok ? parsed.url : null) && (
        <p className="text-xs text-muted-foreground">Al cambiar de servidor se cierra la sesión actual.</p>
      )}
      <div className="flex justify-end gap-2">
        {current && (
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
            Cancelar
          </Button>
        )}
        <Button type="submit" size="sm" disabled={checking}>
          {checking && <Loader2 className="h-4 w-4 animate-spin" />}
          {checking ? "Comprobando…" : "Guardar"}
        </Button>
      </div>
    </form>
  );
}

/** Servidor elegido (se actualiza al cambiarlo); null si aún no hay */
export function useServerUrl(): string | null {
  // localStorage solo existe en el navegador: en el export estático es null
  return useSyncExternalStore(subscribe, getServerUrl, () => null);
}

// El servidor guardado cambia solo desde este componente: basta con avisar
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function notify() {
  listeners.forEach((l) => l());
}
