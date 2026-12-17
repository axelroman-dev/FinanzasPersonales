import { expect, navigate, test } from "./fixtures";

test.use({ signedIn: true });

// Cada sección de la barra lateral carga sin errores
const SECTIONS = ["Movimientos", "Cuentas", "Suscripciones", "Wishlist", "Categorías", "Reportes"];

test("todas las secciones cargan sin errores", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  for (const section of SECTIONS) await navigate(page, section);
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Hola, / })).toBeVisible();

  await page.getByRole("complementary").getByRole("link", { name: /Ana/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mi perfil" })).toBeVisible();

  expect(errors).toEqual([]);
});

test("una dirección directa abre esa sección", async ({ page }) => {
  await page.goto("/reports/");
  await expect(page.getByRole("heading", { level: 1, name: "Reportes" })).toBeVisible();
});
