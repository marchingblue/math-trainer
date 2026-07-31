import { describe, it, expect } from 'vitest'
import { makeSpace, problemKey, type Problem, type ProblemSpaceConfig } from './domain'
import { AdaptiveScheduler } from './scheduler'

function spaceOf(leftMin: number, leftMax: number, right: number) {
  const cfg: ProblemSpaceConfig = {
    name: 't',
    operations: ['add'],
    left: { min: leftMin, max: leftMax },
    right: { min: right, max: right },
    carry: 'any',
    divisionExact: true,
    bothOrders: false,
  }
  return makeSpace(cfg)
}

function findProblem(space: ReturnType<typeof spaceOf>, key: string): Problem {
  for (let i = 0; i < 1000; i++) {
    const p = space.generate()
    if (problemKey(p) === key) return p
  }
  throw new Error('problem not found: ' + key)
}

describe('AdaptiveScheduler', () => {
  it('nie powtarza zadania bezpośrednio po sobie', () => {
    const space = spaceOf(10, 40, 5)
    const s = new AdaptiveScheduler('test', new Map())
    const keys: string[] = []
    for (let i = 0; i < 40; i++) keys.push(problemKey(s.pick(space)))
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i]).not.toBe(keys[i - 1])
    }
  })

  it('słabe zadanie (błędy w tej sesji) wraca wyraźnie częściej', () => {
    const space = spaceOf(10, 15, 3) // 6 możliwych zadań: 10..15 + 3
    const weak = findProblem(space, '13+3')
    const s = new AdaptiveScheduler('test', new Map())
    for (let i = 0; i < 3; i++) s.attempt(weak, false)

    const counts = new Map<string, number>()
    for (let i = 0; i < 300; i++) {
      const k = problemKey(s.pick(space))
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
    const weakCount = counts.get('13+3') ?? 0
    for (const [k, c] of counts) {
      if (k !== '13+3') expect(weakCount).toBeGreaterThan(c)
    }
  })
})
