import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import Dexie from 'dexie'
import { sessionsRepo, setsRepo, resetStorage } from './storage'
import { createReactiveConfig } from './reactive-config.svelte'

beforeEach(async () => {
  await resetStorage()
})

describe('setsRepo — zapis i odczyt (prawdziwy $state)', () => {
  it('zapisuje konfigurację z prawdziwego proxy Svelte 5 $state', async () => {
    const config = createReactiveConfig()
    await setsRepo.save(config)
    const list = await setsRepo.list()
    expect(list).toHaveLength(1)
    const saved = list[0]
    expect(saved.name).toBe('Testowy')
    expect(saved.left).toEqual({ min: 10, max: 30 })
    expect(saved.operations).toEqual(['add', 'subtract'])
    expect(saved.weights).toEqual({ add: 70, subtract: 30 })
    expect(saved.id).toBeTruthy()
    expect(saved.createdAt).toBeGreaterThan(0)
  })

  it('zapis po mutacji przez proxy działa (pola zagnieżdżone)', async () => {
    const config = createReactiveConfig()
    config.name = 'Zestaw A'
    config.left.min = 5
    await setsRepo.save(config)
    const saved = (await setsRepo.list())[0]
    expect(saved.name).toBe('Zestaw A')
    expect(saved.left.min).toBe(5)
  })

  it('zapisuje i odczytuje tryb luki (missing)', async () => {
    const config = createReactiveConfig()
    config.name = 'Z luką'
    config.missing = 'operands'
    await setsRepo.save(config)
    const saved = (await setsRepo.list()).find((s) => s.name === 'Z luką')!
    expect(saved.missing).toBe('operands')
    // brak pola przy trybie klasycznym
    const plain = createReactiveConfig()
    await setsRepo.save(plain)
    const classicSets = (await setsRepo.list()).filter((s) => s.name !== 'Z luką')
    expect(classicSets.every((s) => s.missing === undefined)).toBe(true)
  })

  it('usuwanie po id działa', async () => {
    await setsRepo.save(createReactiveConfig())
    const list = await setsRepo.list()
    expect(list).toHaveLength(1)
    await setsRepo.remove(list[0].id)
    expect(await setsRepo.list()).toHaveLength(0)
  })

  it('zapisuje i odczytuje maxAttempts (bez limitu prób)', async () => {
    const config = createReactiveConfig()
    config.maxAttempts = 0
    await setsRepo.save(config)
    const saved = (await setsRepo.list())[0]
    expect(saved.maxAttempts).toBe(0)
    // brak maxAttempts = domyślny limit 3 (pole nieobecne)
    // unikalna nazwa, bo oba zapisy mogą trafić w ten sam ms i mieć ten sam createdAt
    const noLimit = createReactiveConfig()
    noLimit.name = 'Bez limitu'
    await setsRepo.save({ ...noLimit, maxAttempts: undefined })
    const plain = (await setsRepo.list()).find((s) => s.name === 'Bez limitu')!
    expect(plain.maxAttempts).toBeUndefined()
  })

  it('edycja zachowuje id i createdAt (klucz dla statystyk faktów)', async () => {
    await setsRepo.save(createReactiveConfig())
    const original = (await setsRepo.list())[0]
    // symulacja zapisu edytowanego zestawu — ten sam id, zmieniona nazwa
    await setsRepo.save({ ...original, name: 'Po edycji', left: { min: 1, max: 9 } })
    const after = await setsRepo.list()
    expect(after).toHaveLength(1)
    expect(after[0].name).toBe('Po edycji')
    expect(after[0].id).toBe(original.id)
    expect(after[0].createdAt).toBe(original.createdAt)
  })
})

describe('sessionsRepo — historia per sesja', () => {
  it('zapisuje i odczytuje wyniki per zadanie (do wykresu i listy)', async () => {
    const config = createReactiveConfig()
    await sessionsRepo.add({
      date: 1700000000000,
      setName: 'Testowa sesja',
      config,
      length: 2,
      total: 2,
      correct: 1,
      firstTry: 1,
      avgTimeMs: 1500,
      bestTimeMs: 1000,
      totalTimeMs: 3000,
      results: [
        {
          problem: { op: 'add', left: 17, right: 8, answer: 25 },
          attempts: 1,
          correct: true,
          solvedOn: 1,
          timeMs: 1000,
          guesses: ['25'],
        },
        {
          problem: { op: 'subtract', left: 30, right: 11, answer: 19 },
          attempts: 3,
          correct: false,
          solvedOn: 0,
          timeMs: 2000,
          guesses: ['18', '17', '16'],
        },
      ],
    })
    const list = await sessionsRepo.list()
    expect(list).toHaveLength(1)
    expect(list[0].results).toHaveLength(2)
    expect(list[0].results[0].problem).toEqual({ op: 'add', left: 17, right: 8, answer: 25 })
    expect(list[0].results[1].guesses).toEqual(['18', '17', '16'])
  })
})

