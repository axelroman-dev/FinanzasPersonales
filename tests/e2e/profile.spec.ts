import { createAccount, expect, login, test } from "./fixtures";

test.use({ signedIn: true });

test.describe("perfil", () => {
  test("cambiar el nombre", async ({ page }) => {
    await page.goto("/profile/");
    await page.getByLabel("Nombre", { exact: true }).fill("Ana Pruebas");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Perfil actualizado correctamente")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Ana Pruebas");
  });

  test("agregar una moneda con tipo de cambio manual", async ({ page }) => {
    await page.goto("/profile/");
    await page.getByRole("button", { name: "Cambiar proveedor" }).click();
    await page.getByRole("combobox").filter({ hasText: /Banco|Tesoro|ExchangeRate/ }).click();
    await page.getByRole("option", { name: "Manual" }).click();
    await page.getByRole("combobox").filter({ hasText: "Agregar moneda…" }).click();
    await page.getByPlaceholder("Buscar moneda…").fill("USD");
    await page.getByRole("option", { name: /USD/ }).first().click();
    await page.getByLabel("1 USD =").fill("17.5");
    await page.getByRole("button", { name: "Guardar monedas" }).click();
    await expect(page.getByText("Monedas actualizadas")).toBeVisible();

    await page.reload();
    await expect(page.getByRole("button", { name: "Quitar USD" })).toBeVisible();
    await expect(page.getByText("Manual", { exact: true }).first()).toBeVisible();
  });

  test("cambiar la contraseña", async ({ page, user }) => {
    await page.goto("/profile/");
    await page.getByRole("button", { name: "Cambiar contraseña" }).click();
    const dialog = page.getByRole("dialog", { name: "Cambiar contraseña" });
    await dialog.getByLabel("Contraseña actual", { exact: true }).fill(user.password);
    await dialog.getByLabel("Nueva contraseña", { exact: true }).fill("otra-clave-123");
    await dialog.getByLabel("Confirmar nueva contraseña").fill("otra-clave-124");
    await dialog.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(dialog.getByText("Las contraseñas no coinciden")).toBeVisible();

    await dialog.getByLabel("Confirmar nueva contraseña").fill("otra-clave-123");
    await dialog.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Hola, / })).toBeVisible();

    // La nueva sirve para entrar
    await page.goto("/profile/");
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login/);
    await login(page, { ...user, password: "otra-clave-123" });
  });

  test("exportar y volver a importar mis datos", async ({ page }) => {
    await createAccount(page, { name: "Ahorro", balance: 500 });
    await page.goto("/profile/");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exportar mis datos" }).click();
    const file = await (await download).path();

    await page.locator('input[type="file"]').setInputFiles({
      name: "finanzas.zip",
      mimeType: "application/zip",
      buffer: (await import("node:fs")).readFileSync(file),
    });
    await expect(page.getByText("Resumen")).toBeVisible();
    await page.getByRole("button", { name: "Importar", exact: true }).click();
    await expect(page.getByText("Importación completada")).toBeVisible();
  });

  test("limpiar mis datos pide la contraseña y la palabra", async ({ page, user }) => {
    await createAccount(page, { name: "Ahorro", balance: 500 });
    await page.goto("/profile/");
    await page.getByRole("button", { name: "Limpiar datos" }).click();
    const dialog = page.getByRole("dialog", { name: "Limpiar mis datos" });
    const submit = dialog.getByRole("button", { name: "Limpiar datos" });
    await dialog.getByLabel("Contraseña actual").fill(user.password);
    await expect(submit).toBeDisabled();
    await dialog.getByLabel(/para confirmar/).fill("LIMPIAR");
    await submit.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Listo.")).toBeVisible();

    await page.goto("/accounts/");
    await expect(page.getByText("Ahorro")).toBeHidden();
  });

  test("eliminar mi cuenta cierra la sesión", async ({ page, user }) => {
    await page.goto("/profile/");
    await page.getByRole("button", { name: "Eliminar cuenta" }).click();
    const dialog = page.getByRole("dialog", { name: "Eliminar mi cuenta" });
    await dialog.getByLabel("Contraseña actual").fill(user.password);
    await dialog.getByLabel(/para confirmar/).fill("ELIMINAR");
    await dialog.getByRole("button", { name: "Eliminar cuenta" }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("perfil en el celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("cada ajuste se abre en una hoja", async ({ page }) => {
    await page.goto("/profile/");
    await page.getByRole("button", { name: /^Nombre/ }).click();
    const sheet = page.getByRole("dialog", { name: "Datos" });
    await sheet.getByLabel("Nombre", { exact: true }).fill("Ana Celular");
    await sheet.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(sheet.getByText("Perfil actualizado correctamente")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: /^Nombre/ })).toContainText("Ana Celular");

    await page.getByRole("button", { name: /^Tipo de cambio/ }).click();
    await expect(page.getByRole("dialog", { name: "Monedas" }).getByRole("button", { name: "Guardar monedas" })).toBeVisible();
  });
});
