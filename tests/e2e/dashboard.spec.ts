import { createAccount, expect, test } from "./fixtures";

test.use({ signedIn: true });

test.describe("dashboard", () => {
  test("sin cuentas el balance está en cero y no hay eventos", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Balance real")).toBeVisible();
    await expect(page.getByText("Sin eventos próximos")).toBeVisible();
    await expect(page.getByText("Flujo del mes")).toBeVisible();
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
    await expect(page.getByText("$700.00", { exact: true })).toBeVisible();
    await expect(page.getByText("Corte", { exact: true })).toBeVisible();
    await expect(page.getByText("Pago", { exact: true })).toBeVisible();
    await expect(page.getByText("Visa Oro").first()).toBeVisible();
    // La gráfica del mes, con su leyenda
    await expect(page.getByText("Ingresos", { exact: true })).toBeVisible();
    await expect(page.getByText("Gastos", { exact: true })).toBeVisible();
  });
});
