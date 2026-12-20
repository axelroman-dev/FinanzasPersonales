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
    await page.getByRole("button", { name: "Agregar subcategoría" }).click();
    let dialog = page.getByRole("dialog", { name: "Nueva subcategoría" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Antojos de oficina");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Opciones de Antojos de oficina" }).click();
    await page.getByRole("menuitem", { name: "Editar" }).click();
    dialog = page.getByRole("dialog", { name: "Editar subcategoría" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Antojos");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();

    const options = page.getByRole("button", { name: "Opciones de Antojos", exact: true });
    await options.click();
    await page.getByRole("menuitem", { name: "Eliminar" }).click();
    await page
      .getByRole("dialog", { name: '¿Eliminar la subcategoría "Antojos"?' })
      .getByRole("button", { name: "Eliminar" })
      .click();
    await expect(options).toBeHidden();
  });

  test("editar y eliminar una categoría principal", async ({ page }) => {
    await page.goto("/categories/");
    await page.getByRole("button", { name: "Nueva categoría" }).click();
    let dialog = page.getByRole("dialog", { name: "Nueva categoría" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Mascotas");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole("link", { name: /^Mascotas/ }).click();
    await expect(page.getByText("Mascotas aún no tiene subcategorías")).toBeVisible();

    await page.getByRole("button", { name: "Editar categoría" }).click();
    dialog = page.getByRole("dialog", { name: "Editar categoría" });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Mascota");
    await dialog.getByRole("button", { name: "Turquesa" }).click();
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Mascota aún no tiene subcategorías")).toBeVisible();

    await page.getByRole("button", { name: "Eliminar categoría" }).click();
    await page
      .getByRole("dialog", { name: '¿Eliminar la categoría "Mascota"?' })
      .getByRole("button", { name: "Eliminar" })
      .click();
    await expect(page.getByRole("link", { name: /^Mascota/ })).toBeHidden();
  });

  test("con movimientos no se elimina: se oculta, y deja de salir al registrar", async ({ page, user, request }) => {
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
    const link = page.getByRole("link", { name: /^Alimentación/ });
    await expect(link).toContainText("$350.00");
    await link.click();
    await expect(page.getByRole("listitem").filter({ hasText: "Restaurantes" })).toContainText("$350.00");
    await page.getByRole("button", { name: "Eliminar categoría" }).click();
    await page
      .getByRole("dialog", { name: '"Alimentación" tiene 1 movimiento' })
      .getByRole("button", { name: "Ocultar" })
      .click();
    await expect(link).toBeHidden();
    await expect(page.getByText("Oculta: no sale al registrar movimientos")).toBeVisible();

    const pick = async () => {
      await page.goto("/transactions/");
      await page.getByRole("button", { name: "Nuevo movimiento" }).filter({ visible: true }).first().click();
      const dialog = page.getByRole("dialog", { name: "Nuevo movimiento" });
      await dialog.getByRole("combobox").filter({ hasText: "Sin categoría" }).click();
      await page.getByPlaceholder("Buscar categoría…").fill("Café");
    };
    await pick();
    await expect(page.getByText("Ninguna categoría coincide")).toBeVisible();

    await page.goto("/categories/");
    // Sigue contando en el gasto del mes
    await expect(page.getByText(/Gasto de/)).toContainText("$350.00");
    await page.getByRole("button", { name: /^1 oculta/ }).click();
    await link.click();
    await page.getByRole("button", { name: "Mostrar categoría" }).click();
    await expect(page.getByRole("button", { name: "Ocultar categoría" })).toBeVisible();
    await pick();
    await expect(page.getByRole("option", { name: "Café" })).toBeVisible();
  });
});

test.describe("categorías en el celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("la lista lleva al detalle, y de vuelta", async ({ page }) => {
    await page.goto("/categories/");
    await expect(page.getByRole("button", { name: "Editar categoría" })).toBeHidden();
    await page.getByRole("link", { name: /^Transporte/ }).click();
    await expect(page.getByRole("heading", { name: "Transporte" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Salud/ })).toBeHidden();
    await page.getByRole("link", { name: "Volver a Categorías" }).click();
    await expect(page.getByRole("link", { name: /^Salud/ })).toBeVisible();
  });
});
