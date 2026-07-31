<script lang="ts">
  import { fade } from 'svelte/transition'
  import Home from './lib/components/Home.svelte'
  import Training from './lib/components/Training.svelte'
  import Summary from './lib/components/Summary.svelte'
  import PrintView from './lib/components/PrintView.svelte'
  import { Session, computeStats, type SessionStats } from './lib/session.svelte'
  import { makeSpace, type ProblemSpaceConfig, type ProblemSpace } from './lib/domain'
  import { AdaptiveScheduler, spaceIdFor } from './lib/scheduler'
  import { ensureStorage, sessionsRepo, type SessionRecord } from './lib/storage'
  import { pushSessionToCloud } from './lib/supabase'
  import { auth, initAuth } from './lib/auth.svelte'

  type View = 'home' | 'training' | 'summary' | 'print'

  let view = $state<View>('home')

  // otwórz bazę przy starcie — jeśli migracja się nie uda, odtwórz od zera
  void ensureStorage()
  // przywróć sesję logowania (jeśli Supabase jest skonfigurowane)
  void initAuth()
  let session = $state<Session | null>(null)
  let stats = $state<SessionStats | null>(null)
  let space = $state<ProblemSpace | null>(null)
  let lastConfig = $state<ProblemSpaceConfig | null>(null)
  let lastLength = $state(10)
  let printConfig = $state<ProblemSpaceConfig | null>(null)
  let printCount = $state(20)

  function start(config: ProblemSpaceConfig, length: number) {
    lastConfig = config
    lastLength = length
    space = makeSpace(config)
    session = new Session(space, length, new AdaptiveScheduler(spaceIdFor(config)), config.maxAttempts)
    session.start()
    view = 'training'
  }

  function finished() {
    if (session) stats = computeStats(session.results)
    if (session && lastConfig && stats) {
      // głęboka kopia wyników — czyste obiekty dla IndexedDB
      const record: SessionRecord = {
        date: Date.now(),
        setName: lastConfig.name,
        config: lastConfig,
        length: lastLength,
        total: stats.total,
        correct: stats.correct,
        firstTry: stats.firstTry,
        avgTimeMs: stats.avgTimeMs,
        bestTimeMs: stats.bestTimeMs,
        totalTimeMs: stats.totalTimeMs,
        results: session.results.map((r) => ({
          problem: { ...r.problem },
          attempts: r.attempts,
          correct: r.correct,
          solvedOn: r.solvedOn,
          timeMs: r.timeMs,
          guesses: [...r.guesses],
        })),
      }
      // lokalnie zawsze; do chmury, jeśli zalogowany (clientId = brak duplikatów)
      void sessionsRepo.add(record).then((saved) => {
        if (auth.user) void pushSessionToCloud(saved)
      })
    }
    view = 'summary'
  }

  function openPrint(config: ProblemSpaceConfig, count: number) {
    printConfig = config
    printCount = count
    view = 'print'
  }
</script>

{#if view === 'home'}
  <div transition:fade={{ duration: 150 }}>
    <Home onStart={start} onPrint={openPrint} />
  </div>
{:else if view === 'training' && session}
  <div transition:fade={{ duration: 150 }}>
    <Training
      session={session}
      written={lastConfig?.written ?? false}
      onFinished={finished}
      onQuit={() => (view = 'home')}
    />
  </div>
{:else if view === 'summary' && session && stats && lastConfig && space}
  {@const st = stats}
  {@const cfg = lastConfig}
  {@const sp = space}
  <div transition:fade={{ duration: 150 }}>
    <Summary
      stats={st}
      results={session.results}
      space={sp}
      length={lastLength}
      onAgain={() => start(cfg, lastLength)}
      onHome={() => (view = 'home')}
    />
  </div>
{:else if view === 'print' && printConfig}
  <PrintView config={printConfig} count={printCount} onBack={() => (view = 'home')} />
{/if}
