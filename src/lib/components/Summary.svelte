<script lang="ts">
  import { hiddenSlot, OP_SYMBOL, resultOf, type ProblemSpace } from '../domain'
  import type { ProblemResult, SessionStats } from '../session.svelte'
  import ProblemDisplay from './ProblemDisplay.svelte'
  import { House, RotateCcw } from 'lucide-svelte'

  let {
    stats,
    results,
    space,
    length,
    onAgain,
    onHome,
  }: {
    stats: SessionStats
    results: ProblemResult[]
    space: ProblemSpace
    length: number
    onAgain: () => void
    onHome: () => void
  } = $props()

  function fmt(ms: number): string {
    if (ms >= 1000) return `${(ms / 1000).toFixed(1)} s`
    return `${Math.round(ms)} ms`
  }

  const accuracy = $derived(Math.round((stats.correct / stats.total) * 100))
  const firstTryPct = $derived(Math.round((stats.firstTry / stats.total) * 100))
  const timeOrDash = (ms: number) => (ms > 0 ? fmt(ms) : '—')

  const statsList = $derived([
    { label: 'Średni czas', value: timeOrDash(stats.avgTimeMs) },
    { label: 'Najlepszy czas', value: timeOrDash(stats.bestTimeMs) },
    { label: 'Łączny czas', value: fmt(stats.totalTimeMs) },
    { label: 'Pierwsza próba', value: `${stats.firstTry} / ${stats.total} (${firstTryPct}%)` },
    { label: 'Błędne próby', value: String(stats.wrongAttempts) },
  ])

  const attemptsLabel = (n: number) => (n === 1 ? '1 próba' : `${n} próby`)
</script>

