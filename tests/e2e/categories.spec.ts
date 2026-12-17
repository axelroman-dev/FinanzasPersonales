import { expect, test } from "./fixtures";

test.use({ signedIn: true });

test.describe("categorías", () => {
  test("muestra las predeterminadas y sus subcategorías", async ({ page }) => {
    await page.goto("/categories/");
    await page.getByRole("link", { name: /^Alimentación/ }).click();
    await expect(page.getByText("Restaurantes").filter({ visible: true }).first()).toBeVisible();
  });

  test("crear una categoría la agrega a la lista", async ({ page }) => {
    await page.goto("/categories/");
    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const dialog = page.getByRole("dialog", { name: "Nueva categoría" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Mascotas");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Mascotas").filter({ visible: true }).first()).toBeVisible();
  });

  test("no deja repetir el nombre de una categoría principal", async ({ page }) => {
    await page.goto("/categories/");
    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const dialog = page.getByRole("dialog", { name: "Nueva categoría" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Alimentación");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog.getByText(/ya existe/i)).toBeVisible();
  });
});
