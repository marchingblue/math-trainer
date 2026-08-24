import { problemKey, type Problem, type ProblemSpace, type ProblemSpaceConfig } from './domain'
import { factsRepo, type FactRecord } from './storage'

/** Okno zakazu natychmiastowych powtórek. */
export const REPEAT_WINDOW = 4

export interface Scheduler {
  pick(space: ProblemSpace): Problem
  /** Każda próba odpowiedzi (stan w obrębie sesji). */
  attempt(problem: Problem, correct: boolean): void
  /** Finalny wynik zadania (poprawne lub wyczerpane próby) — trwały zapis. */
  record(problem: Problem, correct: boolean, timeMs: number): void
}

export class SimpleScheduler implements Scheduler {
  private recentKeys: string[] = []

  pick(space: ProblemSpace): Problem {
    for (let i = 0; i < 40; i++) {
      const p = space.generate()
      if (!this.recentKeys.includes(problemKey(p))) {
        this.recentKeys.push(problemKey(p))
        if (this.recentKeys.length > REPEAT_WINDOW) this.recentKeys.shift()
        return p
      }
    }
    return space.generate()
  }

  attempt(): void {}
  record(): void {}
}

interface SessionFact {
  wrong: number
  lastWrong: boolean
}

/**
 * Scheduler adaptacyjny: najpierw pokrywa całą przestrzeń (niewidziane zadania mają
 * pierwszeństwo), a słabe zadania (błędy w tej sesji lub w historii z IndexedDB)
 * wracają częściej.
 */
export class AdaptiveScheduler implements Scheduler {
  private recentKeys: string[] = []
  private inSession = new Map<string, SessionFact>()
  private history = new Map<string, FactRecord>()
  private spaceId: string

  constructor(spaceId: string, initialHistory?: Map<string, FactRecord>) {
    this.spaceId = spaceId
    if (initialHistory) {
      this.history = initialHistory
    } else {
      void factsRepo
        .list(spaceId)
        .then((rows) => {
          for (const r of rows) this.history.set(r.key, r)
        })
        .catch(() => {})
    }
  }

  pick(space: ProblemSpace): Problem {
    let best: Problem | null = null
    let bestScore = -1
    for (let i = 0; i < 8; i++) {
      const p = space.generate()
      if (this.recentKeys.includes(problemKey(p))) continue
      const s = this.score(p)
      if (s > bestScore) {
        bestScore = s
        best = p
      }
    }
    if (!best) best = space.generate()
    this.recentKeys.push(problemKey(best))
    if (this.recentKeys.length > REPEAT_WINDOW) this.recentKeys.shift()
    return best
  }

  attempt(problem: Problem, correct: boolean): void {
    const key = problemKey(problem)
    const cur = this.inSession.get(key) ?? { wrong: 0, lastWrong: false }
    cur.lastWrong = !correct
    if (!correct) cur.wrong += 1
    this.inSession.set(key, cur)
  }

  record(problem: Problem, correct: boolean, timeMs: number): void {
    void factsRepo.record(problem, correct, timeMs, this.spaceId).catch(() => {})
  }

  private score(p: Problem): number {
    const key = problemKey(p)
    const session = this.inSession.get(key)
    const hist = this.history.get(key)
    let s = 0
    // niewidziane najpierw — pokryj cały zbiór, dopiero potem powtórki
    if (!session && !hist) s += 3
    if (session) {
      s += session.wrong * 2
      if (session.lastWrong) s += 2
    }
    if (hist) {
      if (hist.wrong > hist.correct && hist.seen >= 3) s += 2
      if (hist.avgTimeMs > 6000) s += 1
    }
    return s
  }
}

/** Stabilne id przestrzeni dla statystyk faktów (zapisane zestawy mają własne id). */
export function spaceIdFor(config: ProblemSpaceConfig): string {
  if (config.id) return config.id
  const sig = JSON.stringify({
    ops: config.operations,
    left: config.left,
    right: config.right,
    carry: config.carry,
    result: config.result,
    divisionExact: config.divisionExact,
    weights: config.weights,
    missing: config.missing ?? 'answer',
  })
  return 'cfg-' + hashString(sig)
}

function hashString(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0
  return h.toString(36)
}
