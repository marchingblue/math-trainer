import { describe, it, expect } from 'vitest'
import { makeSpace, problemKey, type Problem, type ProblemSpaceConfig } from './domain'
import { Session, computeStats, MAX_ATTEMPTS } from './session.svelte'

// Fixtures przestrzeni — gotowe zestawy zostały usunięte z aplikacji (V0.2),
// testy używają własnych konfigów.
const ADD: ProblemSpaceConfig = {
  name: 'add-carry',
  operations: ['add'],
  left: { min: 11, max: 89 },
  right: { min: 2, max: 9 },
  carry: 'yes',
  divisionExact: true,
  bothOrders: false,
}
const SUB: ProblemSpaceConfig = {
  name: 'sub-borrow',
  operations: ['subtract'],
  left: { min: 20, max: 99 },
  right: { min: 2, max: 19 },
  carry: 'yes',
  divisionExact: true,
  bothOrders: false,
}
const MULT: ProblemSpaceConfig = {
  name: 'mult-facts',
  operations: ['multiply'],
  left: { min: 6, max: 9 },
  right: { min: 2, max: 9 },
  carry: 'any',
  divisionExact: true,
  bothOrders: true,
}
const DIV: ProblemSpaceConfig = {
  name: 'div-exact',
  operations: ['divide'],
  left: { min: 12, max: 99 },
  right: { min: 2, max: 9 },
  carry: 'any',
  divisionExact: true,
  bothOrders: false,
}

function makeSession(length = 3) {
  const s = new Session(makeSpace(ADD), length)
  s.start()
  return s
}

describe('silnik generowania — gotowe zestawy', () => {
  it('add-carry: zakresy, przeniesienie, poprawny wynik', () => {
    const space = makeSpace(ADD)
    for (let i = 0; i < 500; i++) {
      const p = space.generate()
      expect(p.left).toBeGreaterThanOrEqual(11)
      expect(p.left).toBeLessThanOrEqual(89)
      expect(p.right).toBeGreaterThanOrEqual(2)
      expect(p.right).toBeLessThanOrEqual(9)
      expect(p.left % 10 + p.right % 10).toBeGreaterThanOrEqual(10)
      expect(p.answer).toBe(p.left + p.right)
    }
  })

  it('sub-borrow: pożyczka, wynik nieujemny, poprawny wynik', () => {
    const space = makeSpace(SUB)
    for (let i = 0; i < 500; i++) {
      const p = space.generate()
      expect(p.left).toBeGreaterThanOrEqual(20)
      expect(p.left).toBeLessThanOrEqual(99)
      expect(p.right).toBeGreaterThanOrEqual(2)
      expect(p.right).toBeLessThanOrEqual(19)
      expect(p.left % 10).toBeLessThan(p.right % 10)
      expect(p.left).toBeGreaterThan(p.right)
      expect(p.answer).toBe(p.left - p.right)
      expect(p.answer).toBeGreaterThanOrEqual(1)
    }
  })

  it('mult-facts: jeden operand 6–9, drugi 2–9, poprawny wynik', () => {
    const space = makeSpace(MULT)
    for (let i = 0; i < 500; i++) {
      const p = space.generate()
      const digits = [p.left, p.right]
      expect(digits.every((d) => d >= 2 && d <= 9)).toBe(true)
      expect(digits.some((d) => d >= 6 && d <= 9)).toBe(true)
      expect(p.answer).toBe(p.left * p.right)
    }
  })

  it('div-exact: dzielenie bez reszty', () => {
    const space = makeSpace(DIV)
    for (let i = 0; i < 500; i++) {
      const p = space.generate()
      expect(p.op).toBe('divide')
      expect(p.right).toBeGreaterThan(0)
      expect(p.left % p.right).toBe(0)
      expect(p.answer).toBe(p.left / p.right)
    }
  })
})

