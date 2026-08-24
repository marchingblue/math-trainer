<script lang="ts">
  import {
    OP_SYMBOL,
    makeSpace,
    type CarryMode,
    type MissingMode,
    type Operation,
    type ProblemSpaceConfig,
  } from '../domain'
  import { setsRepo } from '../storage'
  import DualRange from './DualRange.svelte'
  import ProblemDisplay from './ProblemDisplay.svelte'
  import { Play, Printer, Save, X } from 'lucide-svelte'

  let {
    mode,
    onStart,
    onSave,
    onPrint,
    initial,
    onCancel,
  }: {
    mode: 'train' | 'print'
    onStart?: (config: ProblemSpaceConfig, length: number) => void
    onSave?: (config: ProblemSpaceConfig) => void
    onPrint?: (config: ProblemSpaceConfig, count: number) => void
    /** Zestaw do edycji — gdy podany, formularz edytuje zamiast tworzyć nowy. */
    initial?: ProblemSpaceConfig | null
    onCancel?: () => void
  } = $props()

  const isEdit = $derived(initial != null)

  /** Głęboka kopia — początkowa konfiguracja (bez proxy, zachowuje id). */
  function cloneConfig(c: ProblemSpaceConfig): ProblemSpaceConfig {
    return JSON.parse(JSON.stringify(c))
  }

  function defaultConfig(): ProblemSpaceConfig {
    return {
      name: 'Mój zestaw',
      operations: ['add'],
      left: { min: 10, max: 30 },
      right: { min: 1, max: 9 },
      carry: 'any',
      divisionExact: true,
      bothOrders: false,
      missing: 'answer',
    }
  }

  // W trybie edycji liczba zadań nie jest tu wybierana — dzieje się to przy
  // zapisanych zestawach. Kreator startuje ze stałą, rozsądną wartością.
  // Config inicjalizuje się domyślnym; sync z `initial` robi $effect niżej.
  let config = $state<ProblemSpaceConfig>(defaultConfig())
  let saveState = $state<'idle' | 'saved' | 'error'>('idle')
  let saveError = $state('')
  let saveTimer: ReturnType<typeof setTimeout> | null = null

  // Gdy użytkownik kliknie „Edytuj" na innym zestawie (albo anuluje edycję),
  // formularz przeładowuje się z nowego initial / wraca do domyślnego.
  $effect(() => {
    config = initial ? cloneConfig(initial) : defaultConfig()
  })

  const ALL_OPS: Operation[] = ['add', 'subtract', 'multiply', 'divide']
  const CARRY_OPTIONS: { id: CarryMode; label: string }[] = [
    { id: 'yes', label: 'Tak' },
    { id: 'no', label: 'Nie' },
    { id: 'any', label: 'Obojętnie' },
  ]

  const MISSING_OPTIONS: { id: MissingMode; label: string; hint: string }[] = [
    { id: 'answer', label: 'Wynik', hint: 'klasycznie: 20 + 6 = …' },
    { id: 'operands', label: 'Luka w działaniu', hint: 'niewiadoma w środku: 20 + … = 26' },
    { id: 'mix', label: 'Mix', hint: 'wynik i luki wymieszane' },
  ]

  const preview = $derived.by(() => {
    const space = makeSpace(config)
    return Array.from({ length: 6 }, () => space.generate())
  })

  const resultEnabled = $derived(config.result !== undefined)
  const usesCarry = $derived(config.operations.some((o) => o === 'add' || o === 'subtract'))
  const weightTotal = $derived(config.operations.reduce((a, o) => a + (config.weights?.[o] ?? 100), 0))

  function toggleOp(op: Operation) {
    if (config.operations.includes(op)) {
      if (config.operations.length > 1) config.operations = config.operations.filter((o) => o !== op)
    } else {
      config.operations = [...config.operations, op]
    }
  }

  function toggleResult() {
    config.result = config.result === undefined ? { min: 0, max: 100 } : undefined
  }

  function adjustWeight(op: Operation, delta: number) {
    if (!config.weights) config.weights = {}
    const current = config.weights[op] ?? 100
    config.weights[op] = Math.max(5, Math.min(95, current + delta))
  }

  function opColor(op: Operation): string {
    switch (op) {
      case 'add':
        return 'bg-accent'
      case 'subtract':
        return 'bg-emerald-500'
      case 'multiply':
        return 'bg-amber-500'
      case 'divide':
        return 'bg-rose-500'
    }
  }

  function start() {
    onStart?.({ ...config }, 10)
  }
  function print() {
    onPrint?.({ ...config }, 20)
  }
  async function save() {
    saveState = 'idle'
    saveError = ''
    try {
      await setsRepo.save(config)
      saveState = 'saved'
      onSave?.(config)
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(() => (saveState = 'idle'), 2000)
    } catch (e) {
      saveState = 'error'
      saveError = e instanceof Error ? e.message : String(e)
    }
  }
