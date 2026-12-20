import type { AccountOption } from "#lib/components/shared/AccountSelect.svelte";

export type CreditAccount = { id: string; name: string; creditLimit: number | null };
/** Tipo en el formulario: el pago de tarjeta se guarda como TRANSFER */
export type FormType = "INCOME" | "EXPENSE" | "TRANSFER" | "CARD_PAYMENT";

export type CategoryNode = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  kind: "INCOME" | "EXPENSE" | "INTERNAL";
  parentId: string | null;
  hidden: boolean;
  children: CategoryNode[];
};

/** Opciones que necesita el formulario (GET /api/transactions/form-options) */
export type TransactionFormOptions = {
  accounts: AccountOption[];
  /** Para ver sus movimientos; no reciben nuevos */
  archivedAccounts: AccountOption[];
  creditAccounts: CreditAccount[];
  categories?: CategoryNode[];
  /** Descripciones ya usadas, para sugerirlas al escribir */
  descriptions?: string[];
  /** false si falta ATTACHMENTS_KEY: no se muestra la sección de recibos */
  attachmentsEnabled?: boolean;
  /** Monedas del usuario, para capturar un monto en otra moneda que la cuenta */
  currencies?: string[];
  /** Cuánto vale 1 de cada moneda en la principal (vista previa de la conversión) */
  rates?: Record<string, number>;
};

/** Datos de un movimiento existente para editarlo */
export type EditableTransaction = {
  id: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  amount: number;
  date: string;
  description: string;
  categoryId: string | null;
  accountId: string;
  transferAccountId: string | null;
  isMsi: boolean;
  msiInstallments: number | null;
  /** Capturado en otra moneda: el monto y la moneda originales */
  original?: { amount: number; currency: string; rate: number | null } | null;
};