describe('silnik generowania — konfiguracje custom', () => {
  it('carry=no dla dodawania: bez przeniesienia', () => {
    const cfg: ProblemSpaceConfig = {
      name: 't',
      operations: ['add'],
      left: { min: 10, max: 50 },
      right: { min: 1, max: 9 },
      carry: 'no',
      divisionExact: true,
      bothOrders: false,
    }
    const space = makeSpace(cfg)
    for (let i = 0; i < 300; i++) {
      const p = space.generate()
      expect(p.left % 10 + p.right % 10).toBeLessThan(10)
      expect(p.answer).toBe(p.left + p.right)
    }
  })

  it('limit wyniku jest respektowany', () => {
    const cfg: ProblemSpaceConfig = {
      name: 't',
      operations: ['add', 'multiply'],
      left: { min: 5, max: 30 },
      right: { min: 2, max: 9 },
      carry: 'any',
      result: { min: 0, max: 50 },
      divisionExact: true,
      bothOrders: false,
    }
    for (let i = 0; i < 300; i++) {
      expect(makeSpace(cfg).generate().answer).toBeLessThanOrEqual(50)
    }
  })

  it('mix operacji generuje wyłącznie z deklarowanego zbioru', () => {
    const cfg: ProblemSpaceConfig = {
      name: 't',
      operations: ['add', 'subtract'],
      left: { min: 20, max: 99 },
      right: { min: 1, max: 19 },
      carry: 'any',
      divisionExact: true,
      bothOrders: false,
    }
    const seen = new Set<string>()
    for (let i = 0; i < 300; i++) seen.add(makeSpace(cfg).generate().op)
    expect([...seen].sort()).toEqual(['add', 'subtract'])
  })

  it('wagi mixu są respektowane (90/10)', () => {
    const cfg: ProblemSpaceConfig = {
      name: 't',
      operations: ['add', 'subtract'],
      left: { min: 20, max: 99 },
      right: { min: 1, max: 19 },
      carry: 'any',
      weights: { add: 90, subtract: 10 },
      divisionExact: true,
      bothOrders: false,
    }
    let add = 0
    let sub = 0
    for (let i = 0; i < 400; i++) {
      if (makeSpace(cfg).generate().op === 'add') add += 1
      else sub += 1
    }
    expect(add / 400).toBeGreaterThan(0.6)
    expect(sub).toBeGreaterThan(0)
  })

  it('niespełnialne ograniczenia nie zawieszają generatora (relaksacja)', () => {
    // 10+9=19 — nigdy bez przeniesienia, a carry=yes wymaga przeniesienia
    const cfg: ProblemSpaceConfig = {
      name: 't',
      operations: ['add'],
      left: { min: 10, max: 10 },
      right: { min: 9, max: 9 },
      carry: 'yes',
      divisionExact: true,
      bothOrders: false,
    }
    const space = makeSpace(cfg)
    for (let i = 0; i < 200; i++) {
      const p = space.generate()
      expect(p).not.toBeNull()
      expect(p.answer).toBe(p.left + p.right)
    }
  })
})

describe('Session — maszyna stanów', () => {
  it('start: pierwsze zadanie, index 0, zero prób', () => {
    const s = makeSession()
    expect(s.current).not.toBeNull()
    expect(s.index).toBe(0)
    expect(s.attempts).toBe(0)
    expect(s.revealed).toBe(false)
  })

  it('dobrze za pierwszym razem: od razu dalej + wynik zapisany', () => {
    const s = makeSession()
    const first = s.current!
    expect(s.submit(String(first.answer))).toBe('next')
    expect(s.index).toBe(1)
    expect(s.results).toHaveLength(1)
    expect(s.results[0]).toMatchObject({ correct: true, solvedOn: 1 })
    expect(s.results[0].timeMs).toBeGreaterThanOrEqual(0)
  })

  it('zła odpowiedź: to samo zadanie, próby rosną, brak wyniku', () => {
    const s = makeSession()
    const first = s.current!
    expect(s.submit(String(first.answer + 1))).toBe('wrong')
    expect(s.current).toBe(first)
    expect(s.attempts).toBe(1)
    expect(s.results).toHaveLength(0)
    expect(s.submit(String(first.answer))).toBe('next')
    expect(s.results[0]).toMatchObject({ correct: true, solvedOn: 2 })
  })

  it('3 złe próby: reveal, potem continueAfterReveal rusza dalej', () => {
    const s = makeSession()
    const first = s.current!
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      expect(s.submit(String(first.answer + 5))).toBe(i < MAX_ATTEMPTS - 1 ? 'wrong' : 'revealed')
    }
    expect(s.revealed).toBe(true)
    expect(s.results).toHaveLength(1)
    expect(s.results[0]).toMatchObject({ correct: false, solvedOn: 0 })
    expect(s.continueAfterReveal()).toBe('next')
    expect(s.revealed).toBe(false)
    expect(s.index).toBe(1)
    expect(s.current).not.toBe(first)
  })

  it('sesja kończy się po `length` zadaniach', () => {
    const s = makeSession(2)
    expect(s.submit(String(s.current!.answer))).toBe('next')
    expect(s.submit(String(s.current!.answer))).toBe('finished')
    expect(s.current).toBeNull()
    expect(s.results).toHaveLength(2)
  })

  it('puste lub niepoprawne wejście jest ignorowane', () => {
    const s = makeSession()
    const first = s.current!
    expect(s.submit('')).toBe('wrong')
    expect(s.submit('abc')).toBe('wrong')
    expect(s.attempts).toBe(0)
    expect(s.results).toHaveLength(0)
    expect(s.current).toBe(first)
  })

  it('zapisuje wszystkie wpisane próby (też błędne)', () => {
    const s = makeSession()
    const first = s.current!
    s.submit(String(first.answer + 1))
    s.submit(String(first.answer + 2))
    expect(s.results).toHaveLength(0)
    s.submit(String(first.answer))
    expect(s.results[0].guesses).toEqual([
      String(first.answer + 1),
      String(first.answer + 2),
      String(first.answer),
    ])
  })

  it('maxAttempts=0: bez limitu prób — nie ma reveal, liczy do skutku', () => {
    const s = new Session(makeSpace(ADD), 1, undefined, 0)
    s.start()
    const first = s.current!
    for (let i = 0; i < 5; i++) {
      expect(s.submit(String(first.answer + 1))).toBe('wrong')
    }
    expect(s.revealed).toBe(false)
    expect(s.current).toBe(first)
    expect(s.submit(String(first.answer))).toBe('finished')
    expect(s.results[0]).toMatchObject({ correct: true, solvedOn: 6, attempts: 6 })
    expect(s.results[0].guesses).toHaveLength(6)
  })

  it('maxAttempts=1: reveal już po jednej błędnej próbie', () => {
    const s = new Session(makeSpace(ADD), 1, undefined, 1)
    s.start()
    const first = s.current!
    expect(s.submit(String(first.answer + 1))).toBe('revealed')
    expect(s.revealed).toBe(true)
  })

  it('brak natychmiastowych powtórek (okno 8)', () => {
    const s = new Session(makeSpace(MULT), 15)
    s.start()
    const keys: string[] = []
    for (let i = 0; i < 15; i++) {
      keys.push(problemKey(s.current!))
      s.submit(String(s.current!.answer))
    }
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i]).not.toBe(keys[i - 1])
    }
  })
})

