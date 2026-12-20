import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { prisma } from "@finanzas/api/lib/db";
import { seedDefaultCategories } from "@finanzas/api/lib/categories";
import { hashToken } from "@finanzas/api/lib/auth-tokens";
import { bearer, get, post, type Session } from "./http";

export { prisma };

/**
 * Datos de prueba. Cada test crea sus propios usuarios en la base de datos
 * (con correos @contract.test, que global-setup borra al empezar), así no
 * dependen del orden ni de lo que dejó otra corrida.
 */

export const CONTRACT_DOMAIN = "contract.test";
export const SYSTEM_ADMIN_EMAIL = "admin@finanzas.local";
export const SYSTEM_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "";

export function uniqueEmail(tag = "user"): string {
  return `${tag}-${randomUUID().slice(0, 8)}@${CONTRACT_DOMAIN}`;
}

export type TestUser = {
  id: string;
  email: string;
  password: string;
  name: string;
};

type UserOptions = {
  role?: "USER" | "ADMIN";
  mustChangePassword?: boolean;
  isActive?: boolean;
  /** false = invitación pendiente (sin contraseña) */
  withPassword?: boolean;
  /** Con las categorías predeterminadas (default true) */
  categories?: boolean;
  /** Ya pasó por la configuración inicial (default true) */
  onboarded?: boolean;
  primaryCurrency?: string;
  secondaryCurrencies?: string[];
  /** Tipos de cambio a mano (no dependen de la red): 1 secundaria = N principal */
  manualRates?: Record<string, number>;
};

export async function createUser(opts: UserOptions = {}): Promise<TestUser> {
  const password = `pw-${randomBytes(6).toString("hex")}`;
  const name = `Contrato ${randomUUID().slice(0, 4)}`;
  const primary = opts.primaryCurrency ?? "MXN";
  const user = await prisma.user.create({
    data: {
      email: uniqueEmail(opts.role === "ADMIN" ? "admin" : "user"),
      name,
      // Costo bajo: solo para que los tests vayan rápido
      passwordHash: opts.withPassword === false ? null : await bcrypt.hash(password, 4),
      role: opts.role ?? "USER",
      isActive: opts.isActive ?? true,
      mustChangePassword: opts.mustChangePassword ?? false,
      onboardedAt: opts.onboarded === false ? null : new Date(),
      primaryCurrency: primary,
      secondaryCurrencies: opts.secondaryCurrencies ?? [],
      ...(opts.manualRates && {
        ratesProvider: "MANUAL",
        manualRates: { base: primary, rates: opts.manualRates } as Prisma.InputJsonValue,
        manualRatesAt: new Date(),
      }),
    },
  });
  if (opts.categories !== false) await seedDefaultCategories(user.id);
  return { id: user.id, email: user.email, password, name };
}

export type TokenPair = { accessToken: string; refreshToken: string; expiresIn: number };

/** Inicia sesión como las apps nativas (POST /api/token) */
export async function login(email: string, password: string): Promise<TokenPair> {
  const res = await post<TokenPair>("/api/token", { email, password });
  if (res.status !== 200) {
    throw new Error(`No se pudo iniciar sesión con ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body;
}

export type LoggedIn = TestUser & { session: Session; tokens: TokenPair };

/** Usuario nuevo con sesión Bearer */
export async function loggedInUser(opts: UserOptions = {}): Promise<LoggedIn> {
  const user = await createUser(opts);
  const tokens = await login(user.email, user.password);
  return { ...user, tokens, session: bearer(tokens.accessToken) };
}

/** Sesión del admin del sistema (ADMIN_PASSWORD del servidor) */
export async function systemAdminSession(): Promise<Session> {
  const tokens = await login(SYSTEM_ADMIN_EMAIL, SYSTEM_ADMIN_PASSWORD);
  return bearer(tokens.accessToken);
}

/** Enlace de un solo uso (restablecer contraseña o invitación) como el del correo */
export async function issueLinkToken(
  userId: string,
  type: "PASSWORD_RESET" | "INVITE",
  expiresInMs = 60 * 60 * 1000
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await prisma.authToken.create({
    data: { userId, type, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + expiresInMs) },
  });
  return token;
}

type CategoryNode = { id: string; name: string; kind: string; parentId: string | null; children: CategoryNode[] };

/** Una subcategoría del usuario del tipo pedido (de las predeterminadas) */
export async function subcategory(session: Session, kind: "INCOME" | "EXPENSE"): Promise<string> {
  const res = await get<CategoryNode[]>("/api/categories", { session });
  const root = res.body.find((c) => c.kind === kind && c.children.length > 0);
  if (!root) throw new Error(`El usuario no tiene subcategorías de ${kind}`);
  return root.children[0].id;
}

/** Crea una cuenta por la API y devuelve su id */
export async function createAccount(
  session: Session,
  data: { name?: string; type?: string; balance?: number; currency?: string; [k: string]: unknown } = {}
): Promise<string> {
  const res = await post("/api/accounts", { name: `Cuenta ${randomUUID()}`, type: "DEBIT", balance: 0, ...data }, { session });
  if (res.status !== 201) throw new Error(`No se pudo crear la cuenta: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.id;
}

/** Crea un movimiento por la API y devuelve su id */
export async function createTransaction(session: Session, data: Record<string, unknown>): Promise<string> {
  const res = await post(
    "/api/transactions",
    { type: "EXPENSE", amount: 100, date: today(), description: "Movimiento", ...data },
    { session }
  );
  if (res.status !== 201) {
    throw new Error(`No se pudo crear el movimiento: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body.id;
}

export async function accountBalance(id: string): Promise<number> {
  const account = await prisma.account.findUniqueOrThrow({ where: { id } });
  return Number(account.balance);
}

/** Fecha local YYYY-MM-DD, con días de diferencia */
export function today(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Un PDF mínimo (el servidor detecta el tipo por los primeros bytes) */
export function tinyPdf(): Blob {
  return new Blob([Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n")], {
    type: "application/pdf",
  });
}
