-- Cuentas de efectivo y de inversión: cuentan en el balance como las de débito
ALTER TYPE "AccountType" ADD VALUE 'CASH' AFTER 'DEBIT';
ALTER TYPE "AccountType" ADD VALUE 'INVESTMENT' AFTER 'SAVINGS';