describe('computeStats', () => {
  const problem: Problem = { op: 'add', left: 17, right: 8, answer: 25 }

  it('agreguje poprawność, czasy i błędy', () => {
    const stats = computeStats([
      { problem, attempts: 1, correct: true, solvedOn: 1, timeMs: 1000, guesses: ['25'] },
      { problem, attempts: 2, correct: true, solvedOn: 2, timeMs: 3000, guesses: ['26', '25'] },
      { problem, attempts: 3, correct: false, solvedOn: 0, timeMs: 5000, guesses: ['26', '27', '28'] },
    ])
    expect(stats.total).toBe(3)
    expect(stats.correct).toBe(2)
    expect(stats.firstTry).toBe(1)
    expect(stats.wrongAttempts).toBe(4) // 0 + 1 + 3
    expect(stats.avgTimeMs).toBe(2000)
    expect(stats.bestTimeMs).toBe(1000)
    expect(stats.totalTimeMs).toBe(9000)
    expect(stats.wrongProblems).toHaveLength(1)
    expect(stats.perOp).toHaveLength(1)
    expect(stats.perOp[0]).toMatchObject({ op: 'add', count: 3, correct: 2 })
  })

  it('perOp dzieli wyniki wg działań (mix)', () => {
    const mul: Problem = { op: 'multiply', left: 7, right: 9, answer: 63 }
    const stats = computeStats([
      { problem, attempts: 1, correct: true, solvedOn: 1, timeMs: 1000, guesses: ['25'] },
      { problem, attempts: 1, correct: true, solvedOn: 1, timeMs: 2000, guesses: ['25'] },
      { problem: mul, attempts: 3, correct: false, solvedOn: 0, timeMs: 4000, guesses: ['63', '64', '65'] },
    ])
    expect(stats.perOp.map((o) => o.op).sort()).toEqual(['add', 'multiply'])
    const add = stats.perOp.find((o) => o.op === 'add')!
    expect(add).toMatchObject({ count: 2, correct: 2 })
    expect(add.avgTimeMs).toBe(1500)
    const mulOp = stats.perOp.find((o) => o.op === 'multiply')!
    expect(mulOp).toMatchObject({ count: 1, correct: 0, avgTimeMs: 0 })
  })

  it('przy zerze rozwiązanych: czasy 0 i pełna lista błędów', () => {
    const stats = computeStats([
      { problem, attempts: 3, correct: false, solvedOn: 0, timeMs: 4000, guesses: ['26', '27', '28'] },
    ])
    expect(stats.correct).toBe(0)
    expect(stats.avgTimeMs).toBe(0)
    expect(stats.bestTimeMs).toBe(0)
    expect(stats.wrongProblems).toHaveLength(1)
  })
})
