-- Las cuentas ya no se borran: se archivan y se pueden reactivar
ALTER TABLE "Account" ADD COLUMN "archivedAt" TIMESTAMP(3);
