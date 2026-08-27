<script lang="ts">
  import { OP_SYMBOL, type ProblemSpaceConfig } from '../domain'
  import { setsRepo, type SavedSet } from '../storage'
  import CreatorForm from './CreatorForm.svelte'
  import Progress from './Progress.svelte'
  import Worksheets from './Worksheets.svelte'
  import { BarChart3, FileText, Layers, LogIn, LogOut, Pencil, Play, Printer, Trash2 } from 'lucide-svelte'
  import { auth, logout } from '../auth.svelte'
  import { navigate, route, type TabRoute } from '../router.svelte'
  import AuthModal from './AuthModal.svelte'

  let { onStart, onPrint }: {
    onStart: (config: ProblemSpaceConfig, length: number) => void
    onPrint: (config: ProblemSpaceConfig, count: number) => void
  } = $props()

  const TABS: { id: TabRoute; label: string; icon: typeof Layers }[] = [
    { id: 'sets', label: 'Zestawy', icon: Layers },
    { id: 'progress', label: 'Postępy', icon: BarChart3 },
    { id: 'worksheets', label: 'Worksheety', icon: FileText },
  ]

  const LENGTHS = [5, 10, 15, 20, 30, 50]

  // Zakładka żyje w URL-u (#/zestawy, #/postepy, #/worksheety) — da się
  // linkować, a back/forward przeglądarki przełącza widoki.
  const tab = $derived(route.tab)
  let saved = $state<SavedSet[]>([]) // list() zwraca pełne SavedSet (id + createdAt)
  let editing = $state<SavedSet | null>(null)

  // Liczba zadań do uruchomienia zapisanego zestawu — chipsy + „custom".
  let startLength = $state(10)
  let lenCustom = $state(false)
  let lenCustomValue = $state(50)
  let authOpen = $state(false)

  const userInitial = $derived(((auth.user?.email ?? '?')[0] ?? '?').toUpperCase())

  const tabIndex = $derived(TABS.findIndex((t) => t.id === tab))

  // Zakładka ślizga się i dopasowuje do szerokości tekstu — mierzymy aktywny przycisk.
  let navRef = $state<HTMLElement | null>(null)
  let tabRefs = $state<(HTMLButtonElement | null)[]>([])
  let pill = $state({ left: 0, width: 0 })

  function measurePill() {
    const btn = tabRefs[tabIndex]
    if (!btn) return
    // offsetLeft/offsetWidth względem najbliższego pozycjonowanego rodzica (relative flex)
    // — pomiar przez getBoundingClientRect w stosunku do nav byłby przesunięty o border+padding.
    pill = { left: btn.offsetLeft, width: btn.offsetWidth }
  }

  $effect(() => {
    measurePill()
  })

  $effect(() => {
    if (!navRef) return
    const ro = new ResizeObserver(measurePill)
    ro.observe(navRef)
    // po załadowaniu fontów szerokości się zmieniają
    document.fonts?.ready.then(() => measurePill())
    window.addEventListener('resize', measurePill)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measurePill)
    }
  })

  $effect(() => {
    let cancelled = false
    setsRepo.list().then((s) => {
      if (!cancelled) saved = s
    })
    return () => {
      cancelled = true
    }
  })

  function reloadSets() {
    setsRepo.list().then((s) => (saved = s))
  }

  async function removeSet(config: ProblemSpaceConfig) {
    if (config.id) await setsRepo.remove(config.id)
    if (editing?.id === config.id) editing = null
    reloadSets()
  }

  function startEditing(set: SavedSet) {
    editing = set
    navigate('sets')
  }

  function pickLength(n: number) {
    lenCustom = false
    startLength = n
  }
  function pickCustomLen() {
    lenCustom = true
    startLength = lenCustomValue
  }

  function setOpsLabel(c: ProblemSpaceConfig): string {
    const ops = c.operations.map((o) => OP_SYMBOL[o]).join(' ')
    const missing =
      c.missing === 'operands' ? ' · luka' : c.missing === 'mix' ? ' · luka-mix' : ''
    return `${ops}  ·  ${c.left.min}–${c.left.max}  ·  ${c.right.min}–${c.right.max}${missing}`
  }
</script>

