import { apiFetch } from "@finanzas/client/api/client";

/** Sube los archivos pendientes de un movimiento; devuelve un error o null */
export async function uploadAttachments(
  transactionId: string,
  files: File[]
): Promise<string | null> {
  if (files.length === 0) return null;
  const form = new FormData();
  for (const f of files) form.append("files", f);
  const res = await apiFetch(`/api/transactions/${transactionId}/attachments`, {
    method: "POST",
    body: form,
  });
  if (res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return data.error || "No se pudieron subir los adjuntos";
}
