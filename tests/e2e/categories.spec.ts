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

  test("crear, renombrar y eliminar una subcategoría", async ({ page }) => {
    await page.goto("/categories/");
    await page.getByRole("link", { name: /^Alimentación/ }).click();
    await page.getByRole("button", { name: "Nueva subcategoría" }).click();
    let dialog = page.getByRole("dialog", { name: "Nueva subcategoría" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Antojos de oficina");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("row", { name: /Antojos de oficina/ })).toBeVisible();

    await page.getByRole("button", { name: "Opciones de Antojos de oficina" }).click();
    await page.getByRole("menuitem", { name: "Editar" }).click();
    dialog = page.getByRole("dialog", { name: "Editar subcategoría" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Antojos");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    // En Next el menú sigue abierto tras editar: se cierra para seguir
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Opciones de Antojos", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Opciones de Antojos", exact: true }).click();
    await page.getByRole("menuitem", { name: "Eliminar" }).click();
    await page
      .getByRole("dialog", { name: '¿Eliminar la subcategoría "Antojos"?' })
      .getByRole("button", { name: "Eliminar" })
      .click();
    await expect(page.getByRole("button", { name: "Opciones de Antojos", exact: true })).toBeHidden();
  });

  test("editar y eliminar una categoría principal desde su menú", async ({ page }) => {
    await page.goto("/categories/");
    await page.getByRole("button", { name: "Nueva categoría" }).click();
    let dialog = page.getByRole("dialog", { name: "Nueva categoría" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Mascotas");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole("link", { name: /^Mascotas/ }).click();
    await expect(page.getByText("Mascotas aún no tiene subcategorías")).toBeVisible();

    await page.getByRole("button", { name: "Opciones de categoría" }).click();
    await page.getByRole("menuitem", { name: "Editar categoría" }).click();
    dialog = page.getByRole("dialog", { name: "Editar categoría" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Mascota");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    // En Next el menú sigue abierto tras editar: se cierra para seguir
    await page.keyboard.press("Escape");
    await expect(page.getByText("Mascota aún no tiene subcategorías")).toBeVisible();

    await page.getByRole("button", { name: "Opciones de categoría" }).click();
    await page.getByRole("menuitem", { name: "Eliminar categoría" }).click();
    await page
      .getByRole("dialog", { name: '¿Eliminar la categoría "Mascota"?' })
      .getByRole("button", { name: "Eliminar categoría" })
      .click();
    await expect(page.getByRole("link", { name: /^Mascota/ })).toBeHidden();
  });

  test("un gasto del mes suma a su subcategoría y protege la categoría", async ({ page, user, request }) => {
    const headers = {
      Authorization: `Bearer ${(await (await request.post("/api/token", { data: { email: user.email, password: user.password } })).json()).accessToken}`,
    };
    const account = await (
      await request.post("/api/accounts", { headers, data: { name: "Nómina", type: "DEBIT", balance: 5000 } })
    ).json();
    const tree: { name: string; children: { id: string; name: string }[] }[] = await (
      await request.get("/api/categories", { headers })
    ).json();
    const restaurantes = tree.find((c) => c.name === "Alimentación")!.children.find((c) => c.name === "Restaurantes")!;
    const res = await request.post("/api/transactions", {
      headers,
      data: {
        type: "EXPENSE",
        amount: 350,
        date: new Date().toISOString(),
        description: "Cena",
        categoryId: restaurantes.id,
        accountId: account.id,
      },
    });
    expect(res.ok(), await res.text()).toBeTruthy();

    await page.goto("/categories/");
    await page.getByRole("link", { name: /^Alimentación/ }).click();
    await expect(page.getByRole("link", { name: /^Alimentación/ })).toContainText("$350.00");
    await expect(page.getByRole("row", { name: /Total del mes/ })).toContainText("$350.00");
    await page.getByRole("button", { name: "Opciones de categoría" }).click();
    await expect(page.getByRole("menuitem", { name: "En uso (1)" })).toBeDisabled();
  });
});
