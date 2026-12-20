import type { APIRequestContext } from "@playwright/test";
import { prisma } from "@finanzas/api/lib/db";
import { issueAuthToken } from "@finanzas/api/lib/auth-tokens";
import { createUser, E2E_DOMAIN, expect, login, test } from "./fixtures";

/**
 * El registro es un ajuste de todo el sistema (cerrado por defecto). Se cambia
 * por la API, como un admin: el servidor lo guarda en memoria y solo así lo
 * invalida.
 */
async function setRegistration(request: APIRequestContext, allow: boolean) {
  const admin = await createUser();
  await prisma.user.update({ where: { id: admin.id }, data: { role: "ADMIN" } });
  const { accessToken } = await (
    await request.post("/api/token", { data: { email: admin.email, password: admin.password } })
  ).json();
  const res = await request.post("/api/admin/settings/registration", {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: { allow },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
}

// Todo lo que cambia el registro va en serie para no pisarse
test.describe("registro", () => {
  test.describe.configure({ mode: "serial" });

  test("cerrado, explica que no se puede", async ({ page, request }) => {
    await setRegistration(request, false);
    await page.goto("/register/");
    await expect(page.getByRole("heading", { name: "Registro deshabilitado" })).toBeVisible();
  });

  test("un admin lo abre desde los ajustes", async ({ page, user, request }) => {
    await setRegistration(request, false);
    await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    await login(page, user);
    await page.goto("/admin/");
    await expect(page.getByText("Está cerrado: solo entran", { exact: false })).toBeVisible();
    await page.getByRole("switch").click();
    await expect(page.getByText("Cualquier visitante puede crear una cuenta")).toBeVisible();
    await expect(page.getByText(/Cambiado el .* por /)).toBeVisible();
  });

  test("abierto: crear una cuenta, la bienvenida y entrar", async ({ page, request }) => {
    await setRegistration(request, true);
    const email = `registro-${Date.now()}@${E2E_DOMAIN}`;
    await page.goto("/register/");
    await page.getByLabel("Nombre", { exact: true }).fill("Carla Nueva");
    await page.getByLabel("Correo", { exact: true }).fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill("clave-segura-1");
    await page.getByLabel("Confirmar contraseña").fill("clave-segura-2");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Las contraseñas no coinciden")).toBeVisible();

    await page.getByLabel("Confirmar contraseña").fill("clave-segura-1");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    // Sin correo configurado la cuenta se crea directo y pasa por la bienvenida
    await expect(page.getByRole("heading", { level: 1, name: "Hola, Carla. Elige tus monedas" })).toBeVisible();
    await expect(page).toHaveURL(/\/welcome\/?$/);
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Hola, Carla", exact: true })).toBeVisible();
    // Se deja cerrado, como viene
    await setRegistration(request, false);
  });
});

test.describe("contraseñas", () => {
  test("sin correo, recuperar la contraseña no está disponible", async ({ page }) => {
    // Sin correo el login ni siquiera muestra el enlace
    await page.goto("/login/");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
    await expect(page.getByRole("link", { name: "¿Olvidaste tu contraseña?" })).toBeHidden();
    await page.goto("/forgot-password/");
    await expect(page.getByText("La recuperación por correo no está disponible.")).toBeVisible();
  });

  test("un enlace para restablecer vencido o inválido", async ({ page }) => {
    await page.goto("/reset-password/?token=no-sirve");
    await expect(page.getByText("Este enlace no es válido o ya venció.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Pedir un enlace nuevo" })).toBeVisible();
  });

  test("restablecer con un enlace válido y entrar con la nueva", async ({ page, user }) => {
    const token = await issueAuthToken(user.id, "PASSWORD_RESET");
    await page.goto(`/reset-password/?token=${token}`);
    await expect(page.getByText(`Cuenta: ${user.email}`)).toBeVisible();
    await page.getByLabel("Contraseña nueva").fill("nueva-clave-1");
    await page.getByLabel("Confirmar contraseña").fill("nueva-clave-1");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.getByText("Tu contraseña se actualizó.")).toBeVisible();
    await login(page, { ...user, password: "nueva-clave-1" });
  });

  test("con contraseña temporal hay que cambiarla antes de entrar", async ({ page, user }) => {
    await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: true } });
    await page.goto("/login/");
    await page.getByLabel("Correo", { exact: true }).fill(user.email);
    await page.getByLabel("Contraseña", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("heading", { name: "Crea tu contraseña" })).toBeVisible();
    await expect(page).toHaveURL(/\/change-password\/?$/);

    await page.getByLabel("Contraseña actual").fill(user.password);
    await page.getByLabel("Nueva contraseña", { exact: true }).fill("definitiva-123");
    await page.getByLabel("Confirmar nueva contraseña").fill("definitiva-123");
    await page.getByRole("button", { name: "Guardar y continuar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Hola, / })).toBeVisible();
  });
});

test.describe("invitación", () => {
  test("aceptarla: crear la contraseña y entrar", async ({ page }) => {
    const invited = await createUser();
    await prisma.user.update({ where: { id: invited.id }, data: { passwordHash: null } });
    const token = await issueAuthToken(invited.id, "INVITE");
    await page.goto(`/invite/?token=${token}`);
    await expect(page.getByText(`Hola, ${invited.name.split(" ")[0]}. Crea tu contraseña`)).toBeVisible();
    await page.getByLabel("Contraseña", { exact: true }).fill("mi-clave-123");
    await page.getByLabel("Confirmar contraseña").fill("mi-clave-123");
    await page.getByRole("button", { name: "Crear contraseña y entrar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Hola, / })).toBeVisible();
  });

  test("una invitación inválida lo explica", async ({ page }) => {
    await page.goto("/invite/?token=no-sirve");
    await expect(page.getByText("Esta invitación no es válida o ya venció")).toBeVisible();
  });
});
