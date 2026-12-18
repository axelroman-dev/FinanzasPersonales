import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ signedIn: true });

async function addProduct(page: Page, { name, price, url }: { name: string; price: number; url?: string }) {
  await page.goto("/wishlist/");
  await page.getByRole("button", { name: "Agregar producto" }).click();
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

test.describe("wishlist", () => {
  test("vacía muestra cómo empezar", async ({ page }) => {
    await page.goto("/wishlist/");
    await expect(page.getByText("Tu wishlist está vacía")).toBeVisible();
    await expect(page.getByRole("button", { name: "Agregar el primero" })).toBeVisible();
  });

  test("un producto con link suma al total y se puede abrir", async ({ page }) => {
    await addProduct(page, { name: "Audífonos", price: 4999, url: "https://www.amazon.com.mx/dp/B09XS7JWHH" });
    await expect(page.getByText("Audífonos", { exact: true })).toBeVisible();
    await expect(page.getByText("Total de la wishlist").locator("..")).toContainText("$4,999.00");
    await expect(page.getByRole("link", { name: /^Abrir Audífonos en / })).toHaveAttribute(
      "href",
      "https://www.amazon.com.mx/dp/B09XS7JWHH"
    );
  });

  test("bajar el precio lo marca y comprarlo lo saca del total", async ({ page }) => {
    await addProduct(page, { name: "Monitor", price: 5000 });

    let dialog = await editProduct(page, "Monitor");
    await dialog.getByLabel("Precio actual", { exact: true }).fill("4000");
    await expect(dialog.getByText(/Se guardará \$5,000\.00 como precio anterior/)).toBeVisible();
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Bajó 20%")).toBeVisible();
    await expect(page.getByText(/Antes \$5,000\.00/)).toBeVisible();

    dialog = await editProduct(page, "Monitor");
    await dialog.getByLabel("Ya lo compré (deja de sumar al total)").check();
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { name: "Comprados" })).toBeVisible();
    await expect(page.getByText("Total de la wishlist").locator("..")).toContainText("$0.00");
  });

  test("eliminar un producto", async ({ page }) => {
    await addProduct(page, { name: "Silla", price: 3000 });
    const dialog = await editProduct(page, "Silla");
    await dialog.getByRole("button", { name: "Eliminar" }).click();
    await page.getByRole("dialog", { name: "¿Eliminar de la wishlist?" }).getByRole("button", { name: "Eliminar" }).click();
    await expect(page.getByText("Tu wishlist está vacía")).toBeVisible();
  });
});