<div class="flex min-h-svh flex-col bg-canvas px-6 py-10">
  <p class="mx-auto text-xs font-medium tracking-widest text-zinc-500">Koniec sesji</p>
  <h1 class="font-heading mx-auto mt-2 text-4xl font-semibold tracking-tight text-zinc-100">Gotowe</h1>
  <p class="mx-auto mt-2 text-zinc-400">{space.name} · {length} zadań</p>

  <div class="mx-auto mt-6 grid w-full max-w-5xl gap-6 lg:grid-cols-[1fr_1.2fr]">
    <!-- Lewa kolumna: główne statystyki -->
    <div class="space-y-4">
      <div class="rounded-2xl border border-edge bg-panel p-8 text-center">
        <div class="font-mono text-6xl font-semibold text-zinc-100 tabular-nums">{accuracy}%</div>
        <div class="mt-2 text-xs font-medium tracking-wider text-zinc-500">Poprawność</div>
      </div>
      <div class="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {#each statsList as stat (stat.label)}
          <div class="rounded-2xl border border-edge bg-panel p-4 text-center">
            <div class="font-mono text-xl font-semibold text-zinc-100 tabular-nums">{stat.value}</div>
            <div class="mt-1 text-xs font-medium tracking-wider text-zinc-500">{stat.label}</div>
          </div>
        {/each}
      </div>

      {#if stats.perOp.length > 1}
        <div class="rounded-2xl border border-edge bg-panel p-5">
          <h2 class="font-heading text-sm font-medium tracking-wider text-zinc-500">Wg działań</h2>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            {#each stats.perOp as op (op.op)}
              <div class="rounded-xl bg-canvas/60 px-4 py-3">
                <div class="flex items-baseline justify-between">
                  <span class="font-mono text-2xl text-zinc-200">{OP_SYMBOL[op.op]}</span>
                  <span class="text-sm text-zinc-400 tabular-nums">
                    {Math.round((op.correct / op.count) * 100)}%
                  </span>
                </div>
                <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-edge">
                  <div
                    class="h-full rounded-full bg-accent/80"
                    style="width: {Math.round((op.correct / op.count) * 100)}%"
                  ></div>
                </div>
                <div class="mt-1.5 text-xs text-zinc-500 tabular-nums">
                  {op.correct}/{op.count} poprawnych · śr. {timeOrDash(op.avgTimeMs)}
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      {#if stats.wrongProblems.length > 0}
        <div class="rounded-2xl border border-edge bg-panel p-5">
          <h2 class="font-heading text-sm font-medium tracking-wider text-zinc-500">Do powtórki</h2>
          <ul class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {#each stats.wrongProblems as r (r.problem)}
              <li class="flex items-baseline justify-between gap-3 rounded-xl bg-canvas/60 px-4 py-2.5">
                <span class="font-mono text-lg text-zinc-300 tabular-nums">
                  {r.problem.left} {OP_SYMBOL[r.problem.op]} {r.problem.right}
                </span>
                <!-- pełny wynik działania — przy luce w działaniu answer trzyma
                     wartość luki, nie wynik, więc pokazujemy resultOf -->
                <span class="font-mono text-lg font-medium text-zinc-100 tabular-nums"
                  >= {resultOf(r.problem)}</span
                >
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </div>

    <!-- Prawa kolumna: czasy i próby każdego zadania -->
    <div class="rounded-2xl border border-edge bg-panel p-5">
      <div class="flex items-center justify-between">
        <h2 class="font-heading text-sm font-medium tracking-wider text-zinc-500">Każde zadanie</h2>
        <span class="text-xs text-zinc-600 tabular-nums">{results.length} zadań</span>
      </div>
      <ul class="mt-3 max-h-[70vh] space-y-2 overflow-y-auto pr-1">
        {#each results as r, i (i)}
          <li
            class="bg-canvas/60 px-4 py-3
              {r.correct ? 'border-l-2 border-emerald-500/70' : 'border-l-2 border-red-500/70'}"
          >
            <div class="flex items-center justify-between gap-3">
              <div class="flex min-w-0 items-center gap-3">
                <span class="w-6 shrink-0 text-right text-xs text-zinc-600 tabular-nums">{i + 1}.</span>
                <span class="shrink-0 text-zinc-200">
                  <ProblemDisplay
                    problem={r.problem}
                    mode="inline"
                    size="sm"
                    showAnswer={hiddenSlot(r.problem) !== 'answer'}
                  />
                </span>
              </div>
              <div class="shrink-0 text-right">
                <div class="text-sm font-medium text-zinc-100 tabular-nums">{fmt(r.timeMs)}</div>
                <div class="text-xs text-zinc-500">{attemptsLabel(r.attempts)}</div>
              </div>
            </div>
            {#if r.guesses.length > 0}
              <div class="mt-1.5 flex flex-wrap items-baseline gap-1 pl-9 text-xs">
                <span class="text-zinc-600">wpisała:</span>
                {#each r.guesses as g, gi (gi)}
                  {@const last = gi === r.guesses.length - 1}
                  <span
                    class="font-mono tabular-nums {last && r.correct
                      ? 'font-medium text-emerald-400'
                      : last && !r.correct
                        ? 'text-red-400'
                        : 'text-zinc-400'}"
                  >
                    {g}{gi < r.guesses.length - 1 ? ',' : ''}
                  </span>
                {/each}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  </div>

  <div class="mx-auto mt-8 flex w-full max-w-sm flex-col gap-3">
    <button
      type="button"
      onclick={onAgain}
      class="flex items-center justify-center gap-2 rounded-2xl bg-accent-strong py-3.5 text-lg font-semibold text-white transition-colors hover:bg-accent-strong/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <RotateCcw class="h-5 w-5" />
      Jeszcze raz
    </button>
    <button
      type="button"
      onclick={onHome}
      class="flex items-center justify-center gap-2 rounded-2xl border border-edge bg-panel-soft py-3.5 text-base font-medium text-zinc-300 transition-colors hover:bg-edge"
    >
      <House class="h-4 w-4" />
      Inne zestawy
    </button>
  </div>
</div>
