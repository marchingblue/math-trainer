<script lang="ts">
  import type { SessionProblemRecord } from '../storage'

  let { results }: { results: SessionProblemRecord[] } = $props()

  const W = 640
  const H = 180
  const PAD_LEFT = 52
  const PAD_RIGHT = 12
  const PAD_TOP = 16
  const PAD_BOTTOM = 8
  const PLOT_W = W - PAD_LEFT - PAD_RIGHT
  const PLOT_H = H - PAD_TOP - PAD_BOTTOM

  const maxTime = $derived(Math.max(1, ...results.map((r) => r.timeMs)))
  const avgTime = $derived(
    results.length > 0 ? results.reduce((a, r) => a + r.timeMs, 0) / results.length : 0
  )

  const points = $derived.by(() => {
    const n = Math.max(1, results.length - 1)
    return results.map((r, i) => {
      const x = PAD_LEFT + (i / n) * PLOT_W
      const y = H - PAD_BOTTOM - (r.timeMs / maxTime) * PLOT_H
      return { x, y, correct: r.correct, timeMs: r.timeMs }
    })
  })

  const linePath = $derived(points.map((p) => `${p.x},${p.y}`).join(' '))
  const avgY = $derived(H - PAD_BOTTOM - (avgTime / maxTime) * PLOT_H)

  // etykiety osi czasu — przyjmujemy 4 przedziały (0, 25%, 50%, 75%, 100% max)
  const yTicks = $derived([0, 0.25, 0.5, 0.75, 1].map((t) => ({
    y: H - PAD_BOTTOM - t * PLOT_H,
    label: fmt(maxTime * t),
  })))

  function fmt(ms: number): string {
    if (ms >= 1000) return `${(ms / 1000).toFixed(1)} s`
    return `${Math.round(ms)} ms`
  }
</script>

{#if results.length === 0}
  <p class="py-6 text-center text-sm text-zinc-600">
    Brak szczegółów dla tej sesji (zapisanej przed tą aktualizacją).
  </p>
{:else}
  <div>
    <div class="flex items-baseline justify-between">
      <span class="text-xs font-medium tracking-wider text-zinc-500">Gładkość sesji</span>
      <span class="font-mono text-xs text-zinc-500 tabular-nums">śr. {fmt(avgTime)}</span>
    </div>
    <svg
      viewBox="0 0 {W} {H}"
      class="mt-2 h-auto w-full"
      role="img"
      aria-label="Wykres czasu na każde zadanie"
    >
      <!-- oś czasu po lewej + etykiety -->
      {#each yTicks as t (t.label)}
        <line
          x1={PAD_LEFT}
          x2={W - PAD_RIGHT}
          y1={t.y}
          y2={t.y}
          class="stroke-edge-soft"
          stroke-width="1"
        />
        <text
          x={PAD_LEFT - 8}
          y={t.y + 3}
          text-anchor="end"
          class="fill-zinc-500"
          font-size="10"
        >
          {t.label}
        </text>
      {/each}
      <!-- linia osi -->
      <line
        x1={PAD_LEFT}
        x2={PAD_LEFT}
        y1={PAD_TOP - 4}
        y2={H - PAD_BOTTOM}
        class="stroke-edge"
        stroke-width="1"
      />
      <!-- linia średniej -->
      <line
        x1={PAD_LEFT}
        x2={W - PAD_RIGHT}
        y1={avgY}
        y2={avgY}
        stroke="#8b9cc9"
        stroke-width="1.5"
        stroke-dasharray="6 5"
      />
      <!-- ścieżka czasu -->
      {#if points.length > 1}
        <polyline
          points={linePath}
          fill="none"
          stroke="#8b9cc9"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      {/if}
      <!-- punkty: zielony = dobrze, czerwony = źle -->
      {#each points as p, i (i)}
        <circle
          cx={p.x}
          cy={p.y}
          r={p.correct ? 4.5 : 5}
          fill={p.correct ? '#34d399' : '#f87171'}
          stroke="#13151b"
          stroke-width="1.5"
        >
          <title>Zadanie {i + 1}: {fmt(p.timeMs)} {p.correct ? '(poprawne)' : '(błąd)'}</title>
        </circle>
      {/each}
    </svg>
    <div class="mt-1.5 flex items-center gap-4 font-mono text-[11px] text-zinc-500">
      <span class="flex items-center gap-1.5">
        <span class="h-2 w-2 rounded-full bg-emerald-400"></span> poprawnie
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-2 w-2 rounded-full bg-red-400"></span> błędnie
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-0 w-4 border-t border-dashed border-accent"></span> średnia
      </span>
    </div>
  </div>
{/if}
