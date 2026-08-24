import Dexie, { type EntityTable, type Table } from 'dexie'
import { problemKey, type Operation, type Problem, type ProblemSpaceConfig } from './domain'

export interface SavedSet extends ProblemSpaceConfig {
  id: string
  createdAt: number
}

/** Wynik pojedynczego zadania zapisywany w historii sesji. */
export interface SessionProblemRecord {
  problem: Problem
  attempts: number
  correct: boolean
  solvedOn: number
  timeMs: number
  guesses: string[]
}

export interface SessionRecord {
  id?: number
  /** Stabilne ID generowane lokalnie — klucz idempotentnej synchronizacji z chmurą. */
  clientId?: string
  date: number
  setName: string
  config: ProblemSpaceConfig
  length: number
  total: number
  correct: number
  firstTry: number
  avgTimeMs: number
  bestTimeMs: number
  totalTimeMs: number
  /** Szczegóły per zadanie — do historii i wykresu w „Postępach". */
  results: SessionProblemRecord[]
}

/**
 * Statystyki pojedynczego działania (klucz = `left×right` np. `7×9`) w ramach
 * jednej przestrzeni. Klucz główny to KOMPOZYTOWY [spaceId, key] — Dexie 4 nie
 * wspiera zmiany klucza głównego w migracji, więc schemat musi być stały.
 */
export interface FactRecord {
  spaceId: string
  key: string
  op: Operation
  left: number
  right: number
  seen: number
  correct: number
  wrong: number
  avgTimeMs: number
  lastSeenAt: number
  lastWrongAt: number | null
}

/**
 * IndexedDB nie umie sklonować Proxy Svelte 5 ($state) — głębokie przepisanie
 * przez JSON zwraca zwykłe obiekty, które structured clone przyjmuje.
 */
function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}

const db = new Dexie('rachunki') as Dexie & {
  sets: EntityTable<SavedSet, 'id'>
  sessions: EntityTable<SessionRecord, 'id'>
  facts: Table<FactRecord, [string, string]>
}

// Uwaga: wersje 2–4 deklarują IDENTYCZNY schemat (klucz kompozytowy faktów).
// v2 to stan bazy w przeglądarkach sprzed fixa; v3/v4 to te same deklaracje,
// żeby Dexie nie próbował zmieniać klucza głównego (czego nie wspiera).
db.version(1).stores({
  sets: 'id, createdAt',
  sessions: '++id, date',
})

db.version(2).stores({
  sets: 'id, createdAt',
  sessions: '++id, date',
  facts: '[spaceId+key], spaceId, lastSeenAt',
})

db.version(3).stores({
  sets: 'id, createdAt',
  sessions: '++id, date',
  facts: '[spaceId+key], spaceId, lastSeenAt',
})

db.version(4).stores({
  sets: 'id, createdAt',
  sessions: '++id, date',
  facts: '[spaceId+key], spaceId, lastSeenAt',
})

/**
 * Otwiera bazę; jeśli migracja z jakiegoś powodu się nie da (np. stary schemat
 * z pojedynczym kluczem faktów), odtwarza bazę od zera.
 *
 * UWAGA: to ostateczność — usuwa też zestawy i historię sesji. Zdarza się tylko
 * wtedy, gdy w przeglądarce jest baza z niekompatybilnym schematem sprzed fixa;
 * normalne ścieżki (v1→v2→v3→v4, wszystkie z kompozytowym kluczem) nie wchodzą tu nigdy.
 */
export async function ensureStorage(): Promise<void> {
  try {
    await db.open()
  } catch {
    await db.delete()
    await db.open()
  }
}

/** Tylko dla testów — zamyka i usuwa bazę, potem odtwarza świeżą. */
export async function resetStorage(): Promise<void> {
  try {
    await db.delete()
  } catch {
    // db nie była otwarta — nic do usunięcia
  }
  await db.open()
}

export const setsRepo = {
  async list(): Promise<SavedSet[]> {
    return db.sets.orderBy('createdAt').reverse().toArray()
  },
  async save(config: ProblemSpaceConfig): Promise<void> {
    const id = config.id ?? newId()
    // Edycja istniejącego zestawu zachowuje createdAt (a przez to kolejność na liście
    // i spójność id — statystyki faktów wiążą się z id przestrzeni).
    const existing = config.id ? await db.sets.get(config.id) : undefined
    const createdAt = existing?.createdAt ?? Date.now()
    // Jawne budowanie zwykłego obiektu — bez proxy $state, bez JSON.
    const record: SavedSet = {
      id,
      name: config.name,
      operations: [...config.operations],
      left: { min: config.left.min, max: config.left.max },
      right: { min: config.right.min, max: config.right.max },
      carry: config.carry,
      divisionExact: config.divisionExact,
      bothOrders: config.bothOrders,
      createdAt,
    }
    if (config.result) record.result = { min: config.result.min, max: config.result.max }
    if (config.weights) record.weights = { ...config.weights }
    if (config.written) record.written = true
    if (config.missing && config.missing !== 'answer') record.missing = config.missing
    if (config.maxAttempts !== undefined) record.maxAttempts = config.maxAttempts
    await db.sets.put(record)
  },
  async remove(id: string): Promise<void> {
    await db.sets.delete(id)
  },
}

export const sessionsRepo = {
  async add(record: SessionRecord): Promise<SessionRecord> {
    if (!record.clientId) record.clientId = newId()
    await db.sessions.add(toPlain(record))
    return record
  },
  async list(limit = 30): Promise<SessionRecord[]> {
    return db.sessions.orderBy('date').reverse().limit(limit).toArray()
  },
  /** Nadaje i zapisuje clientId rekordowi bez niego (starsze sesje) — zwraca rekord z clientId. */
  async ensureClientId(record: SessionRecord): Promise<SessionRecord> {
    if (record.clientId) return record
    record.clientId = newId()
    if (record.id !== undefined) {
      await db.sessions.update(record.id, { clientId: record.clientId })
    }
    return record
  },
}

export const factsRepo = {
  async list(spaceId: string): Promise<FactRecord[]> {
    return db.facts.where('spaceId').equals(spaceId).toArray()
  },
  async record(problem: Problem, correct: boolean, timeMs: number, spaceId: string): Promise<void> {
    const key = problemKey(problem)
    const f: FactRecord =
      (await db.facts.get([spaceId, key])) ?? {
        spaceId,
        key,
        op: problem.op,
        left: problem.left,
        right: problem.right,
        seen: 0,
        correct: 0,
        wrong: 0,
        avgTimeMs: 0,
        lastSeenAt: 0,
        lastWrongAt: null,
      }
    f.seen += 1
    if (correct) f.correct += 1
    else {
      f.wrong += 1
      f.lastWrongAt = Date.now()
    }
    f.avgTimeMs = f.seen === 1 ? timeMs : (f.avgTimeMs * (f.seen - 1) + timeMs) / f.seen
    f.lastSeenAt = Date.now()
    await db.facts.put(f)
  },
}
