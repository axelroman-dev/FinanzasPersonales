import type { Page } from "@playwright/test";
import { createAccount, expect, test } from "./fixtures";

test.use({ signedIn: true });

async function createSubscription(page: Page, { name, amount, day }: { name: string; amount: number; day: number }) {
  await page.goto("/subscriptions/");
  await page.getByRole("button", { name: "Nueva suscripción" }).click();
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

    await expect(page.getByText("Streaming", { exact: true })).toBeVisible();
    await expect(page.getByText(/Nómina • Mensual, día 28/)).toBeVisible();
    await expect(page.getByText("$199.00/mes")).toBeVisible();
    await expect(page.getByText("Total mensual activo").locator("..")).toContainText("$199.00");
  });

  test("desactivar y eliminar una suscripción", async ({ page }) => {
    await createAccount(page, { name: "Nómina", balance: 1000 });
    await createSubscription(page, { name: "Gimnasio", amount: 500, day: 27 });

    await page.getByRole("button", { name: "Editar Gimnasio" }).click();
    let dialog = page.getByRole("dialog", { name: "Editar suscripción" });
    await dialog.getByLabel("Suscripción activa").uncheck();
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Inactiva", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Editar Gimnasio" }).click();
    dialog = page.getByRole("dialog", { name: "Editar suscripción" });
    await dialog.getByRole("button", { name: "Eliminar" }).click();
    await page.getByRole("dialog", { name: "¿Eliminar esta suscripción?" }).getByRole("button", { name: "Eliminar" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("No tienes suscripciones")).toBeVisible();
  });
});
