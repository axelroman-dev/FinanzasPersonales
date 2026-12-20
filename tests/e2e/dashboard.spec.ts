import { createAccount, expect, test } from "./fixtures";

test.use({ signedIn: true });

test.describe("dashboard", () => {
  test("sin cuentas invita a crear la primera", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Agrega tu primera cuenta" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Balance real" })).toBeHidden();
    await page.getByRole("button", { name: "Agregar cuenta" }).click();
    const dialog = page.getByRole("dialog", { name: "Nueva cuenta" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Nómina");
    await dialog.getByLabel("Balance", { exact: true }).fill("1500");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();
    // El resumen aparece sin recargar
    await expect(page.getByRole("region", { name: "Balance real" })).toContainText("$1,500.00");
    await expect(page.getByText("Sin cortes ni pagos próximos")).toBeVisible();
  });

  test("el balance real resta la deuda y la tarjeta muestra sus fechas", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await page.getByRole("button", { name: "Nueva cuenta" }).click();
    const dialog = page.getByRole("dialog", { name: "Nueva cuenta" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Visa Oro");
    await dialog.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Crédito", exact: true }).click();
    await dialog.getByLabel("Deuda actual", { exact: true }).fill("300");
    await dialog.getByLabel("Día de corte", { exact: true }).fill("15");
    await dialog.getByLabel("Día de pago", { exact: true }).fill("5");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();

    await page.goto("/");
    // 1,000 disponibles − 300 de deuda
    const balance = page.getByRole("region", { name: "Balance real" });
    await expect(balance).toContainText("$700.00");
    await expect(balance).toContainText("−$300.00");
    const cards = page.getByRole("region", { name: "Próximos cortes y pagos" });
    await expect(cards).toContainText("Visa Oro");
    await expect(cards).toContainText("$300.00");
    await expect(cards).toContainText(/Corte 15 /);
    await expect(cards).toContainText(/Pago límite 5 /);
    await expect(page.getByRole("row", { name: /Tarjetas de crédito/ })).toContainText("−$300.00");
  });

  test("un gasto registrado aquí actualiza los indicadores y la gráfica", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await page.goto("/");
    await page.getByRole("button", { name: "Nuevo movimiento" }).click();
    const dialog = page.getByRole("dialog", { name: "Nuevo movimiento" });
    await dialog.getByLabel("Monto", { exact: true }).fill("250");
    await dialog.getByLabel("Descripción", { exact: true }).fill("Despensa");
    await dialog.getByRole("button", { name: "Guardar gasto" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("region", { name: "Balance real" })).toContainText("$750.00");
    await expect(page.getByRole("region", { name: /Lo que va de/ })).toContainText("−$250.00");
    await expect(page.getByRole("img", { name: /gastos \$250\.00/ })).toBeVisible();
  });
});

test.describe("dashboard en el celular", () => {
  test.use({ viewport: { width: 390, height: 700 } });

  test("el botón flotante abre el formulario y se esconde al bajar", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await page.goto("/");
    const fab = page.getByRole("button", { name: "Nuevo movimiento" });
    await expect(fab).toHaveCount(1);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(fab).toHaveCSS("opacity", "0");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(fab).toHaveCSS("opacity", "1");
    await fab.click();
    await expect(page.getByRole("dialog", { name: "Nuevo movimiento" })).toBeVisible();
  });
});
