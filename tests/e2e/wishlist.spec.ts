import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ signedIn: true });

async function addProduct(page: Page, { name, price, url }: { name: string; price: number; url?: string }) {
  await page.goto("/wishlist/");
  await page.getByRole("button", { name: /^(Agregar producto|Agregar el primero)$/ }).filter({ visible: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Agregar a la wishlist" });
  if (url) await dialog.getByLabel("Link (opcional)", { exact: true }).fill(url);
  await dialog.getByLabel("Producto", { exact: true }).fill(name);
  await dialog.getByLabel("Precio actual", { exact: true }).fill(String(price));
  await dialog.getByRole("button", { name: "Agregar" }).click();
  await expect(dialog).toBeHidden();
}

async function editProduct(page: Page, name: string) {
  await page.getByRole("button", { name: `Editar ${name}` }).click();
  return page.getByRole("dialog", { name: "Editar producto" });
}

const total = (page: Page) => page.locator("dl > div").filter({ hasText: "Total" }).locator("dd");

test.describe("wishlist", () => {
  test("vacía muestra cómo empezar", async ({ page }) => {
    await page.goto("/wishlist/");
    await expect(page.getByText("Tu wishlist está vacía")).toBeVisible();
    await expect(page.getByRole("button", { name: "Agregar el primero" })).toBeVisible();
  });

  test("un producto con link suma al total y se puede abrir", async ({ page }) => {
    await addProduct(page, { name: "Audífonos", price: 4999, url: "https://www.amazon.com.mx/dp/B09XS7JWHH" });
    const row = page.getByRole("group", { name: "Audífonos" });
    await expect(row).toContainText("$4,999.00");
    await expect(total(page)).toHaveText("$4,999.00");
    const popup = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Opciones de Audífonos" }).click();
    await page.getByRole("menuitem", { name: /^Abrir en / }).click();
    expect((await popup).url()).toContain("amazon.com.mx/dp/B09XS7JWHH");
  });

  test("pegar un link arriba abre el formulario con él", async ({ page }) => {
    await addProduct(page, { name: "Libro", price: 300 });
    await page.getByLabel("Link del producto").fill("liverpool.com.mx/tenis");
    await page.getByRole("button", { name: "Agregar producto" }).filter({ visible: true }).click();
    const dialog = page.getByRole("dialog", { name: "Agregar a la wishlist" });
    await expect(dialog.getByLabel("Link (opcional)", { exact: true })).toHaveValue("liverpool.com.mx/tenis");
    await expect(dialog.getByLabel("Producto", { exact: true })).toBeFocused();
  });

  test("bajar al precio objetivo lo marca, y comprarlo lo saca del total", async ({ page }) => {
    await addProduct(page, { name: "Monitor", price: 5000 });

    let dialog = await editProduct(page, "Monitor");
    await dialog.getByLabel("Precio actual", { exact: true }).fill("4000");
    await dialog.getByLabel("Precio objetivo (opcional)", { exact: true }).fill("4200");
    await expect(dialog.getByText(/Se guardará \$5,000\.00 como precio anterior/)).toBeVisible();
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    const row = page.getByRole("group", { name: "Monitor" });
    await expect(row).toContainText("↓ $1,000.00");
    await expect(row).toContainText("En objetivo");

    await row.getByRole("button", { name: "Marcar comprado" }).click();
    await expect(page.getByRole("heading", { name: "Comprados · 1" })).toBeVisible();
    await expect(total(page)).toHaveText("$0.00");

    // Se devuelve a la lista desde su formulario
    dialog = await editProduct(page, "Monitor");
    await dialog.getByRole("switch", { name: /^Ya lo compré/ }).click();
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(total(page)).toHaveText("$4,000.00");
  });

  test("eliminar un producto", async ({ page }) => {
    await addProduct(page, { name: "Silla", price: 3000 });
    const dialog = await editProduct(page, "Silla");
    await dialog.getByRole("button", { name: "Eliminar" }).click();
    await page.getByRole("dialog", { name: "¿Eliminar de la wishlist?" }).getByRole("button", { name: "Eliminar" }).click();
    await expect(page.getByText("Tu wishlist está vacía")).toBeVisible();
  });
});
