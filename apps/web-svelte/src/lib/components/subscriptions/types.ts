export type Frequency = "MONTHLY" | "YEARLY";

/** Datos de una suscripción existente para editarla */
export type SubFormData = {
  id: string;
  name: string;
  amount: number;
  currency: string;
  billingDay: number;
  frequency: Frequency;
  billingMonth: number | null;
  categoryId: string | null;
  isActive: boolean;
  accountId: string;
};
