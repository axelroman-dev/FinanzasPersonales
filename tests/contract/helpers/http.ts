/* eslint-disable @typescript-eslint/no-explicit-any -- las respuestas se validan con zod en cada test */
import { randomInt } from "node:crypto";

export const API_URL = (process.env.API_URL ?? "http://localhost:3100").replace(/\/+$/, "");

/** Cómo se identifica una petición: token Bearer (apps) o cookie (web) */
export type Session = { headers: Record<string, string> };

export function bearer(accessToken: string): Session {
  return { headers: { Authorization: `Bearer ${accessToken}` } };
}

export type ApiResponse<T = unknown> = {
  status: number;
  headers: Headers;
  /** El cuerpo como JSON, o undefined si no lo es */
  body: T;
  bytes: Uint8Array<ArrayBuffer>;
};

type Options = {
  session?: Session;
  /** Se manda como JSON */
  json?: unknown;
  /** Se manda como multipart/form-data */
  form?: FormData;
  /** Cuerpo crudo (p. ej. un JSON mal formado) */
  raw?: string;
  headers?: Record<string, string>;
};

/**
 * IP distinta en cada petición (X-Forwarded-For): los límites de intentos
 * van por IP, y los tests no deben toparse con ellos al correr varias veces
 */
export function randomIp(): string {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

export async function api<T = any>(
  method: string,
  path: string,
  { session, json, form, raw, headers }: Options = {}
): Promise<ApiResponse<T>> {
  const h: Record<string, string> = {
    "X-Forwarded-For": randomIp(),
    ...session?.headers,
    ...headers,
  };
  let body: BodyInit | undefined;
  if (json !== undefined) {
    h["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form) {
    body = form;
  } else if (raw !== undefined) {
    h["Content-Type"] ??= "application/json";
    body = raw;
  }

  const res = await fetch(`${API_URL}${path}`, { method, headers: h, body, redirect: "manual" });
  const bytes = new Uint8Array(await res.arrayBuffer());
  let parsed: unknown = undefined;
  if (res.headers.get("content-type")?.includes("application/json")) {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  }
  return { status: res.status, headers: res.headers, body: parsed as T, bytes };
}

export const get = <T = any>(path: string, opts?: Options) => api<T>("GET", path, opts);
export const post = <T = any>(path: string, json?: unknown, opts?: Options) =>
  api<T>("POST", path, { ...opts, json });
export const patch = <T = any>(path: string, json?: unknown, opts?: Options) =>
  api<T>("PATCH", path, { ...opts, json });
export const del = <T = any>(path: string, opts?: Options) => api<T>("DELETE", path, opts);
