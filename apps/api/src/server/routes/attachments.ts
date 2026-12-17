import { Hono } from "hono";
import { AttachmentError, deleteAttachment, readAttachment } from "@finanzas/api/lib/attachments";
import type { AppEnv } from "../env";
import { requireUser } from "../middleware/session";

export const attachments = new Hono<AppEnv>()
  .use(requireUser)

  /**
   * Descarga un adjunto del usuario, descifrado. Los headers impiden que el
   * navegador lo interprete como otra cosa o que un PDF ejecute código en el
   * origen de la app. ?download=1 lo baja en lugar de mostrarlo.
   */
  .get("/:id", async (c) => {
    try {
      const { attachment, data } = await readAttachment(c.var.user.id, c.req.param("id"));
      const download = c.req.query("download") === "1";
      return c.body(new Uint8Array(data), 200, {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(data.length),
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
        "Cache-Control": "private, no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
      });
    } catch (error) {
      if (error instanceof AttachmentError) return c.json({ error: error.message }, error.status);
      console.error("Read attachment error:", error);
      return c.json({ error: "Error al leer el adjunto" }, 500);
    }
  })

  .delete("/:id", async (c) => {
    try {
      await deleteAttachment(c.var.user.id, c.req.param("id"));
      return c.json({ ok: true });
    } catch (error) {
      if (error instanceof AttachmentError) return c.json({ error: error.message }, error.status);
      console.error("Delete attachment error:", error);
      return c.json({ error: "Error al eliminar el adjunto" }, 500);
    }
  });
