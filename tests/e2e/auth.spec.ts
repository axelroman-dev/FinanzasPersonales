import { expect, login, test } from "./fixtures";

test.describe("sesión", () => {
  test("sin sesión, una página de la app lleva al login y vuelve después", async ({ page, user }) => {
    await page.goto("/accounts/");
    await expect(page).toHaveURL(/\/login\/?\?callbackUrl=%2Faccounts/);

    await page.getByLabel("Correo", { exact: true }).fill(user.email);
    await page.getByLabel("Contraseña", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Cuentas" })).toBeVisible();
  });

  test("con la contraseña equivocada muestra el error y no entra", async ({ page, user }) => {
    await page.goto("/login");
    await page.getByLabel("Correo", { exact: true }).fill(user.email);
    await page.getByLabel("Contraseña", { exact: true }).fill("no-es-la-contraseña");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText("Credenciales inválidas")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("la sesión sigue al recargar la página", async ({ page, user }) => {
    await login(page, user);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: /^Hola, / })).toBeVisible();
  });

  test("cerrar sesión pide confirmación y lleva al login", async ({ page, user }) => {
    await login(page, user);
    await page.goto("/profile/");
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.getByRole("button", { name: "Sí, cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login/);

    // Ya no hay sesión: la app vuelve a pedirla
    await page.goto("/transactions/");
    await expect(page).toHaveURL(/\/login/);
  });

  test("recordar el correo lo deja puesto la próxima vez", async ({ page, user }) => {
    await page.goto("/login");
    await page.getByLabel("Correo", { exact: true }).fill(user.email);
    await page.getByLabel("Contraseña", { exact: true }).fill(user.password);
    await page.getByLabel("Recordar mi correo", { exact: true }).check();
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Hola, / })).toBeVisible();

    await page.goto("/profile/");
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.getByRole("button", { name: "Sí, cerrar sesión" }).click();
    await expect(page.getByLabel("Correo", { exact: true })).toHaveValue(user.email);
  });

  test("la contraseña se puede ver al escribirla", async ({ page }) => {
    await page.goto("/login");
    const password = page.getByLabel("Contraseña", { exact: true });
    await password.fill("secreta-123");
    await expect(password).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Mostrar contraseña" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Ocultar contraseña" }).click();
    await expect(password).toHaveAttribute("type", "password");
  });
});
