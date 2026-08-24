import { describe, it, expect } from 'vitest'
import {
  generateFromConfig,
  hiddenSlot,
  makeSpace,
  problemKey,
  resultOf,
  type Problem,
  type ProblemSpaceConfig,
} from './domain'
import { Session } from './session.svelte'

const BASE: ProblemSpaceConfig = {
  name: 'luka',
  operations: ['add'],
  left: { min: 10, max: 30 },
  right: { min: 1, max: 9 },
  carry: 'any',
  divisionExact: true,
  bothOrders: false,
}

describe('zadania z luką (brakująca liczba)', () => {
  it("missing: 'operands' — luka tylko w lewej albo prawej, answer = wartość luki", () => {
    const cfg = { ...BASE, missing: 'operands' as const }
    let sawLeft = false
    let sawRight = false
    for (let i = 0; i < 400; i++) {
      const p = generateFromConfig(cfg)!
      expect(['left', 'right']).toContain(hiddenSlot(p))
      if (hiddenSlot(p) === 'left') {
        sawLeft = true
        expect(p.answer).toBe(p.left)
      } else {
        sawRight = true
        expect(p.answer).toBe(p.right)
      }
      // pełne równanie pozostaje spójne
      expect(resultOf(p)).toBe(p.left + p.right)
    }
    expect(sawLeft).toBe(true)
    expect(sawRight).toBe(true)
  })

  it("missing: 'mix' — zdarzają się wszystkie trzy pozycje luki", () => {
    const cfg = { ...BASE, missing: 'mix' as const }
    const seen = new Set<string>()
    for (let i = 0; i < 600; i++) seen.add(hiddenSlot(generateFromConfig(cfg)!))
    expect(seen).toEqual(new Set(['answer', 'left', 'right']))
  })

  it('bez missing — klasyczne zadania bez ukrytych pól', () => {
    for (let i = 0; i < 100; i++) {
      const p = generateFromConfig(BASE)!
      expect(hiddenSlot(p)).toBe('answer')
      expect(p.answer).toBe(p.left + p.right)
    }
  })

  it('odejmowanie z luką: wynik nieujemny, równanie spójne', () => {
    const cfg: ProblemSpaceConfig = {
      ...BASE,
      operations: ['subtract'],
      missing: 'operands',
      left: { min: 20, max: 99 },
      right: { min: 2, max: 19 },
    }
    for (let i = 0; i < 400; i++) {
      const p = generateFromConfig(cfg)!
      expect(resultOf(p)).toBeGreaterThanOrEqual(0)
      expect(resultOf(p)).toBe(p.left - p.right)
      if (hiddenSlot(p) === 'left') {
        expect(p.left).toBeGreaterThanOrEqual(p.right)
        expect(p.answer).toBe(p.left)
      } else {
        expect(p.answer).toBe(p.right)
      }
    }
  })

  it('mnożenie i dzielenie z luką: wartości całkowite i spójne', () => {
    const mul: ProblemSpaceConfig = {
      ...BASE,
      operations: ['multiply'],
      left: { min: 2, max: 9 },
      right: { min: 2, max: 9 },
      bothOrders: true,
      missing: 'operands',
    }
    const div: ProblemSpaceConfig = {
      ...BASE,
      operations: ['divide'],
      left: { min: 12, max: 99 },
      missing: 'mix',
    }
    for (let i = 0; i < 300; i++) {
      const pm = generateFromConfig(mul)!
      expect(pm.answer).toBe(hiddenSlot(pm) === 'left' ? pm.left : pm.right)
      const pd = generateFromConfig(div)!
      expect(Number.isInteger(pd.answer)).toBe(true)
      if (pd.op === 'divide') {
        expect(pd.right).toBeGreaterThan(0)
        expect(pd.left % pd.right).toBe(0)
      }
    }
  })

  it('problemKey rozróżnia pozycję luki; klasyczny klucz bez zmian (kompatybilność)', () => {
    const classic: Problem = { op: 'add', left: 20, right: 6, answer: 26 }
    expect(problemKey(classic)).toBe('20+6')
    const leftGap: Problem = { op: 'add', left: 20, right: 6, answer: 20, hidden: 'left' }
    const rightGap: Problem = { op: 'add', left: 20, right: 6, answer: 6, hidden: 'right' }
    expect(problemKey(leftGap)).toBe('?+6')
    expect(problemKey(rightGap)).toBe('20+?')
    // trzy różne umiejętności → trzy różne klucze
    expect(new Set([classic, leftGap, rightGap].map(problemKey)).size).toBe(3)
  })

  it('sesja przyjmuje wartość luki jako odpowiedź', () => {
    const s = new Session(makeSpace({ ...BASE, missing: 'operands' }), 3)
    s.start()
    for (let i = 0; i < 3; i++) {
      const cur = s.current!
      const res = s.submit(String(cur.answer))
      if (i < 2) expect(res).toBe('next')
    }
    expect(s.results).toHaveLength(3)
    expect(s.results.every((r) => r.correct)).toBe(true)
  })
})