</script>

<div class="rounded-2xl border border-edge bg-panel p-6 sm:p-7">
  <div class="flex items-center justify-between gap-3">
    <div>
      <h3 class="font-heading text-lg font-semibold text-zinc-100">
        {#if isEdit}
          Edytuj zestaw
        {:else}
          {mode === 'train' ? 'Nowy zestaw' : 'Własna kartka'}
        {/if}
      </h3>
      <p class="mt-1 text-sm text-zinc-400">
        {#if isEdit}
          Zmień nazwę, działania albo zakresy — zmiany zapiszą się na tym samym zestawie.
        {:else}
          Zdefiniuj własną przestrzeń zadań — wszystko jest konfigurowalne.
        {/if}
      </p>
    </div>
    {#if isEdit && onCancel}
      <button
        type="button"
        onclick={onCancel}
        aria-label="Anuluj edycję"
        title="Anuluj edycję"
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-700 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
      >
        <X class="h-4 w-4" />
      </button>
    {/if}
  </div>

  <div class="mt-6 divide-y divide-edge-soft">
    <!-- Sekcja: nazwa -->
    <div class="pb-6">
      <label class="text-xs font-medium tracking-wider text-zinc-500" for="set-name">
        Nazwa
      </label>
      <input
        id="set-name"
        type="text"
        bind:value={config.name}
        class="mt-2 w-full rounded-xl border border-edge bg-canvas px-3 py-2 text-zinc-100 outline-none transition-colors focus:border-accent/70"
      />
    </div>

    <!-- Sekcja: działania -->
    <div class="py-6">
      <span class="text-xs font-medium tracking-wider text-zinc-500">Działania</span>
      <div class="mt-2 flex flex-wrap gap-2">
        {#each ALL_OPS as op (op)}
          <button
            type="button"
            onclick={() => toggleOp(op)}
            class="h-11 w-14 rounded-xl text-lg font-semibold transition-colors
              {config.operations.includes(op)
                ? 'bg-accent-strong text-white'
                : 'bg-zinc-950 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}"
          >
            {OP_SYMBOL[op]}
          </button>
        {/each}
      </div>
    </div>

    <!-- Sekcja: zakresy liczb -->
    <div class="grid gap-6 py-6 sm:grid-cols-2">
      <DualRange
        label="Lewa liczba"
        min={1}
        max={100}
        valueMin={config.left.min}
        valueMax={config.left.max}
        onChange={(a, b) => {
          config.left.min = a
          config.left.max = b
        }}
      />
      <DualRange
        label="Prawa liczba"
        min={1}
        max={100}
        valueMin={config.right.min}
        valueMax={config.right.max}
        onChange={(a, b) => {
          config.right.min = a
          config.right.max = b
        }}
      />
    </div>

    {#if usesCarry}
      <!-- Sekcja: przekraczanie dziesiątki -->
      <div class="py-6">
        <span class="text-xs font-medium tracking-wider text-zinc-500">
          Przekraczanie dziesiątki
        </span>
        <p class="mt-1 text-xs leading-snug text-zinc-500">
          Przeniesienie przy dodawaniu, pożyczka przy odejmowaniu. Np. 17+8=25 przekracza dziesiątkę,
          12+3=15 nie.
        </p>
        <div class="mt-2 flex flex-wrap gap-2">
          {#each CARRY_OPTIONS as c (c.id)}
            <button
              type="button"
              onclick={() => (config.carry = c.id)}
              class="h-9 rounded-full px-4 text-sm font-medium transition-colors
                {config.carry === c.id
                  ? 'bg-accent-strong text-white'
                  : 'bg-zinc-950 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}"
            >
              {c.label}
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Sekcja: brakująca liczba -->
    <div class="py-6">
      <span class="text-xs font-medium tracking-wider text-zinc-500">Brakująca liczba</span>
      <p class="mt-1 text-xs leading-snug text-zinc-500">
        Luka w działaniu zamiast wyniku — szukanie niewiadomej uczy zależności między liczbami
        (20 + … = 26 to w praktyce odejmowanie).
      </p>
      <div class="mt-2 flex flex-wrap gap-2">
        {#each MISSING_OPTIONS as m (m.id)}
          <button
            type="button"
            onclick={() => (config.missing = m.id)}
            title={m.hint}
            class="h-9 rounded-full px-4 text-sm font-medium transition-colors
              {(config.missing ?? 'answer') === m.id
                ? 'bg-accent-strong text-white'
                : 'bg-zinc-950 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'}"
          >
            {m.label}
          </button>
        {/each}
      </div>
    </div>

    {#if config.operations.length >= 2}
      <!-- Sekcja: mix działań -->
      <div class="py-6">
        <span class="text-xs font-medium tracking-wider text-zinc-500">Mix działań</span>
        <div class="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-zinc-800">
          {#each config.operations as op (op)}
            {@const share = (config.weights?.[op] ?? 100) / weightTotal}
            <div
              class="h-full transition-all duration-200 {opColor(op)}"
              style="width: {share * 100}%"
            ></div>
          {/each}
        </div>
        <div class="mt-3 space-y-1.5">
          {#each config.operations as op (op)}
            {@const w = config.weights?.[op] ?? 100}
            {@const pct = Math.round((w / weightTotal) * 100)}
            <div class="flex items-center gap-3">
              <span class="h-2.5 w-2.5 rounded-full {opColor(op)}"></span>
              <span class="w-6 text-center font-mono text-base text-zinc-200">{OP_SYMBOL[op]}</span>
              <button
                type="button"
                onclick={() => adjustWeight(op, -5)}
                aria-label="Zmniejsz udział {OP_SYMBOL[op]}"
                class="h-7 w-7 rounded-full border border-zinc-700 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
              >
                −
              </button>
              <span class="w-12 text-right font-medium text-zinc-100 tabular-nums">{pct}%</span>
              <button
                type="button"
                onclick={() => adjustWeight(op, 5)}
                aria-label="Zwiększ udział {OP_SYMBOL[op]}"
                class="h-7 w-7 rounded-full border border-zinc-700 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
              >
                +
              </button>
            </div>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Sekcja: ograniczenia -->
    <div class="space-y-4 py-6">
      <div>
        <span class="text-xs font-medium tracking-wider text-zinc-500">Próby</span>
        <label class="mt-2 flex items-center gap-2 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={config.maxAttempts !== 0}
            onchange={(e) => {
              const on = (e.currentTarget as HTMLInputElement).checked
              config.maxAttempts = on ? 3 : 0
            }}
            class="accent-accent"
          />
          Po 3 błędnych próbach pokaż odpowiedź i przejdź dalej
        </label>
        <p class="mt-1 pl-6 text-xs leading-snug text-zinc-500">
          Wyłączone = ćwiczy zadanie aż do skutku (bez limitu prób).
        </p>
      </div>
      <div>
        <label class="flex items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" checked={resultEnabled} onchange={toggleResult} class="accent-accent" />
          Limit wyniku
        </label>
        {#if resultEnabled && config.result}
          <div class="mt-4">
            <DualRange
              label="Wynik"
              min={0}
              max={200}
              valueMin={config.result.min}
              valueMax={config.result.max}
              onChange={(a, b) => {
                config.result!.min = a
                config.result!.max = b
              }}
            />
          </div>
        {/if}
      </div>

      {#if config.operations.includes('divide')}
        <label class="flex items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" bind:checked={config.divisionExact} class="accent-accent" />
          Dzielenie tylko bez reszty
        </label>
      {/if}
      {#if config.operations.includes('multiply')}
        <label class="flex items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" bind:checked={config.bothOrders} class="accent-accent" />
          Mnożenie także w odwrotnej kolejności (7×4 i 4×7)
        </label>
      {/if}
      {#if config.operations.some((o) => o === 'add' || o === 'subtract' || o === 'multiply')}
        <label class="flex items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" bind:checked={config.written} class="accent-accent" />
          Działania pisemne (kolumnowo, z linią i wynikiem)
        </label>
      {/if}
    </div>

    <!-- Sekcja: podgląd -->
    <div class="py-6">
      <div class="flex items-baseline justify-between">
        <span class="text-xs font-medium tracking-wider text-zinc-500">Przykłady</span>
        <span class="font-mono text-xs text-zinc-600">
          {config.operations.map((o) => OP_SYMBOL[o]).join(' · ')}
        </span>
      </div>
      <div class="mt-4 space-y-1.5">
        {#each preview as p, i (i)}
          <div class="flex items-baseline gap-3 font-mono text-lg text-accent">
            <span class="w-5 shrink-0 text-right text-xs text-zinc-600 tabular-nums">{i + 1}</span>
            <ProblemDisplay problem={p} mode="inline" size="sm" />
          </div>
        {/each}
      </div>
    </div>

    {#if config.left.min > config.left.max || config.right.min > config.right.max}
      <p class="text-sm text-amber-400">Zakres popsuł się (min większe od max) — popraw suwaki.</p>
    {/if}

    <!-- Sekcja: akcje -->
    <div class="flex flex-wrap gap-3 pt-6">
      {#if mode === 'train'}
        <button
          type="button"
          onclick={start}
          class="flex items-center gap-2 rounded-xl bg-accent-strong px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong/90"
        >
          <Play class="h-4 w-4" />
          {isEdit ? 'Zacznij trening (10)' : 'Zacznij trening'}
        </button>
        <button
          type="button"
          onclick={save}
          class="flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-medium transition-colors
            {saveState === 'saved'
              ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300'
              : saveState === 'error'
                ? 'border-red-400/50 bg-red-400/10 text-red-300'
                : 'border-zinc-700 bg-panel-soft text-zinc-200 hover:bg-edge'}"
        >
          <Save class="h-4 w-4" />
          {saveState === 'saved'
            ? 'Zapisano ✓'
            : saveState === 'error'
              ? 'Błąd zapisu'
              : isEdit
                ? 'Zapisz zmiany'
                : 'Zapisz zestaw'}
        </button>
        <button
          type="button"
          onclick={print}
          class="flex items-center gap-2 rounded-xl border border-zinc-700 bg-panel-soft px-5 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-edge"
        >
          <Printer class="h-4 w-4" />
          Drukuj kartkę
        </button>
      {:else}
        <button
          type="button"
          onclick={print}
          class="flex items-center gap-2 rounded-xl bg-accent-strong px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong/90"
        >
          <Printer class="h-4 w-4" />
          Pokaż kartkę do druku
        </button>
      {/if}
    </div>
    {#if saveState === 'error' && saveError}
      <p class="mt-2 break-words text-xs text-red-400">Nie udało się zapisać: {saveError}</p>
    {/if}
  </div>
</div>
