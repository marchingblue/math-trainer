export type Operation = 'add' | 'subtract' | 'multiply' | 'divide'

export interface Problem {
  op: Operation
  left: number
  right: number
  answer: number
}

export interface ProblemSpace {
  id: string
  name: string
  generate: () => Problem
}

export interface Range {
  min: number
  max: number
}

/** Przeniesienie (dodawanie) / pożyczka (odejmowanie). */
export type CarryMode = 'yes' | 'no' | 'any'

/** Deklaratywna definicja przestrzeni zadań — kreator pisze do tego obiektu. */
export interface ProblemSpaceConfig {
  id?: string
  name: string
  operations: Operation[]
  left: Range
  right: Range
  carry: CarryMode
  /** Opcjonalny limit wyniku. */
  result?: Range
  /** Wagi operacji w mixie (domyślnie równe). */
  weights?: Partial<Record<Operation, number>>
  /** Dzielenie tylko bez reszty. */
  divisionExact: boolean
  /** Mnożenie także w odwrotnej kolejności (7×4 i 4×7). */
  bothOrders: boolean
  /** Działania pisemne — kolumnowy zapis z linią i wynikiem (dodawanie/odejmowanie/mnożenie). */
  written?: boolean
  /**
   * Limit prób na jedno zadanie, po którym pokazujemy odpowiedź i przechodzimy dalej.
   * 0 = bez limitu (ćwiczy aż do skutku). Domyślnie 3.
   */
  maxAttempts?: number
}

export const OP_SYMBOL: Record<Operation, string> = {
  add: '+',
  subtract: '−',
  multiply: '×',
  divide: '÷',
}

export function formatProblem(p: Problem): string {
  return `${p.left} ${OP_SYMBOL[p.op]} ${p.right}`
}

export function problemKey(p: Problem): string {
  return `${p.left}${OP_SYMBOL[p.op]}${p.right}`
}

function randInt(min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max))
  const hi = Math.floor(Math.max(min, max))
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return 1
  return Math.floor(Math.random() * (hi - lo + 1)) + lo
}

const MAX_TRIES = 200

function inRange(v: number, r?: Range): boolean {
  return !r || (v >= r.min && v <= r.max)
}

function pickWeightedOp(cfg: ProblemSpaceConfig): Operation {
  const ops = cfg.operations
  const weights = ops.map((o) => cfg.weights?.[o] ?? 100)
  const total = weights.reduce((a, b) => a + b, 0)
  if (total <= 0) return ops[randInt(0, ops.length - 1)]
  let r = Math.random() * total
  for (let i = 0; i < ops.length; i++) {
    r -= weights[i]
    if (r <= 0) return ops[i]
  }
  return ops[ops.length - 1]
}

function tryOps(cfg: ProblemSpaceConfig, attempts: number): Problem | null {
  for (let i = 0; i < attempts; i++) {
    const p = genOne(cfg, pickWeightedOp(cfg))
    if (p) return p
  }
  return null
}

function genAdd(cfg: ProblemSpaceConfig, carry: CarryMode): Problem | null {
  for (let i = 0; i < MAX_TRIES; i++) {
    const left = randInt(cfg.left.min, cfg.left.max)
    const right = randInt(cfg.right.min, cfg.right.max)
    const hasCarry = left % 10 + right % 10 >= 10
    if (carry === 'yes' && !hasCarry) continue
    if (carry === 'no' && hasCarry) continue
    const answer = left + right
    if (!inRange(answer, cfg.result)) continue
    return { op: 'add', left, right, answer }
  }
  return null
}

function genSub(cfg: ProblemSpaceConfig, carry: CarryMode): Problem | null {
  for (let i = 0; i < MAX_TRIES; i++) {
    const left = randInt(cfg.left.min, cfg.left.max)
    const right = randInt(cfg.right.min, cfg.right.max)
    if (left < right) continue
    const hasBorrow = left % 10 < right % 10
    if (carry === 'yes' && !hasBorrow) continue
    if (carry === 'no' && hasBorrow) continue
    const answer = left - right
    if (!inRange(answer, cfg.result)) continue
    return { op: 'subtract', left, right, answer }
  }
  return null
}

function genMul(cfg: ProblemSpaceConfig): Problem | null {
  for (let i = 0; i < MAX_TRIES; i++) {
    let left = randInt(cfg.left.min, cfg.left.max)
    let right = randInt(cfg.right.min, cfg.right.max)
    if (cfg.bothOrders && Math.random() < 0.5) [left, right] = [right, left]
    const answer = left * right
    if (!inRange(answer, cfg.result)) continue
    return { op: 'multiply', left, right, answer }
  }
  return null
}

function genDiv(cfg: ProblemSpaceConfig): Problem | null {
  for (let i = 0; i < MAX_TRIES; i++) {
    const right = randInt(cfg.right.min, cfg.right.max)
    if (right === 0) continue
    const qMin = Math.max(1, Math.ceil(cfg.left.min / right))
    const qMax = Math.floor(cfg.left.max / right)
    if (qMin > qMax) continue
    const answer = randInt(qMin, qMax)
    const left = answer * right
    if (!inRange(answer, cfg.result)) continue
    return { op: 'divide', left, right, answer }
  }
  return null
}

function genOne(cfg: ProblemSpaceConfig, op: Operation): Problem | null {
  switch (op) {
    case 'add':
      return genAdd(cfg, cfg.carry)
    case 'subtract':
      return genSub(cfg, cfg.carry)
    case 'multiply':
      return genMul(cfg)
    case 'divide':
      return genDiv(cfg)
    default:
      return null
  }
}

/**
 * Generuje zadanie zgodnie z konfiguracją, stopniowo luzując ograniczenia,
 * żeby nigdy nie zawisnąć na niespełnialnym zestawie (np. carry wymuszony
 * w zakresie, w którym się nie zdarza).
 */
export function generateFromConfig(cfg: ProblemSpaceConfig): Problem | null {
  // losowa operacja z wagami — mix naprawdę miesza (np. 60% + / 40% −)
  const attempts = Math.max(4, cfg.operations.length * 4)
  const p = tryOps(cfg, attempts)
  if (p) return p
  if (cfg.carry !== 'any') {
    const p2 = tryOps({ ...cfg, carry: 'any' }, attempts)
    if (p2) return p2
  }
  if (cfg.result !== undefined) {
    const p3 = tryOps({ ...cfg, carry: 'any', result: undefined }, attempts)
    if (p3) return p3
  }
  return null
}

export function makeSpace(cfg: ProblemSpaceConfig): ProblemSpace {
  return {
    id: cfg.id ?? 'custom',
    name: cfg.name,
    generate: () => generateFromConfig(cfg) ?? fallbackProblem(cfg),
  }
}

function fallbackProblem(cfg: ProblemSpaceConfig): Problem {
  const op: Operation = cfg.operations[0] ?? 'add'
  let left = randInt(cfg.left.min, cfg.left.max)
  let right = randInt(cfg.right.min, cfg.right.max)
  if (op === 'subtract' && left < right) [left, right] = [right, left]
  let answer: number
  switch (op) {
    case 'add':
      answer = left + right
      break
    case 'subtract':
      answer = left - right
      break
    case 'multiply':
      answer = left * right
      break
    case 'divide':
      answer = right !== 0 ? Math.floor(left / right) : 1
      break
    default:
      answer = left + right
  }
  return { op, left, right, answer }
}
