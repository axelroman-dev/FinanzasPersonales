import type { Page } from "@playwright/test";
import { accountCard, createAccount, expect, test } from "./fixtures";

test.use({ signedIn: true });

async function openNewTransaction(page: Page) {
  await page.goto("/transactions/");
  await page.getByRole("button", { name: "Nuevo movimiento" }).click();
  return page.getByRole("dialog", { name: "Nuevo movimiento" });
}

/** Elige una opción de un combobox del diálogo (tipo, cuenta, categoría) */
async function choose(page: Page, combobox: ReturnType<Page["getByRole"]>, option: string | RegExp) {
  await combobox.click();
  await page.getByRole("option", { name: option }).first().click();
}

/** La fila (o tarjeta, en móvil) visible de un movimiento */
function transactionRow(page: Page, description: string) {
  return page.getByText(description, { exact: true }).filter({ visible: true });
}

test.describe("movimientos", () => {
  test("sin movimientos lo dice", async ({ page }) => {
    await page.goto("/transactions/");
    await expect(page.getByText("No hay movimientos")).toBeVisible();
  });

  test("un gasto con categoría aparece en la lista y baja el saldo", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });

    const dialog = await openNewTransaction(page);
    await dialog.getByLabel("Monto", { exact: true }).fill("250");
    await dialog.getByLabel("Descripción", { exact: true }).fill("Despensa semanal");
    // Con una sola cuenta ya viene elegida
    await expect(dialog.getByRole("combobox").filter({ hasText: "Nómina" })).toBeVisible();
    await choose(page, dialog.getByRole("combobox").filter({ hasText: "Sin categoría" }), /Supermercado/);
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();

    await expect(transactionRow(page, "Despensa semanal")).toBeVisible();
    await expect(page.getByText("Supermercado").filter({ visible: true }).first()).toBeVisible();

    await page.goto("/accounts/");
    await expect(accountCard(page, "Nómina")).toContainText("$750.00");
  });

  test("un ingreso sube el saldo", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });

    const dialog = await openNewTransaction(page);
    await choose(page, dialog.getByRole("combobox").filter({ hasText: "Gasto" }), "Ingreso");
    await dialog.getByLabel("Monto", { exact: true }).fill("5000");
    await dialog.getByLabel("Descripción", { exact: true }).fill("Quincena");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();
    await expect(transactionRow(page, "Quincena")).toBeVisible();

    await page.goto("/accounts/");
    await expect(accountCard(page, "Nómina")).toContainText("$6,000.00");
  });

  test("una transferencia mueve el dinero entre cuentas", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await createAccount(page, { name: "Ahorro", balance: 0 });

    const dialog = await openNewTransaction(page);
    await choose(page, dialog.getByRole("combobox").filter({ hasText: "Gasto" }), "Transferencia");
    await dialog.getByLabel("Monto", { exact: true }).fill("400");
    await dialog.getByLabel("Descripción", { exact: true }).fill("Apartar");
    await choose(page, dialog.getByRole("combobox").filter({ hasText: "Selecciona cuenta" }).first(), /Nómina/);
    await choose(page, dialog.getByRole("combobox").filter({ hasText: "Selecciona cuenta destino" }), /Ahorro/);
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();

    await page.goto("/accounts/");
    await expect(accountCard(page, "Nómina")).toContainText("$600.00");
    await expect(accountCard(page, "Ahorro")).toContainText("$400.00");
  });

  test("editar y eliminar un movimiento", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    let dialog = await openNewTransaction(page);
    await dialog.getByLabel("Monto", { exact: true }).fill("100");
    await dialog.getByLabel("Descripción", { exact: true }).fill("Café");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Editar Café" }).filter({ visible: true }).click();
    dialog = page.getByRole("dialog", { name: "Editar movimiento" });
    await dialog.getByLabel("Monto", { exact: true }).fill("120");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("$120.00").filter({ visible: true }).first()).toBeVisible();

    await page.getByRole("button", { name: "Editar Café" }).filter({ visible: true }).click();
    await page.getByRole("dialog", { name: "Editar movimiento" }).getByRole("button", { name: "Eliminar" }).click();
    await page.getByRole("button", { name: "Eliminar", exact: true }).last().click();
    await expect(transactionRow(page, "Café")).toHaveCount(0);

    await page.goto("/accounts/");
    await expect(accountCard(page, "Nómina")).toContainText("$1,000.00");
  });
});
