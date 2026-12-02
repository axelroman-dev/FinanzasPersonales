import { NextResponse } from "next/server";
import { getPublicConfig } from "@/lib/queries/public-config";

/** Opciones de las páginas sin sesión: es público a propósito */
export async function GET() {
  return NextResponse.json(await getPublicConfig());
}
