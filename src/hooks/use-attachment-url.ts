"use client";

import { useEffect, useState } from "react";
import { apiFetch, apiUrl } from "@/lib/api/client";
import { IS_NATIVE } from "@/lib/platform";

/**
 * URL para mostrar o abrir un recibo. En la web basta la de la API (la
 * cookie viaja sola); en las apps nativas hay que pedirlo con el token y
 * mostrarlo desde memoria (blob:).
 */
export function useAttachmentUrl(id: string): string | null {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!IS_NATIVE) return;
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

  return IS_NATIVE ? blobUrl : apiUrl(`/api/attachments/${id}`);
}

/** Enlace de descarga: en la web pide al servidor el archivo como adjunto */
export function downloadUrl(url: string): string {
  return url.startsWith("blob:") ? url : `${url}?download=1`;
}
