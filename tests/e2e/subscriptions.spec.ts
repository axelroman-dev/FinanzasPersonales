import type { Page } from "@playwright/test";
import { createAccount, expect, test } from "./fixtures";

test.use({ signedIn: true });

async function createSubscription(page: Page, { name, amount, day }: { name: string; amount: number; day: number }) {
  await page.goto("/subscriptions/");
  await page.getByRole("button", { name: /^(Nueva suscripción|Agregar primera)$/ }).click();
  const dialog = page.getByRole("dialog", { name: "Nueva suscripción" });
  await dialog.getByLabel("Nombre", { exact: true }).fill(name);
  await dialog.getByLabel("Monto mensual", { exact: true }).fill(String(amount));
  await dialog.getByLabel("Día de cobro", { exact: true }).fill(String(day));
  await dialog.getByRole("button", { name: "Crear" }).click();
  await expect(dialog).toBeHidden();
}

test.describe("suscripciones", () => {
  test("sin suscripciones muestra cómo empezar", async ({ page }) => {
    await page.goto("/subscriptions/");
    await expect(page.getByText("No tienes suscripciones")).toBeVisible();
    await expect(page.getByRole("button", { name: "Agregar primera" })).toBeVisible();
  });

  test("una suscripción mensual aparece con su fecha y suma al total", async ({ page }) => {
    // Con una sola cuenta ya viene elegida
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await createSubscription(page, { name: "Streaming", amount: 199, day: 28 });

    const row = page.getByRole("group", { name: "Streaming" });
    await expect(row).toContainText("$199.00");
    await expect(row.getByText("Nómina", { exact: true })).toBeVisible();
    await expect(page.locator("dl > div").filter({ hasText: "Total activo" })).toContainText("$199.00");
  });

  test("pausar y reactivar desde el menú", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await createSubscription(page, { name: "Música", amount: 115, day: 27 });
    const total = page.locator("dl > div").filter({ hasText: "Total activo" });
    const options = page.getByRole("button", { name: "Opciones de Música" });

    await options.click();
    await page.getByRole("menuitem", { name: "Pausar" }).click();
    await expect(page.getByText("Pausada", { exact: true })).toBeVisible();
    await expect(total).toContainText("$0.00");

    await options.click();
    await page.getByRole("menuitem", { name: "Reactivar" }).click();
    await expect(total).toContainText("$115.00");
  });

  test("pausar y eliminar desde el formulario", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await createSubscription(page, { name: "Gimnasio", amount: 500, day: 27 });

    await page.getByRole("button", { name: "Editar Gimnasio" }).click();
    const dialog = page.getByRole("dialog", { name: "Editar suscripción" });
    await dialog.getByRole("switch", { name: "Suscripción activa" }).click();
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Pausada", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Editar Gimnasio" }).click();
    await dialog.getByRole("button", { name: "Eliminar" }).click();
    await page.getByRole("dialog", { name: "¿Eliminar esta suscripción?" }).getByRole("button", { name: "Eliminar" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("No tienes suscripciones")).toBeVisible();
  });

  test("registrar el pago de este mes si la fecha ya pasó", async ({ page }) => {
    test.skip(new Date().getDate() === 1, "el día 1 no hay fechas pasadas en el mes");
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await page.goto("/subscriptions/");
    await page.getByRole("button", { name: "Agregar primera" }).click();
    const dialog = page.getByRole("dialog", { name: "Nueva suscripción" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Nube");
    await dialog.getByLabel("Monto mensual", { exact: true }).fill("49");
    await dialog.getByLabel("Día de cobro", { exact: true }).fill("1");
    await dialog.getByRole("switch", { name: /^Ya la pagué el 1/ }).click();
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/^Pagada 1/).filter({ visible: true })).toBeVisible();

    // Sin marcarlo queda pendiente, y se puede registrar después desde el menú
    await createSubscription(page, { name: "Correo", amount: 30, day: 1 });
    await page.getByRole("button", { name: "Opciones de Correo" }).click();
    await page.getByRole("menuitem", { name: /^Ya la pagué el 1/ }).click();
    await expect(page.getByText(/^Pagada 1/).filter({ visible: true })).toHaveCount(2);
  });
});
