<script lang="ts">
  import { ChevronDown } from 'lucide-svelte'
  import { sessionsRepo, type SessionRecord } from '../storage'
  import { fetchCloudSessions } from '../supabase'
  import { auth } from '../auth.svelte'
  import { hiddenSlot, OP_SYMBOL } from '../domain'
  import SessionChart from './SessionChart.svelte'
  import ProblemDisplay from './ProblemDisplay.svelte'

  let records = $state<SessionRecord[]>([])
  let expandedId = $state<number | null>(null)

  $effect(() => {
    let cancelled = false
    if (auth.user) {
      // zalogowany: chmura + lokalne jeszcze niezsynchronizowane (clientId = bez duplikatów)
      void Promise.all([fetchCloudSessions(30), sessionsRepo.list(30)]).then(([cloud, local]) => {
        if (cancelled) return
        const cloudIds = new Set(cloud.map((r) => r.clientId).filter(Boolean) as string[])
        const unsynced = local.filter((r) => !r.clientId || !cloudIds.has(r.clientId))
        records = [...cloud, ...unsynced].sort((a, b) => b.date - a.date).slice(0, 30)
      })
    } else {
      void sessionsRepo.list(30).then((r) => {
        if (!cancelled) records = r
      })
    }
    return () => {
      cancelled = true
    }
  })

  const totals = $derived.by(() => {
    if (records.length === 0) return null
    const correct = records.reduce((a, r) => a + r.correct, 0)
    const total = records.reduce((a, r) => a + r.total, 0)
    return {
      sessions: records.length,
      accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
      totalTimeMs: records.reduce((a, r) => a + r.totalTimeMs, 0),
      best: records.reduce((a, r) => Math.min(a, r.bestTimeMs), Infinity),
    }
  })

  function fmt(ms: number): string {
    if (ms >= 1000) return `${(ms / 1000).toFixed(1)} s`
    return `${Math.round(ms)} ms`
  }

  function fmtTotal(ms: number): string {
    if (ms >= 60000) return `${(ms / 60000).toFixed(1)} min`
    return fmt(ms)
  }

  function fmtDate(ts: number): string {
    return new Date(ts).toLocaleString('pl-PL', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  function toggle(id?: number, index?: number) {
    const key = (id ?? index) ?? null
    expandedId = expandedId === key ? null : key
  }
</script>  {#if records.length === 0}
  <div class="rounded-2xl border border-dashed border-edge p-10 text-center">
    <p class="text-zinc-300">Brak sesji — zrób pierwszy trening, a wyniki pojawią się tutaj.</p>
    <p class="mt-1 text-sm text-zinc-500">
      {auth.user
        ? 'Sesje zapisują się w chmurze na Twoim koncie — dostępne na każdym urządzeniu.'
        : 'Sesje zapisują się lokalnie w przeglądarce (IndexedDB).'}
    </p>
  </div>
{:else}
  <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
    <div class="rounded-2xl border border-edge bg-panel p-4 text-center">
      <div class="font-mono text-2xl font-semibold text-zinc-100 tabular-nums">{totals!.sessions}</div>
      <div class="mt-1 text-xs font-medium tracking-wider text-zinc-500">Sesje</div>
    </div>
    <div class="rounded-2xl border border-edge bg-panel p-4 text-center">
      <div class="font-mono text-2xl font-semibold text-zinc-100 tabular-nums">{totals!.accuracy}%</div>
      <div class="mt-1 text-xs font-medium tracking-wider text-zinc-500">Średnia poprawność</div>
    </div>
    <div class="rounded-2xl border border-edge bg-panel p-4 text-center">
      <div class="font-mono text-2xl font-semibold text-zinc-100 tabular-nums">{fmt(totals!.best)}</div>
      <div class="mt-1 text-xs font-medium tracking-wider text-zinc-500">Najlepszy czas</div>
    </div>
    <div class="rounded-2xl border border-edge bg-panel p-4 text-center">
      <div class="font-mono text-2xl font-semibold text-zinc-100 tabular-nums">{fmtTotal(totals!.totalTimeMs)}</div>
      <div class="mt-1 text-xs font-medium tracking-wider text-zinc-500">Łączny czas</div>
    </div>
  </div>

  <div class="overflow-x-auto rounded-2xl border border-edge bg-panel">
    <table class="w-full text-left font-mono text-sm">
      <thead class="border-b border-edge bg-panel-soft text-xs tracking-wider text-zinc-500">
        <tr>
          <th class="px-4 py-3 font-medium">Data</th>
          <th class="px-4 py-3 font-medium">Zestaw</th>
          <th class="px-4 py-3 font-medium">Poprawność</th>
          <th class="px-4 py-3 font-medium">Śr. czas</th>
          <th class="px-4 py-3"><span class="sr-only">Szczegóły</span></th>
        </tr>
      </thead>
      <tbody class="divide-y divide-edge-soft">
        {#each records as r, i (r.clientId ?? r.id ?? i)}
          {@const isOpen = expandedId === (r.id ?? i)}
          {@const detail = r.results ?? []}
          <tr
            tabindex="0"
            class="cursor-pointer text-zinc-300 transition-colors hover:bg-panel-soft focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent/60"
            onclick={() => toggle(r.id, i)}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                toggle(r.id, i)
              }
            }}
            aria-expanded={isOpen}
          >
            <td class="whitespace-nowrap px-4 py-2.5 text-xs text-zinc-500 tabular-nums">{fmtDate(r.date)}</td>
            <td class="px-4 py-2.5 text-zinc-100">{r.setName}</td>
            <td class="px-4 py-2.5 tabular-nums">
              {r.correct}/{r.total}
              <span class="text-zinc-500">({Math.round((r.correct / r.total) * 100)}%)</span>
            </td>
            <td class="px-4 py-2.5 tabular-nums">{fmt(r.avgTimeMs)}</td>
            <td class="px-4 py-2.5">
              <ChevronDown
                class="h-4 w-4 text-zinc-500 transition-transform duration-200 {isOpen ? 'rotate-180' : ''}"
              />
            </td>
          </tr>
          {#if isOpen}
            <tr class="bg-canvas/40">
              <td colspan="5" class="px-4 pb-5 pt-2">
                <SessionChart results={detail} />
                {#if detail.length > 0}
                  <div class="mt-4 flex items-baseline justify-between">
                    <span class="text-xs font-medium tracking-wider text-zinc-500">
                      Każde zadanie
                    </span>
                    <span class="text-xs text-zinc-600 tabular-nums">{detail.length} zadań</span>
                  </div>
                  <ul class="mt-2 max-h-72 space-y-1 overflow-y-auto pr-1">
                    {#each detail as res, j (j)}
                      <li
                        class="flex items-center gap-3 bg-panel px-3 py-1.5
                          {res.correct ? 'border-l-2 border-emerald-500/70' : 'border-l-2 border-red-500/70'}"
                      >
                        <span class="w-6 shrink-0 text-right text-xs text-zinc-600 tabular-nums">{j + 1}.</span>
                        <span class="shrink-0 text-zinc-200">
                          <ProblemDisplay
                            problem={res.problem}
                            mode="inline"
                            size="sm"
                            showAnswer={hiddenSlot(res.problem) !== 'answer'}
                          />
                        </span>
                        <span class="ml-auto shrink-0 text-right">
                          <span class="text-xs text-zinc-400 tabular-nums">{fmt(res.timeMs)}</span>
                          {#if res.attempts > 1}
                            <span class="ml-2 text-[11px] text-zinc-600">({res.attempts} próby)</span>
                          {/if}
                        </span>
                        {#if res.guesses.length > 1 || !res.correct}
                          <span class="shrink-0 text-[11px] text-zinc-500 tabular-nums">
                            {res.guesses.join(', ')}
                          </span>
                        {/if}
                        <span class="w-4 shrink-0 text-center text-sm">
                          {res.correct ? '✓' : '✗'}
                        </span>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  </div>
{/if}
