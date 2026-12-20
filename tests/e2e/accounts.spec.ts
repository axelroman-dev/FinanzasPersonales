import { accountCard, createAccount, expect, test } from "./fixtures";

test.use({ signedIn: true });

test.describe("cuentas", () => {
  test("sin cuentas muestra cómo empezar", async ({ page }) => {
    await page.goto("/accounts/");
    await expect(page.getByText("No tienes cuentas aún")).toBeVisible();
    await expect(page.getByRole("button", { name: "Crear primera cuenta" })).toBeVisible();
  });

  test("crear una cuenta la muestra con su balance", async ({ page }) => {
    await createAccount(page, { name: "BBVA Débito", balance: 1500.5 });
    await expect(accountCard(page, "BBVA Débito")).toContainText("$1,500.50");
    await expect(page.getByRole("heading", { level: 2, name: "Débito" })).toBeVisible();
  });

  test("una tarjeta de crédito muestra su deuda y lo disponible", async ({ page }) => {
    await page.goto("/accounts/");
    await page.getByRole("button", { name: "Crear primera cuenta" }).click();
    const dialog = page.getByRole("dialog", { name: "Nueva cuenta" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Visa Oro");
    await dialog.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Crédito", exact: true }).click();
    await dialog.getByLabel("Deuda actual", { exact: true }).fill("2000");
    await dialog.getByLabel("Límite de crédito", { exact: true }).fill("10000");
    await dialog.getByLabel("Día de corte", { exact: true }).fill("15");
    await dialog.getByLabel("Día de pago", { exact: true }).fill("5");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();

    const card = accountCard(page, "Visa Oro");
    await expect(card).toContainText("$2,000.00");
    await expect(card).toContainText("Disponible $8,000.00");
    await expect(card).toContainText("20% usado");
    await expect(card).toContainText("Día 15");
  });

  test("editar el balance lo actualiza", async ({ page }) => {
    await createAccount(page, { name: "Ahorro casa", balance: 100 });
    await accountCard(page, "Ahorro casa").getByRole("button", { name: /^Editar / }).click();
    const dialog = page.getByRole("dialog", { name: "Editar cuenta" });
    await dialog.getByLabel("Balance", { exact: true }).fill("350");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    await expect(accountCard(page, "Ahorro casa")).toContainText("$350.00");
  });

  test("archivar una cuenta la oculta sin cambiar el balance, y se puede reactivar", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await createAccount(page, { name: "Vieja", balance: 10 });
    await accountCard(page, "Vieja").getByRole("button", { name: /^Editar / }).click();
    await page.getByRole("dialog", { name: "Editar cuenta" }).getByRole("button", { name: "Archivar" }).click();
    await page.getByRole("dialog", { name: /Archivar la cuenta/ }).getByRole("button", { name: "Archivar" }).click();

    await expect(accountCard(page, "Vieja")).toBeHidden();
    await expect(page.getByText("En cuentas $1,010.00")).toBeVisible();
    await page.getByText("Cuentas archivadas (1)").click();
    await expect(accountCard(page, "Vieja")).toContainText("$10.00");

    // Su nombre sigue ocupado
    await page.getByRole("button", { name: "Nueva cuenta" }).click();
    const dialog = page.getByRole("dialog", { name: "Nueva cuenta" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("vieja");
    await dialog.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(dialog.getByText(/cuenta archivada llamada «Vieja»/)).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();

    // Sus movimientos se siguen viendo y editando
    await accountCard(page, "Vieja").getByRole("link", { name: "Ver movimientos" }).click();
    await expect(page.getByText("1 movimiento", { exact: true })).toBeVisible();
    await page.goto("/accounts/");
    await page.getByText("Cuentas archivadas (1)").click();
    await accountCard(page, "Vieja").getByRole("button", { name: "Reactivar" }).click();
    await expect(page.getByText(/Cuentas archivadas/)).toHaveCount(0);
    await expect(accountCard(page, "Vieja").getByRole("button", { name: "Editar Vieja" })).toBeVisible();
  });

  test("efectivo e inversión son tipos de cuenta y suman a lo disponible", async ({ page }) => {
    await createAccount(page, { name: "Cartera", balance: 300, type: "Efectivo" });
    await createAccount(page, { name: "Cetes", balance: 700, type: "Inversión" });
    await createAccount(page, { name: "Despensa", balance: 50, type: "Vales de despensa" });
    await expect(page.getByRole("heading", { level: 2, name: "Efectivo" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Inversión" })).toBeVisible();
    await expect(accountCard(page, "Despensa")).toContainText("No cuenta en el balance");
    await expect(page.getByText("En cuentas $1,000.00")).toBeVisible();
  });

  test("pagar una tarjeta baja su deuda y el saldo de la cuenta", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await createAccount(page, { name: "Visa", balance: 400, type: "Crédito" });
    await accountCard(page, "Visa").getByRole("button", { name: "Pagar tarjeta" }).click();
    const dialog = page.getByRole("dialog", { name: "Nuevo movimiento" });
    await expect(dialog.getByLabel("Monto", { exact: true })).toHaveValue("400");
    // Solo hay una cuenta de la que pagar: ya viene elegida
    await expect(dialog.getByRole("combobox").filter({ hasText: "Nómina" })).toBeVisible();
    await dialog.getByRole("button", { name: "Guardar pago" }).click();
    await expect(dialog).toBeHidden();
    await expect(accountCard(page, "Visa")).toContainText("$0.00");
    await expect(accountCard(page, "Visa").getByRole("button", { name: "Pagar tarjeta" })).toHaveCount(0);
    await expect(accountCard(page, "Nómina")).toContainText("$600.00");
  });
});