<div class="min-h-svh bg-canvas px-6 pb-12 pt-6">
  <header class="mx-auto max-w-4xl">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="font-heading text-2xl font-semibold tracking-tight text-zinc-100">Rachunki</h1>
      <div class="flex flex-wrap items-center gap-3">
        <!-- ślizgający się wskaźnik dopasowany do szerokości tekstu -->
        <nav bind:this={navRef} class="inline-block rounded-full border border-edge bg-panel p-1">
          <div class="relative flex">
            <div
              class="pointer-events-none absolute inset-y-0 rounded-full bg-accent-strong shadow-[0_0_16px_rgba(93,107,140,0.35)] transition-[left,width] duration-300 ease-out"
              style="left: {pill.left}px; width: {pill.width}px"
            ></div>
            {#each TABS as t, i (t.id)}
              <button
                bind:this={tabRefs[i]}
                type="button"
                onclick={() => navigate(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                class="relative z-10 flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium transition-colors duration-200
                  {tab === t.id ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'}"
              >
                <t.icon class="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            {/each}
          </div>
        </nav>
        {#if !auth.initialized}
          <!-- sesja jeszcze nie przywrócona — puste pole, żeby nie mignął przycisk „Zaloguj" -->
          <span class="h-9 w-24" aria-hidden="true"></span>
        {:else if auth.user}
          <div class="flex items-center gap-2 rounded-full border border-edge bg-panel py-1 pl-1 pr-1.5">
            <span
              class="flex h-7 w-7 items-center justify-center rounded-full bg-accent-strong text-xs font-semibold text-white"
              title={auth.user.email ?? undefined}
            >
              {userInitial}
            </span>
            <span class="max-w-28 truncate text-sm text-zinc-300">{auth.user.email}</span>
            <button
              type="button"
              aria-label="Wyloguj"
              title="Wyloguj się"
              onclick={logout}
              class="flex h-6 w-6 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-panel-soft hover:text-zinc-200"
            >
              <LogOut class="h-3.5 w-3.5" />
            </button>
          </div>
        {:else}
          <button
            type="button"
            onclick={() => (authOpen = true)}
            class="flex items-center gap-1.5 rounded-full border border-edge bg-panel px-3 py-1.5 text-sm text-zinc-300 transition-colors hover:bg-panel-soft hover:text-zinc-100"
          >
            <LogIn class="h-3.5 w-3.5" />
            Zaloguj
          </button>
        {/if}
      </div>
    </div>
  </header>

  <main class="mx-auto mt-6 max-w-4xl space-y-6">
    {#if tab === 'sets'}
      <section>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-heading text-sm font-medium tracking-wider text-zinc-500">Twoje zestawy</h2>
          <div class="flex items-center gap-2">
            <span class="text-sm text-zinc-500">Zadań:</span>
            {#each LENGTHS as n (n)}
              <button
                type="button"
                onclick={() => pickLength(n)}
                aria-pressed={startLength === n && !lenCustom}
                class="h-8 min-w-8 rounded-full px-2.5 text-sm font-medium transition-colors
                  {startLength === n && !lenCustom
                    ? 'bg-accent-strong text-white'
                    : 'bg-panel-soft text-zinc-300 hover:bg-edge'}"
              >
                {n}
              </button>
            {/each}
            <button
              type="button"
              onclick={pickCustomLen}
              aria-pressed={lenCustom}
              class="h-8 rounded-full px-2.5 text-sm font-medium transition-colors
                {lenCustom ? 'bg-accent-strong text-white' : 'bg-panel-soft text-zinc-300 hover:bg-edge'}"
            >
              custom
            </button>
            {#if lenCustom}
              <input
                type="number"
                min="1"
                max="100"
                value={lenCustomValue}
                oninput={(e) => {
                  const v = Number((e.currentTarget as HTMLInputElement).value)
                  lenCustomValue = Math.max(1, Math.min(100, Number.isFinite(v) ? v : 50))
                  startLength = lenCustomValue
                }}
                class="h-8 w-20 rounded-xl border border-accent/60 bg-panel px-2 text-center text-sm text-zinc-100 outline-none tabular-nums"
                aria-label="Własna liczba zadań"
              />
            {/if}
          </div>
        </div>
        {#if saved.length === 0}
          <div class="mt-3 rounded-2xl border border-dashed border-edge p-10 text-center">
            <p class="text-sm text-zinc-400">Nie masz jeszcze żadnego zestawu.</p>
            <p class="mt-1 text-sm text-zinc-600">
              Stwórz pierwszy poniżej i zapisz — pojawi się tutaj.
            </p>
          </div>
        {:else}
          <ul class="mt-3 space-y-2">
            {#each saved as set (set.id)}
              <li
                class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-edge bg-panel px-4 py-3 transition-colors hover:border-edge-soft"
              >
                <div>
                  <div class="font-semibold text-zinc-100">{set.name}</div>
                  <div class="text-xs text-zinc-500">{setOpsLabel(set)}</div>
                </div>
                <div class="flex gap-2">
                  <button
                    type="button"
                    onclick={() => onStart(set, startLength)}
                    aria-label="Start treningu"
                    title="Start treningu"
                    class="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-strong text-white transition-colors hover:bg-accent-strong/90"
                  >
                    <Play class="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onclick={() => startEditing(set)}
                    aria-label="Edytuj zestaw"
                    title="Edytuj zestaw"
                    class="flex h-9 w-9 items-center justify-center rounded-xl border border-edge bg-panel-soft text-zinc-300 transition-colors hover:bg-edge"
                  >
                    <Pencil class="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onclick={() => onPrint(set, startLength)}
                    aria-label="Drukuj kartkę"
                    title="Drukuj kartkę"
                    class="flex h-9 w-9 items-center justify-center rounded-xl border border-edge bg-panel-soft text-zinc-300 transition-colors hover:bg-edge"
                  >
                    <Printer class="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onclick={() => removeSet(set)}
                    aria-label="Usuń zestaw"
                    title="Usuń zestaw"
                    class="flex h-9 w-9 items-center justify-center rounded-xl border border-edge bg-panel-soft text-zinc-400 transition-colors hover:border-red-400/40 hover:text-red-300"
                  >
                    <Trash2 class="h-4 w-4" />
                  </button>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <section>
        <CreatorForm
          mode="train"
          initial={editing}
          {onStart}
          {onPrint}
          onSave={() => {
            reloadSets()
            editing = null
          }}
          onCancel={() => (editing = null)}
        />
      </section>
    {:else if tab === 'progress'}
      <Progress />
    {:else}
      <Worksheets saved={saved} {onPrint} />
    {/if}
  </main>

  <AuthModal open={authOpen} onClose={() => (authOpen = false)} />
</div>
