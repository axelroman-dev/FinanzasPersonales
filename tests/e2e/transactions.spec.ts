import type { Page } from "@playwright/test";
import { prisma } from "@finanzas/api/lib/db";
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
  test("sin cuentas manda a crear una; sin movimientos lo dice", async ({ page, user }) => {
    await page.goto("/transactions/");
    await expect(page.getByRole("link", { name: "Ir a Cuentas" })).toBeVisible();
    await prisma.account.create({ data: { userId: user.id, name: "Nómina", type: "DEBIT" } });
    await page.reload();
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
    await dialog.getByRole("button", { name: /^Guardar (gasto|ingreso|transferencia)$/ }).click();
    await expect(dialog).toBeHidden();

    await expect(transactionRow(page, "Despensa semanal")).toBeVisible();
    await expect(page.getByText("Supermercado").filter({ visible: true }).first()).toBeVisible();

    await page.goto("/accounts/");
    await expect(accountCard(page, "Nómina")).toContainText("$750.00");
  });

  test("un ingreso sube el saldo", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });

    const dialog = await openNewTransaction(page);
    await dialog.getByRole("radio", { name: "Ingreso" }).click();
    await dialog.getByLabel("Monto", { exact: true }).fill("5000");
    await dialog.getByLabel("Descripción", { exact: true }).fill("Quincena");
    await dialog.getByRole("button", { name: /^Guardar (gasto|ingreso|transferencia)$/ }).click();
    await expect(dialog).toBeHidden();
    await expect(transactionRow(page, "Quincena")).toBeVisible();

    await page.goto("/accounts/");
    await expect(accountCard(page, "Nómina")).toContainText("$6,000.00");
  });

  test("una transferencia mueve el dinero entre cuentas", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await createAccount(page, { name: "Ahorro", balance: 0 });

    const dialog = await openNewTransaction(page);
    await dialog.getByRole("radio", { name: "Transferencia" }).click();
    await dialog.getByLabel("Monto", { exact: true }).fill("400");
    await dialog.getByLabel("Descripción", { exact: true }).fill("Apartar");
    await choose(page, dialog.getByRole("combobox").filter({ hasText: "Selecciona cuenta" }).first(), /Nómina/);
    await choose(page, dialog.getByRole("combobox").filter({ hasText: "Selecciona cuenta destino" }), /Ahorro/);
    await dialog.getByRole("button", { name: /^Guardar (gasto|ingreso|transferencia)$/ }).click();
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
    await dialog.getByRole("button", { name: /^Guardar (gasto|ingreso|transferencia)$/ }).click();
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

  test("buscar, cambiar de periodo y cargar más", async ({ page, user }) => {
    const account = await prisma.account.create({ data: { userId: user.id, name: "Nómina", type: "DEBIT", balance: 0 } });
    const now = new Date();
    const day = (months: number, d: number) => new Date(now.getFullYear(), now.getMonth() + months, d, 12);
    const row = { userId: user.id, accountId: account.id, type: "EXPENSE" as const, amount: 10 };
    await prisma.transaction.createMany({
      data: [
        { ...row, description: "Café del mes", date: day(0, 1) },
        { ...row, description: "Café pasado", date: day(-1, 5) },
        ...Array.from({ length: 60 }, (_, i) => ({ ...row, description: `Viejo ${i}`, date: day(-3, 5) })),
        { ...row, description: "El primero", date: day(-4, 5) },
      ],
    });

    // De entrada, el mes en curso; abajo, el anterior
    await page.goto("/transactions/");
    await expect(transactionRow(page, "Café del mes")).toBeVisible();
    await expect(transactionRow(page, "Café pasado")).toHaveCount(0);
    await page.getByRole("button", { name: /^Ver / }).click();
    await expect(transactionRow(page, "Café pasado")).toBeVisible();

    await page.getByRole("button", { name: /^Periodo/ }).click();
    await page.getByRole("button", { name: "Todo", exact: true }).click();
    await expect(page.getByText("63 movimientos")).toBeVisible();
    await expect(transactionRow(page, "El primero")).toHaveCount(0);
    await page.getByRole("button", { name: "Cargar días anteriores" }).click();
    await expect(transactionRow(page, "El primero")).toBeVisible();

    // Sin acentos también encuentra, y los totales son los de la búsqueda
    await page.getByRole("textbox", { name: "Buscar por descripción" }).fill("cafe");
    await expect(page.getByText("2 movimientos")).toBeVisible();
    await expect(page).toHaveURL(/q=cafe/);
    await page.getByRole("button", { name: "Limpiar filtros" }).click();
    await expect(page.getByText("63 movimientos")).toBeVisible();
  });

  test("una compra a MSI cuenta una vez y se elimina completa", async ({ page, user }) => {
    await prisma.account.create({ data: { userId: user.id, name: "Visa", type: "CREDIT", balance: 0, creditLimit: 9000 } });
    const dialog = await openNewTransaction(page);
    await dialog.getByLabel("Monto", { exact: true }).fill("600");
    await dialog.getByLabel("Descripción", { exact: true }).fill("Audífonos");
    await dialog.getByRole("switch", { name: "Compra a meses sin intereses" }).click();
    await dialog.getByRole("button", { name: "6 meses" }).click();
    await expect(dialog.getByText("$100.00 al mes")).toBeVisible();
    await dialog.getByRole("button", { name: "Guardar gasto" }).click();
    await expect(dialog).toBeHidden();

    await expect(page.getByText("6 MSI · $100.00/mes")).toBeVisible();
    await expect(page.getByText("Gastos −$600.00")).toBeVisible();
    await page.getByRole("button", { name: "Eliminar Audífonos (MSI 6x)", exact: true }).click();
    await page.getByRole("button", { name: "Eliminar", exact: true }).last().click();
    await expect(page.getByText("No hay movimientos")).toBeVisible();
  });

  test("la fecha se escribe a mano: palabras, flechas y errores", async ({ page, user }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    const dialog = await openNewTransaction(page);
    await dialog.getByLabel("Monto", { exact: true }).fill("80");
    await dialog.getByLabel("Descripción", { exact: true }).fill("Café de ayer");

    // Días como dd/mm/aaaa en la zona horaria de las pruebas
    const ddmmyyyy = new Intl.DateTimeFormat("es-MX", {
      timeZone: "America/Mexico_City",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format;
    const yesterday = ddmmyyyy(new Date(Date.now() - 86_400_000));
    const twoDaysAgo = ddmmyyyy(new Date(Date.now() - 2 * 86_400_000));

    const date = dialog.getByLabel("Fecha y hora");
    await date.fill("ayer 9:15");
    await date.press("Tab");
    await expect(date).toHaveValue(`${yesterday} 09:15`);

    // Lo que no es fecha queda marcado; Escape lo deshace sin cerrar el formulario
    await date.fill("31/02 10:00");
    await date.press("Enter");
    await expect(date).toHaveAttribute("aria-invalid", "true");
    await date.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(date).toHaveValue(`${yesterday} 09:15`);

    await date.press("ArrowDown");
    await expect(date).toHaveValue(`${twoDaysAgo} 09:15`);

    await dialog.getByRole("button", { name: "Guardar gasto" }).click();
    await expect(dialog).toBeHidden();
    const saved = await prisma.transaction.findFirstOrThrow({ where: { userId: user.id, description: "Café de ayer" } });
    expect(ddmmyyyy(saved.date)).toBe(twoDaysAgo);
  });
});

test.describe("movimientos en el celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("el formulario es una hoja con el botón de guardar a la vista", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    const dialog = await openNewTransaction(page);
    await expect(dialog.getByLabel("Monto", { exact: true })).toBeFocused();
    await expect(dialog.getByRole("button", { name: "Guardar gasto" })).toBeInViewport({ ratio: 1 });
    // Nada sobresale: la hoja no se desplaza de lado
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    // Con el teclado abierto queda menos pantalla
    await page.setViewportSize({ width: 390, height: 480 });
    await expect(dialog.getByRole("button", { name: "Guardar gasto" })).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 390, height: 844 });
    await dialog.getByLabel("Monto", { exact: true }).fill("80");
    await dialog.getByLabel("Descripción", { exact: true }).fill("Tacos");
    await dialog.getByRole("button", { name: "Guardar gasto" }).click();
    await expect(dialog).toBeHidden();
    await expect(transactionRow(page, "Tacos")).toBeVisible();
  });

  test("el buscador queda listo para escribir al abrirlo", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await page.goto("/transactions/");
    await page.getByRole("button", { name: "Buscar", exact: true }).click();
    await page.keyboard.type("nada");
    await expect(page.getByRole("textbox", { name: "Buscar por descripción" })).toHaveValue("nada");
    await expect(page.getByText("Ningún movimiento coincide")).toBeVisible();
  });
});

test.describe("en una pantalla táctil", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("la fecha usa el selector del sistema", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    const dialog = await openNewTransaction(page);
    const date = dialog.getByLabel("Fecha y hora");
    await expect(date).toHaveAttribute("type", "datetime-local");
    await date.fill("2026-03-14T08:30");
    await expect(dialog.getByText("14 mar 2026, 08:30")).toBeVisible();
  });
});

