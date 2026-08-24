<script lang="ts">
  import { OP_SYMBOL, type ProblemSpaceConfig } from '../domain'
  import CreatorForm from './CreatorForm.svelte'
  import { Printer } from 'lucide-svelte'

  let { saved, onPrint }: {
    saved: ProblemSpaceConfig[]
    onPrint: (config: ProblemSpaceConfig, count: number) => void
  } = $props()

  const LENGTHS = [10, 20, 30, 50]
  let count = $state(20)
  let countCustom = $state(false)
  let countCustomValue = $state(50)

  function pick(n: number) {
    countCustom = false
    count = n
  }
  function pickCustom() {
    countCustom = true
    count = countCustomValue
  }

  function label(c: ProblemSpaceConfig): string {
    const ops = c.operations.map((o) => OP_SYMBOL[o]).join(' ')
    const missing =
      c.missing === 'operands' ? ' · luka' : c.missing === 'mix' ? ' · luka-mix' : ''
    return `${ops} · ${c.left.min}–${c.left.max} · ${c.right.min}–${c.right.max}${missing}`
  }
</script>

<section>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 class="text-sm font-medium tracking-wider text-zinc-500">Wybierz zestaw do wydruku</h2>
      <p class="mt-1 text-sm text-zinc-500">
        Kartka z działaniami — wydrukuj albo zapisz jako PDF (Ctrl+P).
      </p>
    </div>
    <div class="flex items-center gap-2">
      <span class="text-sm text-zinc-500">Zadań:</span>
      {#each LENGTHS as n (n)}
        <button
          type="button"
          onclick={() => pick(n)}
          aria-pressed={count === n && !countCustom}
          class="h-8 min-w-8 rounded-full px-2.5 text-sm font-medium transition-colors
            {count === n && !countCustom
              ? 'bg-accent-strong text-white'
              : 'bg-panel-soft text-zinc-300 hover:bg-edge'}"
        >
          {n}
        </button>
      {/each}
      <button
        type="button"
        onclick={pickCustom}
        aria-pressed={countCustom}
        class="h-8 rounded-full px-2.5 text-sm font-medium transition-colors            {countCustom ? 'bg-accent-strong text-white' : 'bg-panel-soft text-zinc-300 hover:bg-edge'}"
      >
        custom
      </button>
      {#if countCustom}
        <input
          type="number"
          min="1"
          max="100"
          value={countCustomValue}
          oninput={(e) => {
            const v = Number((e.currentTarget as HTMLInputElement).value)
            countCustomValue = Math.max(1, Math.min(100, Number.isFinite(v) ? v : 50))
            count = countCustomValue
          }}
          class="h-8 w-20 rounded-xl border border-accent/60 bg-panel px-2 text-center text-sm text-zinc-100 outline-none tabular-nums"
          aria-label="Własna liczba zadań na kartce"
        />
      {/if}
    </div>
  </div>
  {#if saved.length === 0}
    <div class="mt-3 rounded-2xl border border-dashed border-edge p-8 text-center">
      <p class="text-sm text-zinc-500">
        Brak zestawów do wydruku — najpierw zapisz zestaw w zakładce „Zestawy".
      </p>
    </div>
  {:else}
    <ul class="mt-3 grid gap-2 sm:grid-cols-2">
      {#each saved as set, i (i)}
        <li
          class="flex items-center justify-between gap-3 rounded-2xl border border-edge bg-panel px-4 py-3"
        >
          <div class="min-w-0">
            <div class="truncate font-semibold text-zinc-100">{set.name}</div>
            <div class="truncate text-xs text-zinc-400">{label(set)}</div>
          </div>
          <button
            type="button"
            onclick={() => onPrint(set, count)}
            class="flex shrink-0 items-center gap-1.5 rounded-xl bg-accent-strong px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-strong/90"
          >
            <Printer class="h-4 w-4" />
            Drukuj
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<section class="mt-8">
  <CreatorForm mode="print" {onPrint} />
</section>
