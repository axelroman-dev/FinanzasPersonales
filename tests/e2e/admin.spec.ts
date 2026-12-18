import { prisma } from "@finanzas/api/lib/db";
import { createUser, E2E_DOMAIN, expect, login, test } from "./fixtures";

test.describe("administración", () => {
  test("un usuario normal no entra al panel", async ({ page, user }) => {
    await login(page, user);
    await page.goto("/admin/");
    await expect(page.getByRole("heading", { level: 1, name: /^Hola, / })).toBeVisible();
    await expect(page.getByText("Panel de administración")).toBeHidden();
  });

  test.describe("como admin", () => {
    test.beforeEach(async ({ page, user }) => {
      await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
      await login(page, user);
    });

    test("muestra los conteos del sistema", async ({ page }) => {
      await page.goto("/admin/");
      await expect(page.getByRole("heading", { level: 1, name: "Administración" })).toBeVisible();
      for (const label of ["Usuarios totales", "Usuarios activos", "Cuentas", "Transacciones", "Suscripciones"]) {
        await expect(page.getByRole("main").getByText(label, { exact: true })).toBeVisible();
      }
    });

    test("crear un usuario con contraseña temporal y administrarlo", async ({ page }) => {
      const email = `nuevo-${Date.now()}@${E2E_DOMAIN}`;
      await page.goto("/admin/users/");
      await page.getByRole("button", { name: "Nuevo usuario" }).click();
      const dialog = page.getByRole("dialog", { name: "Crear nuevo usuario" });
      await dialog.getByLabel("Nombre", { exact: true }).fill("Beto Nuevo");
      await dialog.getByLabel("Email", { exact: true }).fill(email);
      await dialog.getByLabel("Contraseña temporal").fill("temporal-123");
      await dialog.getByRole("button", { name: "Crear usuario" }).click();
      await expect(dialog).toBeHidden();

      const row = page.getByRole("row").filter({ hasText: email });
      await expect(row).toContainText("Contraseña temporal");
      await expect(row).toContainText("Activo");

      await row.getByRole("button").click();
      await page.getByRole("menuitem", { name: "Desactivar" }).click();
      await expect(row).toContainText("Inactivo");

      await row.getByRole("button").click();
      await page.getByRole("menuitem", { name: "Hacer admin" }).click();
      await expect(row.getByText("Admin", { exact: true })).toBeVisible();

      await row.getByRole("button").click();
      await page.getByRole("menuitem", { name: "Eliminar" }).click();
      await page
        .getByRole("dialog", { name: "¿Eliminar este usuario?" })
        .getByRole("button", { name: "Eliminar usuario" })
        .click();
      await expect(row).toBeHidden();
    });

    test("no puede desactivarse ni eliminarse a sí mismo", async ({ page, user }) => {
      await page.goto("/admin/users/");
      const row = page.getByRole("row").filter({ hasText: user.email });
      await row.getByRole("button").click();
      await expect(page.getByRole("menuitem", { name: "Desactivar" })).toBeDisabled();
      await expect(page.getByRole("menuitem", { name: "Eliminar" })).toBeDisabled();
    });

    test("ajustes: registro y correo", async ({ page }) => {
      await page.goto("/admin/settings/");
      await expect(page.getByText("Desactivado", { exact: true })).toBeVisible();
      const toggle = page.getByRole("switch");
      const before = await toggle.getAttribute("aria-checked");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-checked", before === "true" ? "false" : "true");
      await expect(page.getByText(/Última actualización: .* por /)).toBeVisible();
      // Se deja como estaba: es un ajuste de todo el sistema
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-checked", before!);
    });

    test("el export global se puede revisar antes de importar", async ({ page }) => {
      await createUser();
      await page.goto("/admin/settings/");
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Exportar todo (sistema)" }).click();
      const file = await (await download).path();
      await page.locator('input[type="file"]').setInputFiles({
        name: "global.zip",
        mimeType: "application/zip",
        buffer: (await import("node:fs")).readFileSync(file),
      });
      await expect(page.getByText("Importación global", { exact: true })).toBeVisible();
      await expect(page.getByText("Existente").first()).toBeVisible();
      await page.getByRole("button", { name: "Cancelar" }).click();
      await expect(page.getByRole("button", { name: "Exportar todo (sistema)" })).toBeVisible();
    });
  });
});
