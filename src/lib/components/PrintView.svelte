<script lang="ts">
  import { onMount } from 'svelte'
  import { hiddenSlot, makeSpace, problemKey, type Problem, type ProblemSpaceConfig } from '../domain'
  import ProblemDisplay from './ProblemDisplay.svelte'

  let { config, count, onBack }: {
    config: ProblemSpaceConfig
    count: number
    onBack: () => void
  } = $props()

  const problems = $derived.by(() => {
    const space = makeSpace(config)
    const out: Problem[] = []
    let lastKey = ''
    for (let i = 0; i < count; i++) {
      let p = space.generate()
      let guard = 0
      while (problemKey(p) === lastKey && guard < 20) {
        p = space.generate()
        guard++
      }
      out.push(p)
      lastKey = problemKey(p)
    }
    return out
  })

  onMount(() => {
    const t = setTimeout(() => window.print(), 300)
    return () => clearTimeout(t)
  })

  $effect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
</script>

<div class="min-h-svh bg-white px-8 py-6 text-black">
  <div class="no-print mb-4 flex items-center justify-between">
    <button
      type="button"
      onclick={onBack}
      class="rounded-xl border border-zinc-300 px-4 py-2 text-sm text-zinc-600 transition-colors hover:bg-zinc-100"
    >
      ← Wróć
    </button>
    <button
      type="button"
      onclick={() => window.print()}
      class="rounded-xl bg-accent-strong px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-strong/90"
    >
      Drukuj (Ctrl+P)
    </button>
  </div>

  <header class="mb-4 border-b-2 border-black pb-2">
    <h1 class="text-lg font-bold">Zestaw: {config.name}</h1>
    <p class="mt-0.5 text-xs text-zinc-600">
      Data: {new Date().toLocaleDateString('pl-PL')} · {count} działań
    </p>
  </header>

  {#if config.written}
    <!-- działania pisemne — kolumnowo, bez numerków, z miejscem na wynik -->
    <div class="grid grid-cols-2 gap-x-10 gap-y-8 md:grid-cols-3">
      {#each problems as p, i (i)}
        <div class="flex justify-end">
          <ProblemDisplay problem={p} mode="written" showAnswer={false} size="sm" answerGuide />
        </div>
      {/each}
    </div>
  {:else}
    <div class="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-3">
      {#each problems as p, i (i)}
        <div class="flex items-baseline gap-2 font-mono text-lg">
          <span><ProblemDisplay problem={p} mode="inline" size="sm" /></span>
          <!-- kreska na odpowiedź tylko przy klasycznym zadaniu; przy luce
               blank siedzi w środku równania -->
          {#if hiddenSlot(p) === 'answer'}
            <span class="inline-block w-14 border-b-2 border-black">&nbsp;</span>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</div>
