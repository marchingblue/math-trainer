import type { Operation, Problem, ProblemSpace } from './domain'
import { SimpleScheduler, type Scheduler } from './scheduler'

export const MAX_ATTEMPTS = 3
export const REVEAL_MS = 1400

export interface ProblemResult {
  problem: Problem
  attempts: number
  correct: boolean
  solvedOn: number // 1..MAX_ATTEMPTS, 0 when not solved
  timeMs: number
  /** Wszystkie wpisane odpowiedzi w kolejności (też błędne). */
  guesses: string[]
}

export interface OpStat {
  op: Operation
  count: number
  correct: number
  avgTimeMs: number
}

export interface SessionStats {
  total: number
  correct: number
  firstTry: number
  /** Liczba wszystkich błędnych odpowiedzi w całej sesji. */
  wrongAttempts: number
  avgTimeMs: number
  bestTimeMs: number
  totalTimeMs: number
  wrongProblems: ProblemResult[]
  perOp: OpStat[]
}

/**
 * Jedna sesja treningowa: `length` zadań z danej przestrzeni zadań.
 * Losowaniem i śledzeniem faktów zajmuje się `Scheduler`.
 * Stan reaktywny (runes) — pola czytane przez komponenty.
 */
export class Session {
  current = $state<Problem | null>(null)
  index = $state(0)
  attempts = $state(0)
  revealed = $state(false)

  results: ProblemResult[] = []
  readonly space: ProblemSpace
  readonly length: number

  private scheduler: Scheduler
  private startedAt = 0
  private pendingGuesses: string[] = []
  readonly maxAttempts: number

  constructor(
    space: ProblemSpace,
    length: number,
    scheduler: Scheduler = new SimpleScheduler(),
    maxAttempts = MAX_ATTEMPTS
  ) {
    this.space = space
    this.length = length
    this.scheduler = scheduler
    // 0 = bez limitu prób — ćwiczy aż do skutku
    this.maxAttempts = maxAttempts > 0 ? maxAttempts : Infinity
  }

  start(): void {
    this.index = 0
    this.results = []
    this.next()
  }

  /**
   * @returns 'wrong'    – zła odpowiedź, to samo zadanie,
   *          'revealed' – 3 próby wykorzystane, pokazujemy odpowiedź,
   *          'next'     – poprawnie, następne zadanie już wylosowane,
   *          'finished' – sesja skończona.
   */
  submit(raw: string): 'wrong' | 'revealed' | 'next' | 'finished' {
    const p = this.current
    // 'wrong' jako ignorowane — komponent blokuje te przypadki (revealed/brak problemu)
    if (!p || this.revealed) return 'wrong'
    if (raw.trim() === '') return 'wrong' // puste wejście nie liczy się jako próba
    const value = Number(raw)
    if (!Number.isFinite(value)) return 'wrong'
    this.attempts += 1
    this.pendingGuesses.push(raw)
    const timeMs = performance.now() - this.startedAt
    const correct = value === p.answer
    this.scheduler.attempt(p, correct)
    if (correct) {
      this.results.push({
        problem: p,
        attempts: this.attempts,
        correct: true,
        solvedOn: this.attempts,
        timeMs,
        guesses: [...this.pendingGuesses],
      })
      this.pendingGuesses = []
      this.scheduler.record(p, true, timeMs)
      return this.advance()
    }
    if (this.attempts >= this.maxAttempts) {
      this.results.push({
        problem: p,
        attempts: this.attempts,
        correct: false,
        solvedOn: 0,
        timeMs,
        guesses: [...this.pendingGuesses],
      })
      this.pendingGuesses = []
      this.scheduler.record(p, false, timeMs)
      this.revealed = true
      return 'revealed'
    }
    return 'wrong'
  }

  /** Po pokazaniu odpowiedzi (po wyczerpanych próbach) — ruszamy dalej. */
  continueAfterReveal(): 'next' | 'finished' {
    this.revealed = false
    const res = this.advance()
    return res === 'finished' ? 'finished' : 'next'
  }

  private advance(): 'next' | 'finished' {
    this.index += 1
    if (this.index >= this.length) {
      this.current = null
      return 'finished'
    }
    this.next()
    return 'next'
  }

  private next(): void {
    this.current = this.scheduler.pick(this.space)
    this.attempts = 0
    this.revealed = false
    this.pendingGuesses = []
    this.startedAt = performance.now()
  }
}

export function computeStats(results: ProblemResult[]): SessionStats {
  const solved = results.filter((r) => r.correct)
  const times = solved.map((r) => r.timeMs)
  const wrongAttempts = results.reduce(
    (sum, r) => sum + (r.correct ? r.attempts - 1 : r.attempts),
    0
  )
  const perOpMap = new Map<Operation, OpStat>()
  for (const r of results) {
    const cur = perOpMap.get(r.problem.op) ?? { op: r.problem.op, count: 0, correct: 0, avgTimeMs: 0 }
    cur.count += 1
    if (r.correct) {
      cur.correct += 1
      cur.avgTimeMs =
        cur.correct === 1 ? r.timeMs : (cur.avgTimeMs * (cur.correct - 1) + r.timeMs) / cur.correct
    }
    perOpMap.set(r.problem.op, cur)
  }
  return {
    total: results.length,
    correct: solved.length,
    firstTry: results.filter((r) => r.solvedOn === 1).length,
    wrongAttempts,
    avgTimeMs: times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0,
    bestTimeMs: times.length ? Math.min(...times) : 0,
    totalTimeMs: results.reduce((sum, r) => sum + r.timeMs, 0),
    wrongProblems: results.filter((r) => !r.correct),
    perOp: [...perOpMap.values()],
  }
}
