import type { User } from '@supabase/supabase-js'
import { getSupabase, handleAuthRedirect, pushSessionToCloud, signOut } from './supabase'
import { sessionsRepo } from './storage'

const LAST_SYNC_KEY = 'rachunki:last_sync'

/**
 * Reaktywny stan logowania (Svelte 5 rune). `user === null` = wylogowany.
 * `initialized` mówi, czy sesja została już przywrócona z Supabase przy starcie.
 */
export const auth: { user: User | null; initialized: boolean } = $state({
  user: null,
  initialized: false,
})

/**
 * Wypycha lokalną historię sesji do chmury przy logowaniu. Idempotentne —
 * każda sesja ma stabilny `clientId` (unique w bazie), więc wielokrotne
 * wołanie nie tworzy duplikatów. Throttling 30 s, żeby nie lać API przy
 * każdym odświeżeniu strony zalogowanego użytkownika.
 */
async function syncLocalToCloud(userId: string): Promise<void> {
  const sb = getSupabase()
  if (!sb) return
  const now = Date.now()
  // Klucz per użytkownik — dwa konta na jednym urządzeniu nie blokują się nawzajem.
  const key = `${LAST_SYNC_KEY}:${userId}`
  const last = Number(localStorage.getItem(key) ?? 0)
  if (now - last < 30_000) return
  try {
    const local = await sessionsRepo.list(100)
    for (const r of local) {
      // Starsze rekordy lokalne (sprzed wersji z sync) nie mają clientId —
      // muszą go dostać, żeby upsert po client_id był idempotentny (NULL nie
      // konfliktuje z NULL-em w unikalnym indeksie → duplikaty).
      const withId = await sessionsRepo.ensureClientId(r)
      await pushSessionToCloud(withId)
    }
    // Timestamp dopiero po udanym przejściu całej pętli — porażka w środku
    // (np. sieć) zostawi brak timestampu i sync spróbuje się przy następnym logowaniu.
    localStorage.setItem(key, String(now))
  } catch {
    // celowo bez logów — sync spróbuje ponownie przy następnym SIGNED_IN
  }
}

/** Przywraca sesję przy starcie aplikacji + nasłuchuje zmian logowania. */
export function initAuth(): void {
  const sb = getSupabase()
  if (!sb) {
    auth.initialized = true
    return
  }
  // Najpierw obsłuż ewentualny powrót z linku z e-maila (magic link) — dopiero
  // potem odczytaj sesję; setSession i tak odpali SIGNED_IN w listenerze niżej.
  void handleAuthRedirect()
    .catch(() => {})
    .then(() => sb.auth.getSession())
    .then(({ data }) => {
      auth.user = data.session?.user ?? null
      auth.initialized = true
    })
  sb.auth.onAuthStateChange((event, session) => {
    auth.user = session?.user ?? null
    // SIGNED_IN odpala się przy nowym logowaniu (OTP, Google redirect) —
    // wtedy synchronizujemy lokalną historię do chmury.
    if (event === 'SIGNED_IN' && session) void syncLocalToCloud(session.user.id)
  })
}

export async function logout(): Promise<void> {
  await signOut()
  auth.user = null
}
