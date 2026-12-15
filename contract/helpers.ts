import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { expect } from "vitest";
import { prisma } from "@/lib/db";
import { seedDefaultCategories } from "@/lib/categories";
import { ADMIN_PASSWORD, API_URL } from "./env";

export { prisma };

// ── HTTP ────────────────────────────────────────────────────────────────

export type ApiResponse = {
  status: number;
  headers: Headers;
  /** El cuerpo como JSON, o null si no lo es */
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  bytes: Uint8Array;
};

export type CallOptions = {
  method?: string;
  /** Se manda como JSON */
  json?: unknown;
  /** Cuerpo tal cual (FormData, texto…) */
  body?: BodyInit;
  headers?: Record<string, string>;
  token?: string;
  cookie?: string;
};

let ipCounter = 0;

/**
 * Una IP distinta por llamada: los límites de intentos son por IP, y así un
 * test no frena al siguiente. Los tests de límites fijan la suya.
 */
export function freshIp(): string {
  ipCounter++;
  return `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

export async function call(path: string, opts: CallOptions = {}): Promise<ApiResponse> {
  const headers = new Headers(opts.headers);
  if (!headers.has("X-Forwarded-For")) headers.set("X-Forwarded-For", freshIp());
  if (opts.token) headers.set("Authorization", `Bearer ${opts.token}`);
  if (opts.cookie) headers.set("Cookie", opts.cookie);
  let body = opts.body;
  if (opts.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(opts.json);
  }
  const res = await fetch(`${API_URL}${path}`, {
    method: opts.method ?? (body !== undefined ? "POST" : "GET"),
    headers,
    body,
    redirect: "manual",
  });
  const bytes = new Uint8Array(await res.arrayBuffer());
  let parsed: unknown = null;
  if (res.headers.get("content-type")?.includes("application/json")) {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  }
  return { status: res.status, headers: res.headers, body: parsed, bytes };
}

// ── Usuarios y sesiones ─────────────────────────────────────────────────

export type TestUser = {
  id: string;
  email: string;
  name: string;
  password: string;
};

export type UserOptions = {
  role?: "USER" | "ADMIN";
  mustChangePassword?: boolean;
  isActive?: boolean;
  /** null = invitación pendiente (sin contraseña) */
  password?: string | null;
  onboarded?: boolean;
  primaryCurrency?: string;
  secondaryCurrencies?: string[];
  /** Tipos de cambio manuales: 1 unidad de la secundaria = N de la principal */
  manualRates?: Record<string, number>;
};

/**
 * Crea un usuario directo en la base, con las categorías predeterminadas y el
 * proveedor de tipos de cambio MANUAL (los tests no salen a internet).
 */
export async function createUser(opts: UserOptions = {}): Promise<TestUser> {
  const password = opts.password === undefined ? "contraseña-de-prueba" : opts.password;
  const email = `u-${randomUUID().slice(0, 8)}@contract.test`;
  const primary = opts.primaryCurrency ?? "MXN";
  const secondary = opts.secondaryCurrencies ?? [];
  const user = await prisma.user.create({
    data: {
      name: "Usuario de prueba",
      email,
      passwordHash: password === null ? null : await bcrypt.hash(password, 4),
      role: opts.role ?? "USER",
      isActive: opts.isActive ?? true,
      mustChangePassword: opts.mustChangePassword ?? false,
      onboardedAt: opts.onboarded === false ? null : new Date(),
      primaryCurrency: primary,
      secondaryCurrencies: secondary,
      ratesProvider: "MANUAL",
      manualRates: { base: primary, rates: opts.manualRates ?? {} },
      manualRatesAt: new Date(),
    },
  });
  await seedDefaultCategories(user.id);
  return { id: user.id, email, name: user.name, password: password ?? "" };
}

export type TokenPair = { accessToken: string; refreshToken: string; expiresIn: number };

export async function login(email: string, password: string): Promise<TokenPair> {
  const res = await call("/api/token", { json: { email, password } });
  expect(res.status, `login de ${email}: ${JSON.stringify(res.body)}`).toBe(200);
  return res.body;
}

/** Cliente de la API con la sesión (token Bearer) de un usuario */
export type Session = {
  user: TestUser;
  tokens: TokenPair;
  call: (path: string, opts?: Omit<CallOptions, "token">) => Promise<ApiResponse>;
};

export async function session(user: TestUser): Promise<Session> {
  const tokens = await login(user.email, user.password);
  return {
    user,
    tokens,
    call: (path, opts = {}) => call(path, { ...opts, token: tokens.accessToken }),
  };
}

/** Usuario nuevo con sesión iniciada */
export async function newSession(opts: UserOptions = {}): Promise<Session> {
  return session(await createUser(opts));
}

/** Sesión del administrador del sistema (admin@finanzas.local) */
export async function systemAdminSession(): Promise<Session> {
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@finanzas.local" } });
  return session({
    id: admin.id,
    email: admin.email,
    name: admin.name,
    password: ADMIN_PASSWORD,
  });
}

/**
 * Sesión web: la cookie de NextAuth, como la obtiene el formulario de login.
 * Desaparece en la fase 3 del plan (la web pasa a tokens).
 */
export async function webCookie(user: TestUser): Promise<string> {
  const csrf = await call("/api/auth/csrf");
  const jar = cookiesFrom(csrf.headers);
  const res = await call("/api/auth/callback/credentials", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    cookie: jar,
    body: new URLSearchParams({
      email: user.email,
      password: user.password,
      csrfToken: csrf.body.csrfToken,
    }).toString(),
  });
  const cookie = cookiesFrom(res.headers)
    .split("; ")
    .find((c) => c.includes("session-token="));
  expect(cookie, "NextAuth no devolvió la cookie de sesión").toBeTruthy();
  return cookie!;
}

/**
 * Cookies de una respuesta como las guardaría el navegador: si el mismo
 * nombre llega dos veces gana la última (con NextAuth, el proxy y el handler
 * mandan cada uno su csrf-token).
 */
function cookiesFrom(headers: Headers): string {
  const jar = new Map<string, string>();
  for (const c of headers.getSetCookie()) {
    const pair = c.split(";")[0];
    jar.set(pair.slice(0, pair.indexOf("=")), pair);
  }
  return [...jar.values()].join("; ");
}

// ── Datos ───────────────────────────────────────────────────────────────

/** Una subcategoría de gasto (o ingreso) de las predeterminadas del usuario */
export async function subcategory(
  userId: string,
  kind: "EXPENSE" | "INCOME" = "EXPENSE"
): Promise<{ id: string; parentId: string }> {
  const cat = await prisma.category.findFirstOrThrow({
    where: { userId, kind, parentId: { not: null } },
    orderBy: { name: "asc" },
  });
  return { id: cat.id, parentId: cat.parentId! };
}

export async function createAccount(
  s: Session,
  data: Record<string, unknown> = {}
): Promise<{ id: string; [k: string]: unknown }> {
  const res = await s.call("/api/accounts", {
    json: { name: "Cuenta", type: "DEBIT", balance: 1000, ...data },
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
}

export async function balanceOf(accountId: string): Promise<number> {
  const acc = await prisma.account.findUniqueOrThrow({ where: { id: accountId } });
  return Number(acc.balance);
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

// ── Forma del JSON ──────────────────────────────────────────────────────

/**
 * Forma de un valor JSON sin sus datos: claves y tipos. Es lo que se compara
 * con el snapshot, así un cambio de nombre, de tipo (p. ej. un Decimal que
 * pasa de "string" a "number") o una clave nueva se nota. De los arreglos
 * se toma la forma del primer elemento.
 */
const CUID = /^c[a-z0-9]{20,}$/;

export function shapeOf(value: unknown): unknown {
  if (value === null) return "null";
  if (Array.isArray(value)) return value.length === 0 ? "[]" : [shapeOf(value[0])];
  if (typeof value === "object") {
    const keys = Object.keys(value as object);
    // Mapa por ID (p. ej. { [categoryId]: total }): importa la forma, no los IDs
    if (keys.length > 0 && keys.every((k) => CUID.test(k))) {
      return { "<id>": shapeOf((value as Record<string, unknown>)[keys[0]]) };
    }
    return Object.fromEntries(
      Object.keys(value as object)
        .sort()
        .map((k) => [k, shapeOf((value as Record<string, unknown>)[k])])
    );
  }
  return typeof value;
}

/** Compara la forma del cuerpo con el snapshot guardado */
export function expectShape(res: ApiResponse, name?: string) {
  expect(shapeOf(res.body)).toMatchSnapshot(name);
}

/** 401 de la API sin sesión válida */
export function expectUnauthorized(res: ApiResponse) {
  expect(res.status).toBe(401);
  expect(res.body).toEqual({ error: "Unauthorized" });
}
