"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@finanzas/client/api/client";

/**
 * URL para mostrar o abrir un recibo. La API pide el token Bearer, que un
 * <img> o un enlace no mandan: se pide con apiFetch y se muestra desde
 * memoria (blob:).
 */
export function useAttachmentUrl(id: string): string | null {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    apiFetch(`/api/attachments/${id}`)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || cancelled) return;
        url = URL.createObjectURL(blob);
        setBlobUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);

  return blobUrl;
}
