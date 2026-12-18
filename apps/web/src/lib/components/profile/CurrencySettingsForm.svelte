<script lang="ts">
  import { Loader2, X } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { apiFetch } from "@finanzas/client/api/client";
  import { currencyLabel, MAX_SECONDARY_CURRENCIES } from "@finanzas/shared/currencies";
  import { RATE_PROVIDER_IDS, RATE_PROVIDERS, type RateProviderId } from "@finanzas/shared/rate-providers";
  import Button from "#lib/components/ui/Button.svelte";
  import Combobox from "#lib/components/ui/Combobox.svelte";
  import type { ComboboxGroup } from "#lib/components/ui/combobox.ts";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import { type CurrencyFormProps, useRefreshData, useResetSession } from "#lib/queries.ts";

  /**
   * Moneda principal, secundarias y proveedor del tipo de cambio. En la
   * bienvenida ("welcome") al guardar entra a la app.
   */
  let {
    initialPrimary,
    initialSecondary,
    initialProvider,
    initialUrl,
    initialManualRates,
    hasBanxicoToken,
    serverBanxicoToken,
    defaultProvider,
    inUse,
    mode = "profile",
  }: CurrencyFormProps & { mode?: "profile" | "welcome" } = $props();

  function options(codes: readonly string[]): ComboboxGroup[] {
    return [
      {
        key: "all",
        options: codes.map((code) => ({ value: code, label: currencyLabel(code), keywords: [currencyLabel(code)] })),
      },
    ];
  }

  const refreshData = useRefreshData();
  const resetSession = useResetSession();
  let pending = $state(false);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);
  // Los valores iniciales solo siembran el formulario
  // svelte-ignore state_referenced_locally
  let primary = $state(initialPrimary);
  // svelte-ignore state_referenced_locally
  let secondary = $state(initialSecondary);
  // svelte-ignore state_referenced_locally
  let provider = $state<RateProviderId>(initialProvider);
  // svelte-ignore state_referenced_locally
  let url = $state(initialUrl ?? "");
  let token = $state("");
  // svelte-ignore state_referenced_locally
  let savedToken = $state(hasBanxicoToken);
  // Lo guardado, para volver a ello al cancelar un cambio de proveedor
  // svelte-ignore state_referenced_locally
  let savedProvider = $state<RateProviderId>(initialProvider);
  // svelte-ignore state_referenced_locally
  let savedUrl = $state(initialUrl ?? "");
  // El proveedor se muestra como resumen; el selector solo al cambiarlo. Se
  // abre solo si al elegido le falta algo (token de Banxico o URL)
  // svelte-ignore state_referenced_locally
  let editingProvider = $state(
    (initialProvider === "BANXICO" && !hasBanxicoToken && !serverBanxicoToken) ||
      (initialProvider === "CUSTOM" && !initialUrl)
  );
  // Texto de cada campo manual: "1 USD = ___ MXN"
  // svelte-ignore state_referenced_locally
  let manual = $state<Record<string, string>>(
    initialManualRates && initialManualRates.base === initialPrimary
      ? Object.fromEntries(Object.entries(initialManualRates.rates).map(([c, r]) => [c, String(r)]))
      : {}
  );

  const supported = $derived(RATE_PROVIDERS[provider].currencies);
  const unsupported = $derived([primary, ...secondary].filter((c) => !supported.includes(c) && !inUse.includes(c)));
  const addable = $derived(supported.filter((c) => c !== primary && !secondary.includes(c)));
  const providerOptions = $derived(
    RATE_PROVIDER_IDS.map((id) => ({
      value: id,
      label: `${RATE_PROVIDERS[id].label}${id === defaultProvider ? " (predeterminado)" : ""}`,
    }))
  );

  function cancelProviderChange() {
    provider = savedProvider;
    url = savedUrl;
    token = "";
    editingProvider = false;
  }

  function changePrimary(code: string) {
    // La principal anterior queda como secundaria si alguna cuenta la usa
    if (inUse.includes(primary) && !secondary.includes(primary)) {
      secondary = [...secondary.filter((c) => c !== code), primary];
    } else {
      secondary = secondary.filter((c) => c !== code);
    }
    // Las tasas manuales eran contra la principal anterior
    if (code !== primary) manual = {};
    primary = code;
  }

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    notice = null;

    const manualRates: Record<string, number> = {};
    if (provider === "MANUAL") {
      for (const code of secondary) {
        const value = Number(manual[code]);
        if (!(value > 0)) {
          error = `Escribe el tipo de cambio de ${code}`;
          return;
        }
        manualRates[code] = value;
      }
    }

    pending = true;
    try {
      const res = await apiFetch("/api/profile/currencies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          primaryCurrency: primary,
          secondaryCurrencies: secondary,
          ratesProvider: provider,
          ratesProviderUrl: provider === "CUSTOM" ? url : null,
          ...(token && { banxicoToken: token }),
          ...(provider === "MANUAL" && { manualRates }),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        error = data.error || "Error al guardar";
        // El proveedor no respondió (p. ej. token inválido): mostrar el selector
        if (String(data.error ?? "").startsWith("No se pudo consultar")) editingProvider = true;
        return;
      }
      if (mode === "welcome") {
        // /api/me cambió (ya pasó la bienvenida): sin esto, el marco de la app
        // leería el dato viejo y lo regresaría aquí
        resetSession();
        goto("/");
        return;
      }
      secondary = data.secondaryCurrencies;
      savedToken = data.hasBanxicoToken;
      token = "";
      savedProvider = data.ratesProvider;
      savedUrl = data.ratesProviderUrl ?? "";
      editingProvider = false;
      notice = data.warning ?? "Monedas actualizadas";
      refreshData();
    } finally {
      pending = false;
    }
  }

  async function removeToken() {
    error = null;
    pending = true;
    try {
      const res = await apiFetch("/api/profile/currencies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // Sin token Banxico ya no sirve: se vuelve al BCE
        body: JSON.stringify({
          primaryCurrency: primary,
          secondaryCurrencies: secondary,
          ratesProvider: provider === "BANXICO" ? "ECB" : provider,
          ratesProviderUrl: provider === "CUSTOM" ? url : null,
          banxicoToken: null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        error = data.error || "Error al quitar el token";
        return;
      }
      savedToken = false;
      provider = data.ratesProvider;
      savedProvider = data.ratesProvider;
      refreshData();
    } finally {
      pending = false;
    }
  }
</script>

<form {onsubmit} class="space-y-5">
  <div class="space-y-2">
    <Label for={editingProvider ? "rates-provider" : undefined}>Tipo de cambio</Label>
    {#if !editingProvider}
      <!-- Resumen del proveedor elegido; el selector solo si se quiere cambiar -->
      <div class="flex items-start justify-between gap-3 rounded-md border p-3">
        <div class="min-w-0 space-y-1">
          <p class="text-sm font-medium">
            {RATE_PROVIDERS[provider].label}{#if provider === defaultProvider}<span
                class="ml-2 text-xs font-normal text-muted-foreground">(predeterminado)</span
              >{/if}
          </p>
          <p class="text-xs text-muted-foreground">{RATE_PROVIDERS[provider].description}</p>
          {#if provider === "BANXICO"}
            <p class="text-xs text-muted-foreground">
              {savedToken
                ? "Con tu token del SIE"
                : serverBanxicoToken
                  ? "Con el token del servidor"
                  : "Falta el token del SIE"}
            </p>
          {/if}
          {#if provider === "CUSTOM" && url}
            <p class="truncate text-xs text-muted-foreground" title={url}>{url}</p>
          {/if}
        </div>
        <Button variant="outline" size="sm" class="shrink-0" onclick={() => (editingProvider = true)}>
          Cambiar proveedor
        </Button>
      </div>
    {:else}
      <Select
        id="rates-provider"
        value={provider}
        onValueChange={(v) => (provider = v as RateProviderId)}
        options={providerOptions}
      />
      <p class="text-xs text-muted-foreground">{RATE_PROVIDERS[provider].description}</p>
    {/if}
    {#if unsupported.length > 0}
      <p class="text-xs text-amber-400">{RATE_PROVIDERS[provider].label} no publica {unsupported.join(", ")}</p>
    {/if}
  </div>

  {#if editingProvider && provider === "BANXICO"}
    <div class="space-y-2">
      <Label for="banxico-token">Token del SIE</Label>
      <Input
        id="banxico-token"
        type="password"
        autocomplete="off"
        bind:value={token}
        placeholder={savedToken ? "Guardado (escribe otro para cambiarlo)" : "Pega tu token"}
      />
      <p class="text-xs text-muted-foreground">
        Pídelo gratis en <a
          href="https://www.banxico.org.mx/SieAPIRest/service/v1/token"
          target="_blank"
          rel="noreferrer"
          class="text-primary hover:underline">banxico.org.mx</a
        >.
        {#if serverBanxicoToken && !savedToken}Opcional: el servidor ya tiene uno.{/if}
        {#if savedToken}
          <button type="button" onclick={removeToken} class="text-primary hover:underline" disabled={pending}>
            Quitar token guardado
          </button>
        {/if}
      </p>
    </div>
  {/if}

  {#if editingProvider && provider === "CUSTOM"}
    <div class="space-y-2">
      <Label for="rates-url">URL</Label>
      <Input
        id="rates-url"
        type="url"
        bind:value={url}
        placeholder={"https://mi-servidor.com/latest?base={base}&symbols={symbols}"}
        required
      />
      <p class="text-xs text-muted-foreground">
        {"{base}"} y {"{symbols}"} se reemplazan por la moneda principal y las secundarias. Sin ellos se agregan como
        <code>?base=…&amp;symbols=…</code>. Debe responder <code>{'{ "rates": { "USD": 0.054 } }'}</code> (1 de la principal
        = N de cada secundaria).
      </p>
    </div>
  {/if}

  {#if editingProvider}
    <button type="button" onclick={cancelProviderChange} class="-mt-2 text-xs text-primary hover:underline">
      Cancelar cambio de proveedor
    </button>
  {/if}

  <div class="space-y-2">
    <Label>Moneda principal</Label>
    <Combobox
      groups={options(supported)}
      value={primary}
      onChange={changePrimary}
      searchPlaceholder="Buscar moneda…"
      emptyText="Ninguna moneda coincide"
    >
      {#snippet selected()}{currencyLabel(primary)}{/snippet}
    </Combobox>
    <p class="text-xs text-muted-foreground">Los totales y reportes se muestran en esta moneda</p>
  </div>

  <div class="space-y-2">
    <Label>Monedas secundarias</Label>
    {#if secondary.length > 0}
      <div class="flex flex-wrap gap-2">
        {#each secondary as code (code)}
          {@const locked = inUse.includes(code)}
          <span
            class="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-sm"
            title={locked ? "Hay cuentas en esta moneda" : undefined}
          >
            {currencyLabel(code)}
            {#if !locked}
              <button
                type="button"
                onclick={() => (secondary = secondary.filter((c) => c !== code))}
                class="text-muted-foreground hover:text-foreground"
                aria-label={`Quitar ${code}`}
              >
                <X class="h-3.5 w-3.5" />
              </button>
            {/if}
          </span>
        {/each}
      </div>
    {/if}
    {#if secondary.length < MAX_SECONDARY_CURRENCIES}
      <Combobox
        groups={options(addable)}
        value=""
        onChange={(code) => (secondary = [...secondary, code])}
        placeholder="Agregar moneda…"
        searchPlaceholder="Buscar moneda…"
        emptyText="Ninguna moneda coincide"
      />
    {/if}
    <p class="text-xs text-muted-foreground">
      Tus cuentas pueden estar en la principal o en una secundaria; sus saldos se convierten a la principal.
    </p>
  </div>

  {#if provider === "MANUAL"}
    <div class="space-y-2">
      {#if secondary.length === 0}
        <p class="text-xs text-muted-foreground">Agrega una moneda secundaria para escribir su tipo de cambio</p>
      {:else}
        {#each secondary as code (code)}
          <div class="flex items-center gap-2 text-sm">
            <Label for={`rate-${code}`} class="w-16 shrink-0">1 {code} =</Label>
            <Input
              id={`rate-${code}`}
              type="number"
              step="any"
              min="0"
              inputmode="decimal"
              value={manual[code] ?? ""}
              oninput={(e) => (manual = { ...manual, [code]: e.currentTarget.value })}
              required
            />
            <span class="shrink-0 text-muted-foreground">{primary}</span>
          </div>
        {/each}
      {/if}
    </div>
  {/if}

  {#if error}
    <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
  {/if}
  {#if notice}
    <div class="rounded-md bg-emerald-500/10 border border-emerald-500/20 p-3 text-sm text-emerald-400">{notice}</div>
  {/if}

  <Button type="submit" disabled={pending} class="w-full">
    {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
    {mode === "welcome" ? "Continuar" : "Guardar monedas"}
  </Button>
</form>
