import { Hono } from "hono";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@finanzas/api/lib/db";
import { getCategoryTree } from "@finanzas/api/lib/categories";
import { isCategoryIcon } from "@finanzas/shared/category-icon-names";
import { getCategoryMonthTotals } from "@finanzas/api/lib/queries/categories";
import type { AppEnv } from "../env";
import { requireUser } from "../middleware/session";
import { jsonBody } from "../validate";

const icon = z.string().refine(isCategoryIcon, "Icono no válido").nullable().optional();

const createSchema = z.object({
  name: z.string().min(1).max(50),
  parentId: z.string().nullable().optional(),
  kind: z.enum(["INCOME", "EXPENSE"]).default("EXPENSE"),
  color: z.string().nullable().optional(),
  icon,
});

const updateSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  kind: z.enum(["INCOME", "EXPENSE"]).optional(),
  color: z.string().nullable().optional(),
  icon,
  hidden: z.boolean().optional(),
});

const INTERNAL_ERROR = { error: "Las categorías internas no se pueden modificar" };
const DUPLICATE_ERROR = { error: "Ya existe una categoría con ese nombre" };

/** El 409 por nombre repetido; avisa si la otra está oculta, que no se ve en la lista */
async function duplicateError(userId: string, name: string | undefined, parentId: string | null) {
  const hidden = await prisma.category.findFirst({ where: { userId, name, parentId, hidden: true } });
  return hidden ? { error: "Ya existe una categoría con ese nombre, y está oculta" } : DUPLICATE_ERROR;
}

function isDuplicate(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function findOwned(id: string, userId: string) {
  return prisma.category.findFirst({
    where: { id, userId },
    include: { children: true },
  });
}

export const categories = new Hono<AppEnv>()
  .use(requireUser)

  .get("/", async (c) => c.json(await getCategoryTree(c.var.user.id)))

  /** Totales del mes por categoría y subcategoría (página de Categorías) */
  .get("/month-totals", async (c) => c.json(await getCategoryMonthTotals(c.var.user)))

  .post("/", jsonBody(createSchema, { details: true }), async (c) => {
    const user = c.var.user;
    const data = c.req.valid("json");
    try {
      // Si tiene parentId, validar que pertenece al usuario y que es raíz.
      // La subcategoría hereda el tipo y el color del padre.
      let kind: "INCOME" | "EXPENSE" | "INTERNAL" = data.kind;
      let color = data.color ?? null;
      if (data.parentId) {
        const parent = await prisma.category.findFirst({
          where: { id: data.parentId, userId: user.id },
        });
        if (!parent) return c.json({ error: "Categoría padre no encontrada" }, 404);
        if (parent.kind === "INTERNAL") return c.json(INTERNAL_ERROR, 400);
        if (parent.parentId) {
          return c.json({ error: "No se permiten subcategorías de subcategorías" }, 400);
        }
        kind = parent.kind;
        color = parent.color;
      }

      const category = await prisma.category.create({
        data: {
          userId: user.id,
          name: data.name,
          parentId: data.parentId ?? null,
          kind,
          color,
          icon: data.icon ?? null,
        },
      });
      return c.json(category, 201);
    } catch (error) {
      if (isDuplicate(error)) {
        return c.json(await duplicateError(user.id, data.name, data.parentId ?? null), 409);
      }
      console.error("Create category error:", error);
      return c.json({ error: "Error al crear" }, 500);
    }
  })

  .patch("/:id", jsonBody(updateSchema), async (c) => {
    const id = c.req.param("id");
    const data = { ...c.req.valid("json") };
    const existing = await findOwned(id, c.var.user.id);
    try {
      if (!existing) return c.json({ error: "No encontrado" }, 404);
      if (existing.kind === "INTERNAL") return c.json(INTERNAL_ERROR, 400);

      // Las subcategorías heredan tipo y color del padre: no se cambian por separado
      if (existing.parentId) {
        delete data.kind;
        delete data.color;
      }

      const category = await prisma.$transaction(async (tx) => {
        // Si cambian el tipo o el color de una principal, se propagan a los hijos
        if ((data.kind || data.color !== undefined) && existing.children.length > 0) {
          await tx.category.updateMany({
            where: { parentId: existing.id },
            data: {
              ...(data.kind && { kind: data.kind }),
              ...(data.color !== undefined && { color: data.color }),
            },
          });
        }
        return tx.category.update({ where: { id }, data });
      });
      return c.json(category);
    } catch (error) {
      if (isDuplicate(error)) {
        return c.json(await duplicateError(c.var.user.id, data.name, existing?.parentId ?? null), 409);
      }
      console.error("Update category error:", error);
      return c.json({ error: "Error al actualizar" }, 500);
    }
  })

  .delete("/:id", async (c) => {
    const id = c.req.param("id");
    try {
      const existing = await findOwned(id, c.var.user.id);
      if (!existing) return c.json({ error: "No encontrado" }, 404);
      if (existing.kind === "INTERNAL") return c.json(INTERNAL_ERROR, 400);

      // Con movimientos (suyos o de sus subcategorías) no se borra: hay que
      // moverlos o borrarlos antes, igual que con una subcategoría en uso
      const usageCount = await prisma.transaction.count({
        where: { categoryId: { in: [id, ...existing.children.map((ch) => ch.id)] } },
      });
      if (usageCount > 0) {
        return c.json(
          {
            error: `Tiene ${usageCount} movimiento(s) vinculado(s). Muévelos a otra categoría o elimínalos antes.`,
            usageCount,
          },
          409
        );
      }

      // Borrar la categoría (cascade borra subcategorías)
      await prisma.category.delete({ where: { id } });
      return c.json({ ok: true });
    } catch (error) {
      console.error("Delete category error:", error);
      return c.json({ error: "Error al eliminar" }, 500);
    }
  });
