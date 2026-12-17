-- Categorías principales con el mismo nombre: el índice único
-- (userId, name, parentId) no las frenaba porque Postgres considera
-- distintos dos NULL. Con NULLS NOT DISTINCT (Postgres 15+) sí.
-- Prisma no modela esa opción: el schema sigue con @@unique([userId, name, parentId]).

-- Las repetidas que ya existan se renombran: la más antigua conserva el
-- nombre y las demás pasan a "Nombre (2)", "Nombre (3)"...
WITH dup AS (
  SELECT id, name,
         row_number() OVER (PARTITION BY "userId", name ORDER BY "createdAt", id) AS n
  FROM "Category"
  WHERE "parentId" IS NULL
)
UPDATE "Category" c
SET name = dup.name || ' (' || dup.n || ')'
FROM dup
WHERE c.id = dup.id AND dup.n > 1;

DROP INDEX "Category_userId_name_parentId_key";
CREATE UNIQUE INDEX "Category_userId_name_parentId_key"
  ON "Category" ("userId", "name", "parentId") NULLS NOT DISTINCT;
