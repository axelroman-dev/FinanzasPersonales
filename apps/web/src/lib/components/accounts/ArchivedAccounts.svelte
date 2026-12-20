<script lang="ts">
  import { ChevronRight } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
  import { ACCOUNT_TYPE_LABEL } from "@finanzas/shared/account-types";
  import Amount from "#lib/components/shared/Amount.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import { alert } from "#lib/confirm.svelte.ts";
  import { useRefreshData } from "#lib/queries.ts";

  /** Las cuentas archivadas, plegadas, con la opción de reactivarlas */
  let { accounts }: { accounts: AccountDTO[] } = $props();

  const refreshData = useRefreshData();
  let pending = $state<string | null>(null);

  async function restore(account: AccountDTO) {
    pending = account.id;
    const res = await apiFetch(`/api/accounts/${account.id}/restore`, { method: "POST" }).catch(() => null);
    pending = null;
    if (res?.ok) refreshData();
    else alert({ title: "No se pudo reactivar", description: `"${account.name}" sigue archivada. Inténtalo de nuevo.` });
  }
</script>

<details class="group">
  <summary
    class="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md text-[15px] font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden"
  >
    <ChevronRight class="h-4 w-4 transition-transform group-open:rotate-90" aria-hidden="true" />
    Cuentas archivadas ({accounts.length})
  </summary>
  <p class="pb-2 text-[13px] text-subtle">
    No reciben movimientos nuevos. Conservan los que tienen, y su saldo sigue contando en tu balance real.
  </p>
  <div class="divide-y">
    {#each accounts as account (account.id)}
      <div role="group" aria-label={account.name} class="flex min-h-[57px] flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
        <div class="min-w-0 flex-1 basis-40">
          <p class="break-words text-[15px] font-medium">{account.name}</p>
          <p class="text-[13px] text-subtle">
            {ACCOUNT_TYPE_LABEL[account.type]}{account.type !== "CREDIT" && !account.includeInBalance
              ? " · No cuenta en el balance"
              : ""}
          </p>
        </div>
        <Amount
          value={account.type === "CREDIT" ? -account.balance : account.balance}
          currency={account.currency}
          class="shrink-0 text-[15px] font-semibold text-muted-foreground"
        />
        <div class="flex shrink-0 items-center gap-4 max-sm:w-full max-sm:justify-between">
          <a href="/transactions/?accountId={account.id}&period=all" class="py-2 text-[13px] text-primary hover:underline">
            Ver movimientos
          </a>
          <Button variant="outline" size="sm" onclick={() => restore(account)} disabled={pending !== null}>Reactivar</Button>
        </div>
      </div>
    {/each}
  </div>
</details>
