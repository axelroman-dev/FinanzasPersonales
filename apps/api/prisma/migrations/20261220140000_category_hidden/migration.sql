-- Una categoría oculta no sale en los selectores; sus movimientos siguen contando
ALTER TABLE "Category" ADD COLUMN "hidden" BOOLEAN NOT NULL DEFAULT false;