describe('sessionsRepo — clientId (idempotentny sync z chmurą)', () => {
  const base = () => ({
    date: 1700000000000,
    setName: 'Testowa sesja',
    config: createReactiveConfig(),
    length: 1,
    total: 1,
    correct: 1,
    firstTry: 1,
    avgTimeMs: 1,
    bestTimeMs: 1,
    totalTimeMs: 1,
    results: [],
  })

  it('add() nadaje stabilny clientId i zwraca rekord z nim', async () => {
    const added = await sessionsRepo.add(base())
    expect(added.clientId).toBeTruthy()
    const [stored] = await sessionsRepo.list()
    expect(stored.clientId).toBe(added.clientId)
  })

  it('ensureClientId() backfilluje starsze rekordy bez clientId i jest idempotentne', async () => {
    const added = await sessionsRepo.add(base())
    // symulacja rekordu sprzed wersji z sync — brak clientId
    const [legacy] = await sessionsRepo.list()
    legacy.clientId = undefined

    const fixed = await sessionsRepo.ensureClientId(legacy)
    expect(fixed.clientId).toBeTruthy()
    expect(fixed.clientId).not.toBe(added.clientId)
    // zapisany z powrotem do IndexedDB
    const [stored] = await sessionsRepo.list()
    expect(stored.clientId).toBe(fixed.clientId)
    // drugie wołanie nie zmienia clientId
    const again = await sessionsRepo.ensureClientId(stored)
    expect(again.clientId).toBe(stored.clientId)
  })
})

describe('migracja Dexie v2 → v4 (stały klucz kompozytowy faktów)', () => {
  it('baza utworzona pod v2 (klucz kompozytowy) otwiera się w bieżącej wersji bez błędu', async () => {
    const name = 'rachunki-mig-test'
    // 1. Stwórz bazę wg starego schematu v2 i zapisz fakt z kluczem kompozytowym.
    const old = new Dexie(name)
    old.version(1).stores({ sets: 'id, createdAt', sessions: '++id, date' })
    old.version(2).stores({
      sets: 'id, createdAt',
      sessions: '++id, date',
      facts: '[spaceId+key], spaceId, lastSeenAt',
    })
    await old.open()
    await old.table('facts').put({
      spaceId: 's1',
      key: '7x9',
      op: 'multiply',
      left: 7,
      right: 9,
      seen: 1,
      correct: 0,
      wrong: 1,
      avgTimeMs: 0,
      lastSeenAt: 1,
      lastWrongAt: 1,
    })
    old.close()

    // 2. Otwórz bieżącą wersję (v2→v3→v4 — wszystkie kompozytowy klucz).
    //    Dexie 4 nie wspiera zmiany klucza głównego, więc schemat musi być stabilny.
    const mig = new Dexie(name)
    mig.version(1).stores({ sets: 'id, createdAt', sessions: '++id, date' })
    mig.version(2).stores({
      sets: 'id, createdAt',
      sessions: '++id, date',
      facts: '[spaceId+key], spaceId, lastSeenAt',
    })
    mig.version(3).stores({
      sets: 'id, createdAt',
      sessions: '++id, date',
      facts: '[spaceId+key], spaceId, lastSeenAt',
    })
    mig.version(4).stores({
      sets: 'id, createdAt',
      sessions: '++id, date',
      facts: '[spaceId+key], spaceId, lastSeenAt',
    })
    await mig.open()
    await mig.table('sets').put({ id: 'a1', name: 'Migrowany', createdAt: Date.now() })
    const rows = await mig.table('sets').toArray()
    expect(rows.map((r) => r.name)).toContain('Migrowany')
    // dane faktów sprzed migracji przetrwały
    const facts = await mig.table('facts').toArray()
    expect(facts.map((f) => f.key)).toContain('7x9')
    await mig.delete()
  })
})
