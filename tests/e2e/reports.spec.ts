import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test, type TestUser } from "./fixtures";

test.use({ signedIn: true });

/** Una cuenta con un ingreso y un gasto este mes, y un gasto de hace dos meses */
async function seed(request: APIRequestContext, user: TestUser) {
  const token = (await (await request.post("/api/token", { data: { email: user.email, password: user.password } })).json())
    .accessToken;
  const headers = { Authorization: `Bearer ${token}` };
  const account = await (
    await request.post("/api/accounts", { headers, data: { name: "Nómina", type: "DEBIT", balance: 0 } })
  ).json();
  const tree: { name: string; children: { id: string; name: string }[] }[] = await (
    await request.get("/api/categories", { headers })
  ).json();
  const sub = (parent: string, child?: string) => {
    const children = tree.find((c) => c.name === parent)!.children;
    return (child ? children.find((c) => c.name === child)! : children[0]).id;
  };
  const now = new Date();
  // A mediodía del día 1: sin problemas de zona horaria en los extremos del mes
  const twoMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 2, 1, 12);
  const txs = [
    { type: "INCOME", amount: 20000, date: now, description: "Quincena", categoryId: sub("Salario") },
    { type: "EXPENSE", amount: 350, date: now, description: "Cena", categoryId: sub("Alimentación", "Restaurantes") },
    { type: "EXPENSE", amount: 1200, date: twoMonthsAgo, description: "Súper", categoryId: sub("Alimentación", "Supermercado") },
  ];
  for (const tx of txs) {
    const res = await request.post("/api/transactions", {
      headers,
      data: { ...tx, date: tx.date.toISOString(), accountId: account.id },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }
}

/** El valor de un indicador */
function kpi(page: Page, label: string) {
  return page.locator("dl > div").filter({ has: page.locator("dt").getByText(new RegExp(`^${label}`)) }).locator("dd");
}

test.describe("reportes", () => {
  test("sin movimientos muestra los totales en cero", async ({ page }) => {
    await page.goto("/reports/");
    await expect(kpi(page, "Gastos")).toHaveText("$0.00");
    await expect(kpi(page, "Tasa de ahorro")).toHaveText("—");
    await expect(page.getByText("No hay gastos en este periodo")).toBeVisible();
    await expect(page.getByText("No hay ingresos en este periodo")).toBeVisible();
  });

  test("el mes actual y los últimos 3 meses", async ({ page, user, request }) => {
    await seed(request, user);
    await page.goto("/reports/");
    const thisMonth = page.getByRole("button", { name: "Este mes" });
    await expect(thisMonth).toHaveAttribute("aria-pressed", "true");
    await expect(kpi(page, "Ingresos")).toHaveText("+$20,000.00");
    await expect(kpi(page, "Gastos")).toHaveText("−$350.00");
    await expect(kpi(page, "Ahorro")).toHaveText("$19,650.00");
    await expect(kpi(page, "Tasa de ahorro")).toHaveText("98.3%");

    await page.getByRole("button", { name: "3 meses" }).click();
    await expect(page).toHaveURL(/[?&]from=/);
    await expect(thisMonth).toHaveAttribute("aria-pressed", "false");
    await expect(kpi(page, "Gastos")).toHaveText("−$1,550.00");

    await thisMonth.click();
    await expect(page).not.toHaveURL(/from=/);
    await expect(kpi(page, "Gastos")).toHaveText("−$350.00");
  });

  test("una categoría se despliega y lleva a sus movimientos", async ({ page, user, request }) => {
    await seed(request, user);
    await page.goto("/reports/");
    await page.getByRole("button", { name: "3 meses" }).click();
    const expenses = page.getByRole("region", { name: "Gastos por categoría" });
    await expect(expenses.getByText("Supermercado", { exact: true })).toBeHidden();
    await expenses.locator("summary").filter({ hasText: "Alimentación" }).click();
    await expect(expenses.getByRole("listitem").filter({ hasText: "Supermercado" })).toContainText("$1,200.00");
    await expenses.getByRole("link", { name: "Ver 2 movimientos de Alimentación" }).click();
    await expect(page.getByText("2 movimientos", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Editar Súper" })).toBeVisible();
  });

  test("la dona muestra la categoría señalada", async ({ page, user, request }) => {
    await seed(request, user);
    await page.goto("/reports/");
    const incomes = page.getByRole("region", { name: "Ingresos por categoría" });
    await expect(incomes.getByText("en 1 categoría")).toBeVisible();
    // Arriba del anillo: el centro de la figura es el hueco de la dona
    const ring = incomes.getByRole("img", { name: /Salario 100\.0%/ });
    const box = (await ring.boundingBox())!;
    await ring.hover({ position: { x: box.width / 2, y: 10 } });
    await expect(incomes.getByText("en 1 categoría")).toBeHidden();
  });
});
