<script lang="ts" module>
  import type { AccountType } from "@finanzas/shared/account-types";

  export type AccountOption = {
    id: string;
    name: string;
    type: AccountType;
    /** Saldo actual; en crédito es la deuda usada */
    balance: number;
    currency: string;
  };
</script>

<script lang="ts">
  import { cn, formatCurrency } from "@finanzas/client/utils";
  import { ACCOUNT_TYPE_LABEL, ACCOUNT_TYPE_ORDER } from "@finanzas/shared/account-types";
  import Combobox from "#lib/components/ui/Combobox.svelte";
  import type { ComboboxGroup } from "#lib/components/ui/combobox.ts";

  /**
   * Selector de cuenta con búsqueda: agrupadas por tipo con su saldo a la
   * derecha; se puede escribir para filtrarlas por nombre o tipo.
   */
  let {
    accounts,
    value,
    onChange,
    placeholder = "Selecciona cuenta",
    excludeId,
    disabled = false,
  }: {
    accounts: AccountOption[];
    value: string;
    onChange: (id: string) => void;
    placeholder?: string;
    /** Cuenta que no se puede elegir (p. ej. el origen de una transferencia) */
    excludeId?: string;
    disabled?: boolean;
  } = $props();

  const groups = $derived<ComboboxGroup[]>(
    ACCOUNT_TYPE_ORDER.map((type, i) => ({
      key: type,
      heading: true,
      class: cn(i > 0 && "border-t mt-1 pt-1"),
      options: accounts
        .filter((a) => a.type === type && a.id !== excludeId)
        .map((a) => ({ value: a.id, label: a.name, keywords: [ACCOUNT_TYPE_LABEL[type]] })),
    })).filter((g) => g.options.length > 0)
  );
  const byId = $derived(new Map(accounts.map((a) => [a.id, a])));
</script>

<Combobox
  {groups}
  {value}
  {onChange}
  {placeholder}
  searchPlaceholder="Buscar cuenta…"
  emptyText="Ninguna cuenta coincide"
  {disabled}
>
  {#snippet heading(group)}
    <span class="text-[11px] uppercase tracking-wide">{ACCOUNT_TYPE_LABEL[group.key as AccountType]}</span>
  {/snippet}
  {#snippet optionAside(opt)}
    {@const a = byId.get(opt.value)}
    {#if a}
      <span class={cn("text-xs tabular-nums text-muted-foreground", a.type === "CREDIT" && a.balance > 0 && "text-destructive")}>
        {formatCurrency(a.balance, a.currency)}
      </span>
    {/if}
  {/snippet}
</Combobox>
