import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { SessionRecord } from './storage'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Czy aplikacja ma skonfigurowanego Supabase (brak env = tryb offline). */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

let _client: SupabaseClient | null = null
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null
  if (!_client) _client = createClient(supabaseUrl!, supabaseAnonKey!)
  return _client
}

// ---------------------------------------------------------------- auth

export async function sendOtp(email: string): Promise<{ error: Error | null }> {
  const sb = getSupabase()
  if (!sb) return { error: new Error('Supabase nie jest skonfigurowane.') }
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })
  return { error }
}

export async function verifyOtp(email: string, token: string) {
  const sb = getSupabase()
  if (!sb) return { data: null, error: new Error('Supabase nie jest skonfigurowane.') }
  return sb.auth.verifyOtp({ email, token, type: 'email' })
}

export async function signInWithGoogle(): Promise<{ error: Error | null }> {
  const sb = getSupabase()
  if (!sb) return { error: new Error('Supabase nie jest skonfigurowane.') }
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}${window.location.pathname}` },
  })
  return { error }
}

export async function signOut(): Promise<void> {
  const sb = getSupabase()
  if (!sb) return
  await sb.auth.signOut()
}

async function currentUserId(): Promise<string | null> {
  const sb = getSupabase()
  if (!sb) return null
  const { data } = await sb.auth.getUser()
  return data.user?.id ?? null
}

// ------------------------------------------------------------ cloud stats

/**
 * Wypycha rekord sesji do tabeli `sessions` w Supabase (user_id = zalogowany).
 * Upsert po `client_id` — stabilne ID generowane lokalnie, więc wielokrotna
 * synchronizacja (np. przy każdym logowaniu) nie tworzy duplikatów.
 */
export async function pushSessionToCloud(record: SessionRecord): Promise<boolean> {
  const sb = getSupabase()
  const userId = await currentUserId()
  // Bez clientId upsert po client_id nie zadziała (NULL nigdy nie konfliktuje) —
  // wywołujący musi najpierw przejść przez sessionsRepo.ensureClientId/add().
  if (!sb || !userId || !record.clientId) return false
  const { error } = await sb.from('sessions').upsert(
    {
      user_id: userId,
      client_id: record.clientId,
      date: new Date(record.date).toISOString(),
      set_name: record.setName,
      config: record.config,
      length: record.length,
      total: record.total,
      correct: record.correct,
      first_try: record.firstTry,
      avg_time_ms: record.avgTimeMs,
      best_time_ms: record.bestTimeMs,
      total_time_ms: record.totalTimeMs,
      results: record.results,
    },
    { onConflict: 'client_id' },
  )
  return !error
}

interface CloudSessionRow {
  id: number
  client_id: string | null
  date: string
  set_name: string
  config: SessionRecord['config']
  length: number
  total: number
  correct: number
  first_try: number
  avg_time_ms: number
  best_time_ms: number
  total_time_ms: number
  results: SessionRecord['results']
}

function mapCloudRow(row: CloudSessionRow): SessionRecord {
  return {
    id: row.id,
    clientId: row.client_id ?? undefined,
    date: new Date(row.date).getTime(),
    setName: row.set_name,
    config: row.config,
    length: row.length,
    total: row.total,
    correct: row.correct,
    firstTry: row.first_try,
    avgTimeMs: row.avg_time_ms,
    bestTimeMs: row.best_time_ms,
    totalTimeMs: row.total_time_ms,
    results: row.results ?? [],
  }
}

/** Pobiera historię sesji zalogowanego użytkownika z chmury (najnowsze pierwsze). */
export async function fetchCloudSessions(limit = 30): Promise<SessionRecord[]> {
  const sb = getSupabase()
  const userId = await currentUserId()
  if (!sb || !userId) return []
  const { data, error } = await sb
    .from('sessions')
    .select('*')
    .order('date', { ascending: false })
    .limit(limit)
  if (error || !data) return []
  return (data as unknown as CloudSessionRow[]).map(mapCloudRow)
}
