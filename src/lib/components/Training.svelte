<script lang="ts">
  import { onDestroy } from 'svelte'
  import { fade } from 'svelte/transition'
  import { X } from 'lucide-svelte'
  import { REVEAL_MS, type Session } from '../session.svelte'
  import ProblemDisplay from './ProblemDisplay.svelte'

  let {
    session,
    onFinished,
    onQuit,
    written = false,
  }: {
    session: Session
    onFinished: () => void
    onQuit: () => void
    written?: boolean
  } = $props()

  let input = $state('')
  let feedback = $state<'ok' | 'bad' | null>(null)
  let shaking = $state(false)
  let armed = $state(false)
  let inputEl = $state<HTMLInputElement | null>(null)
  let shakeRaf = 0
  let feedbackTimer: ReturnType<typeof setTimeout> | null = null
  let revealTimer: ReturnType<typeof setTimeout> | null = null
  let armTimer: ReturnType<typeof setTimeout> | null = null

  $effect(() => {
    if (!session.revealed) inputEl?.focus()
  })

  // Wymuś zgodność DOM ze stanem: Svelte 5 przy `value={input}` + oninput nie
  // aktualizuje DOM, gdy stan wróci do ostatniej wyrenderowanej wartości ('' → '').
  // Bez tego po auto-zatwierdzeniu stara cyfra zostaje w polu.
  $effect(() => {
    if (inputEl && inputEl.value !== input) inputEl.value = input
  })

  $effect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestQuit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  onDestroy(() => {
    if (feedbackTimer) clearTimeout(feedbackTimer)
    if (revealTimer) clearTimeout(revealTimer)
    if (armTimer) clearTimeout(armTimer)
    cancelAnimationFrame(shakeRaf)
  })

  function onInput(e: Event) {
    disarm()
    const el = e.currentTarget as HTMLInputElement
    input = el.value.replace(/\D/g, '')
    // auto-zatwierdzenie: po wpisaniu tylu cyfr, ile ma poprawna odpowiedź
    if (session.current && input.length >= String(session.current.answer).length) {
      submit()
    }
  }

  function flash(kind: 'ok' | 'bad') {
    feedback = kind
    if (feedbackTimer) clearTimeout(feedbackTimer)
    feedbackTimer = setTimeout(() => (feedback = null), 350)
    if (kind === 'bad') {
      // restart animacji: zdejmij klasę, dodaj ponownie w następnej klatce
      shaking = false
      cancelAnimationFrame(shakeRaf)
      shakeRaf = requestAnimationFrame(() => (shaking = true))
    }
  }

  function submit() {
    if (session.revealed || input === '') return
    // czysty start — flash('bad') sam restartuje shake dla złych odpowiedzi,
    // a dla next/revealed/finished nie chcemy go przenosić na kolejne zadanie
    shaking = false
    const res = session.submit(input)
    input = ''
    if (inputEl) inputEl.value = ''
    if (res === 'wrong') {
      flash('bad')
    } else if (res === 'revealed') {
      revealTimer = setTimeout(() => {
        if (session.continueAfterReveal() === 'finished') onFinished()
      }, REVEAL_MS)
    } else if (res === 'next') {
      flash('ok')
    } else if (res === 'finished') {
      onFinished()
    }
  }

  function requestQuit() {
    if (armed) {
      onQuit()
      return
    }
    armed = true
    armTimer = setTimeout(() => (armed = false), 2500)
  }

  function disarm() {
    armed = false
    if (armTimer) {
      clearTimeout(armTimer)
      armTimer = null
    }
  }
</script>

<div class="flex min-h-svh flex-col bg-canvas">
  <div class="px-6 pt-6">
    <div class="flex items-center justify-between">
      <div class="text-sm font-medium text-zinc-500 tabular-nums">
        {session.index + 1} / {session.length}
      </div>
      <button
        type="button"
        onclick={requestQuit}
        aria-label="Zakończ sesję"
        title="Zakończ (Esc)"
        class="flex items-center gap-1.5 rounded-full border transition-colors
          {armed
            ? 'border-amber-400/70 bg-amber-400/10 px-3 text-sm font-medium text-amber-300'
            : 'h-9 w-9 justify-center border-zinc-800 bg-zinc-900/60 text-zinc-500 hover:border-zinc-600 hover:bg-zinc-800 hover:text-zinc-200'}"
      >
        {#if armed}
          Wyjść?
        {:else}
          <X class="h-4 w-4" />
        {/if}
      </button>
    </div>
    <div class="mt-3 h-1 w-full overflow-hidden rounded-full bg-zinc-800">        <div
          class="h-full rounded-full bg-accent/80 transition-all duration-300"
          style="width: {Math.round((session.index / session.length) * 100)}%"
        ></div>
    </div>
  </div>

  <main
    class="flex flex-1 flex-col items-center justify-center gap-8 px-6 pb-20"
    style="background: radial-gradient(ellipse 70% 55% at 50% 42%, rgba(120, 134, 173, 0.07), transparent)"
  >
    {#if session.current}
      {#key session.current}
        <div in:fade={{ duration: 140 }} class="flex min-h-[6rem] items-center justify-center text-zinc-100">
          <!-- shake na wewnętrznym elemencie — bez konfliktu z in:fade -->
          <div class={shaking ? 'animate-shake' : ''}>
            <ProblemDisplay
              problem={session.current}
              mode={written ? 'written' : 'inline'}
              showAnswer={session.revealed}
            />
          </div>
        </div>
      {/key}
    {/if}

    <div class="flex flex-col items-center gap-3">
      {#if session.revealed}
        <p class="text-sm text-zinc-500">Następne zadanie za chwilę…</p>
        <div aria-hidden="true" class="h-14"></div>
      {:else}
        <input
          bind:this={inputEl}
          type="text"
          inputmode="numeric"
          autocomplete="off"
          spellcheck="false"
          value={input}
          oninput={onInput}
          onkeydown={(e) => e.key === 'Enter' && submit()}
          class="no-focus-ring w-64 rounded-none border-2 border-dashed bg-panel px-4 py-4 text-center text-5xl font-medium text-zinc-100 caret-accent transition-colors duration-200 tabular-nums
            {shaking ? 'animate-shake' : ''}
            {feedback === 'ok'
              ? 'border-emerald-400'
              : feedback === 'bad'
                ? 'border-red-400/70'
                : 'border-accent/60 focus:border-accent'}"
          onanimationend={() => (shaking = false)}
          aria-label="Twoja odpowiedź"
        />
      {/if}
    </div>
  </main>
</div>
