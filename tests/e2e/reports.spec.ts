import type { APIRequestContext } from "@playwright/test";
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

function kpi(page: import("@playwright/test").Page, label: string) {
  return page.getByText(label, { exact: true }).locator("xpath=../..");
}

test.describe("reportes", () => {
  test("sin movimientos muestra los totales en cero", async ({ page }) => {
    await page.goto("/reports/");
    await expect(kpi(page, "Total gastos")).toContainText("$0.00");
    await expect(page.getByText("No hay gastos en este período")).toBeVisible();
    await expect(page.getByText("No hay ingresos en este período")).toBeVisible();
  });

  test("el mes actual y los últimos 3 meses", async ({ page, user, request }) => {
    await seed(request, user);
    await page.goto("/reports/");
    await expect(page.getByRole("button", { name: "Este mes" })).toHaveClass(/bg-primary/);
    await expect(kpi(page, "Total ingresos")).toContainText("$20,000.00");
    await expect(kpi(page, "Total gastos")).toContainText("$350.00");
    await expect(kpi(page, "Balance del período")).toContainText("$19,650.00");

    await page.getByRole("button", { name: "3 meses" }).click();
    await expect(page).toHaveURL(/[?&]from=/);
    await expect(page.getByRole("button", { name: "3 meses" })).toHaveClass(/bg-primary/);
    await expect(kpi(page, "Total gastos")).toContainText("$1,550.00");
    await expect(page.getByText("Supermercado", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Este mes" }).click();
    await expect(page).not.toHaveURL(/from=/);
    await expect(kpi(page, "Total gastos")).toContainText("$350.00");
  });

  test("la dona muestra la categoría al pasar el mouse", async ({ page, user, request }) => {
    await seed(request, user);
    await page.goto("/reports/");
    const card = page.locator("div.rounded-lg").filter({ has: page.getByText("Ingresos por categoría", { exact: true }) });
    // Arriba del anillo: el centro de la figura es el hueco de la dona
    const ring = card.locator(".recharts-wrapper path").first();
    const box = (await ring.boundingBox())!;
    await ring.hover({ position: { x: box.width / 2, y: 10 } });
    await expect(card.locator(".recharts-tooltip-wrapper")).toContainText("$20,000.00 · 100.0%");
  });
});
