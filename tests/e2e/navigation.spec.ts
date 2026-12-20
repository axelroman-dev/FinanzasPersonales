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

test("el menú lateral se colapsa y lo recuerda", async ({ page }) => {
  const menu = page.getByRole("complementary");
  await menu.getByRole("button", { name: "Colapsar menú" }).click();
  await expect(menu.getByRole("button", { name: "Expandir menú" })).toBeVisible();
  await page.reload();
  await expect(menu.getByRole("button", { name: "Expandir menú" })).toBeVisible();
  // Sin texto visible, cada sección conserva su nombre
  await menu.getByRole("link", { name: "Cuentas", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cuentas" })).toBeVisible();
});

test("el tema elegido en Mi perfil se conserva al recargar", async ({ page }) => {
  const html = page.locator("html");
  await page.goto("/profile/");
  await expect(html).toHaveClass(/dark/);

  await page.getByText("Claro", { exact: true }).click();
  await expect(html).not.toHaveClass(/dark/);
  await page.reload();
  await expect(page.getByRole("radio", { name: "Claro" })).toBeChecked();
  await expect(html).not.toHaveClass(/dark/);

  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByText("Sistema", { exact: true }).click();
  await expect(html).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html).not.toHaveClass(/dark/);
});

test.describe("en celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("la barra inferior y «Más» llevan a todas las secciones", async ({ page }) => {
    const bar = page.getByRole("navigation", { name: "Principal" });
    await expect(page.getByRole("complementary")).toBeHidden();

    for (const section of ["Movimientos", "Cuentas", "Reportes"]) {
      await bar.getByRole("link", { name: section }).click();
      await expect(page.getByRole("heading", { level: 1, name: section })).toBeVisible();
      await expect(bar.getByRole("link", { name: section })).toHaveAttribute("aria-current", "page");
    }
    for (const section of ["Suscripciones", "Wishlist", "Categorías"]) {
      await bar.getByRole("link", { name: "Más" }).click();
      await page.getByRole("navigation", { name: "Más secciones" }).getByRole("link", { name: section }).click();
      await expect(page.getByRole("heading", { level: 1, name: section })).toBeVisible();
      await expect(bar.getByRole("link", { name: "Más" })).toHaveAttribute("aria-current", "page");
    }
  });

  test("se cierra la sesión desde Mi perfil, en «Más»", async ({ page }) => {
    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Más" }).click();
    await page.getByRole("link", { name: /Mi perfil/ }).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Sí, cerrar sesión" }).click();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });
});

test.describe("sin servidor", () => {
  test("dice que no hay conexión y reintenta", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /^Hola, / })).toBeVisible();
    await page.route("**/api/accounts**", (route) => route.abort());
    await page.goto("/accounts/");
    await expect(page.getByRole("alert")).toContainText("No pudimos conectar con tu servidor");
    await page.unroute("**/api/accounts**");
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Cuentas" })).toBeVisible();
  });
});
