import { randomBytes, randomUUID } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import { prisma } from "@finanzas/api/lib/db";
import { seedDefaultCategories } from "@finanzas/api/lib/categories";

/**
 * Datos de prueba: cada test crea su propio usuario en la base de datos (con
 * correo @e2e.test, que global-setup borra al empezar), así no dependen del
 * orden ni de lo que dejó otro test.
 */

export const E2E_DOMAIN = "e2e.test";

export type TestUser = { id: string; email: string; password: string; name: string };

export async function createUser(): Promise<TestUser> {
  const password = `pw-${randomBytes(6).toString("hex")}`;
  const name = `Ana ${randomUUID().slice(0, 4)}`;
  const user = await prisma.user.create({
    data: {
      email: `user-${randomUUID().slice(0, 8)}@${E2E_DOMAIN}`,
      name,
      // Costo bajo: solo para que los tests vayan rápido
      passwordHash: await bcrypt.hash(password, 4),
      onboardedAt: new Date(),
      primaryCurrency: "MXN",
    },
  });
  await seedDefaultCategories(user.id);
  return { id: user.id, email: user.email, password, name };
}

/** Entra con el formulario de login y espera el dashboard */
export async function login(page: Page, user: TestUser) {
  await page.goto("/login");
  await page.getByLabel("Correo", { exact: true }).fill(user.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Hola, ${user.name.split(" ")[0]}`, exact: true })).toBeVisible();
}

/** Navega con la barra lateral, como el usuario */
export async function navigate(page: Page, section: string) {
  await page.getByRole("complementary").getByRole("link", { name: section, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: section })).toBeVisible();
}

/**
 * `user`: un usuario nuevo para cada test. Con `test.use({ signedIn: true })`
 * el test empieza ya dentro de la app, en el dashboard.
 */
export const test = base.extend<{ user: TestUser; signedIn: boolean }>({
  signedIn: [false, { option: true }],
  // eslint-disable-next-line no-empty-pattern -- Playwright exige desestructurar
  user: async ({}, provide) => {
    await provide(await createUser());
  },
  page: async ({ page, signedIn, user }, provide) => {
    if (signedIn) await login(page, user);
    await provide(page);
  },
});

export { expect };

/** Crea una cuenta desde Cuentas (con su «Balance inicial») */
export async function createAccount(
  page: Page,
  { name, balance, type }: { name: string; balance: number; type?: string }
) {
  await page.goto("/accounts/");
  // Sin cuentas el botón es «Crear primera cuenta»
  await page.getByRole("button", { name: /^(Nueva cuenta|Crear primera cuenta)$/ }).click();
  const dialog = page.getByRole("dialog", { name: "Nueva cuenta" });
  await dialog.getByLabel("Nombre", { exact: true }).fill(name);
  if (type) {
    await dialog.getByRole("combobox").first().click();
    await page.getByRole("option", { name: type, exact: true }).click();
  }
  await dialog.getByLabel(type === "Crédito" ? "Deuda actual" : "Balance", { exact: true }).fill(String(balance));
  await dialog.getByRole("button", { name: "Crear" }).click();
  await expect(dialog).toBeHidden();
  await expect(accountCard(page, name)).toBeVisible();
}

/** La tarjeta de una cuenta en Cuentas (un grupo con su nombre) */
export function accountCard(page: Page, name: string) {
  return page.getByRole("group", { name, exact: true });
}
