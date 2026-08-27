/**
 * Minimalistyczny router na hashach (#/postepy) — GitHub Pages to statyczny
 * hosting bez rewrite'ów serwerowych, więc ścieżki przez history API odpadają.
 * Zakładki ekranu głównego są deep-linkowalne:
 *   #/zestawy (domyślnie) · #/postepy · #/worksheety
 */

export type TabRoute = 'sets' | 'progress' | 'worksheets'

const SLUG_TO_TAB: Record<string, TabRoute> = {
  '': 'sets',
  zestawy: 'sets',
  postepy: 'progress',
  worksheety: 'worksheets',
}

const TAB_TO_SLUG: Record<TabRoute, string> = {
  sets: 'zestawy',
  progress: 'postepy',
  worksheets: 'worksheety',
}

/** Parsuje hash ('#/postepy') do zakładki; pusty/nieznany → 'sets'. Testowalny bez okna. */
export function parseHash(hash: string): TabRoute {
  const slug = hash.replace(/^#\/?/, '').replace(/[/?].*$/, '')
  return SLUG_TO_TAB[slug] ?? 'sets'
}

function currentTab(): TabRoute {
  if (typeof window === 'undefined') return 'sets'
  return parseHash(window.location.hash)
}

/** Reaktywny stan aktywnej zakładki — współdzielony między Home i przeglądarką. */
export const route = $state<{ tab: TabRoute }>({ tab: currentTab() })

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    route.tab = parseHash(window.location.hash)
  })
}

/** Zmienia zakładkę i adres URL — back/forward przeglądarki przełącza zakładki. */
export function navigate(tab: TabRoute): void {
  if (typeof window === 'undefined') {
    route.tab = tab
    return
  }
  const target = `#/${TAB_TO_SLUG[tab]}`
  if (window.location.hash === target || parseHash(window.location.hash) === tab) {
    // już tam jesteśmy (np. pierwszy load bez hash) — tylko zsynchronizuj stan
    route.tab = tab
    return
  }
  window.location.hash = target // listener hashchange zaktualizuje route.tab
}
