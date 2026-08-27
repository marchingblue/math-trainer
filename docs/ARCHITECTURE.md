# Architektura

## Przegląd

Aplikacja to statyczny SPA (Svelte 5 + Vite + Tailwind v4) bez backendu.
Cały stan użytkownika (zestawy, historia sesji, statystyki faktów) trzymany jest
lokalnie w **IndexedDB** przez **Dexie 4**. Wszystkie działania renderowane są
przez **KaTeX** (LaTeX), co zostawia otwartą furtkę na ułamki i wyrażenia.

```
src/
├── main.ts                  # entry: font + montaż App
├── App.svelte               # maszyna stanów widoku
├── app.css                  # tokeny designu, focus ring, keyframes, @media print
├── vite-env.d.ts            # typy Vite (importy CSS)
└── lib/
    ├── domain.ts            # TYPY + generatory zadań (czysta logika)
    ├── scheduler.ts         # SimpleScheduler + AdaptiveScheduler
    ├── session.svelte.ts    # klasa Session (stan reaktywny) + computeStats
    ├── storage.ts           # Dexie: sets / sessions / facts + migracje
    ├── math.ts              # KaTeX: renderMath(), TEX_OP
    ├── router.svelte.ts     # hash-routing zakładek (#/zestawy · #/postepy · #/worksheety)
    ├── reactive-config.svelte.ts  # $state proxy configu (testy)
    ├── *.test.ts            # 44 testy (domain 7, router 3, scheduler 2, session 22, storage 10)
    └── components/
        ├── Home.svelte          # zakładki routowane haszem + lista zestawów + chipsy długości
        ├── CreatorForm.svelte   # kreator (tworzenie + edycja)
        ├── DualRange.svelte     # suwak dwuuchwytowy
        ├── Training.svelte      # ekran treningu (odpowiedź wpisywana w lukę równania)
        ├── Summary.svelte       # podsumowanie sesji
        ├── Progress.svelte      # historia per sesja (rozwijane wiersze)
        ├── SessionChart.svelte  # SVG: czas na zadanie + oś czasu
        ├── Worksheets.svelte    # wybór zestawu do druku
        ├── PrintView.svelte     # kartka do druku (styles drukowane)
        └── ProblemDisplay.svelte# KaTeX: inline / pisemne / ułamek / luka
```

## Warstwa domeny (`domain.ts`)

**Filozofia:** opisujesz *przestrzeń zadań*, nie pojedyncze działania.

```ts
interface ProblemSpaceConfig {
  name: string
  operations: Operation[]            // 'add' | 'subtract' | 'multiply' | 'divide'
  left: Range                        // zakres lewej liczby
  right: Range                       // zakres prawej liczby
  carry: CarryMode                   // 'yes' | 'no' | 'any' — przeniesienie/pożyczka
  result?: Range                     // opcjonalny limit wyniku
  weights?: Partial<Record<Operation, number>>  // wagi w mixie
  divisionExact: boolean             // dzielenie bez reszty
  bothOrders: boolean                // mnożenie w obu kolejnościach
  written?: boolean                  // zapis pisemny (kolumnowo)
  missing?: MissingMode              // 'answer' | 'operands' | 'mix' — gdzie luka
  maxAttempts?: number               // 0 = bez limitu (domyślnie 3)
}
```

- `genAdd/genSub/genMul/genDiv` — losowanie z ograniczeniami (MAX_TRIES),
- `applyMissing(cfg, p)` — ukrywa część równania wg `cfg.missing`; `Problem.answer`
  zawsze trzyma wartość szukanej liczby (przy luce w działaniu — brakujący
  składnik), a pełny wynik liczy `resultOf(p)`,
- `generateFromConfig` — **stopniowe luzowanie ograniczeń** (carry → wynik),
  żeby nigdy nie zawisnąć na niespełnialnym zestawie,
- `makeSpace(config)` → `ProblemSpace` z `generate()`,
- `problemKey(p)` = `7×9` (klasycznie) lub `7×?` / `?×9` (luka) — klucz używany
  przez scheduler i statystyki; luki mają osobne klucze, żeby nie mieszać umiejętności.

## Scheduler (`scheduler.ts`)

Interfejs `Scheduler`:
- `pick(space)` — wybór kolejnego zadania,
- `attempt(problem, correct)` — każda próba (stan w obrębie sesji),
- `record(problem, correct, timeMs)` — finalny wynik (trwały zapis do faktów).

### AdaptiveScheduler
- **niewidziane zadania najpierw** (+3) — pokrycie całej przestrzeni,
- błędy w tej sesji wracają częściej (+2 za każdy błąd, +2 jeśli ostatnia próba
  była błędna),
- historia z IndexedDB: fakt słaby historycznie (więcej błędów niż sukcesów,
  `seen >= 3`) +2; średni czas > 6 s +1,
- losuje 8 kandydatów i wybiera najlepiej ocenionego,
- `REPEAT_WINDOW = 4` — zakaz natychmiastowych powtórek tego samego klucza.

`spaceIdFor(config)` — stabilne id przestrzeni: `config.id` dla zapisanych
zestawów, hash sygnatury dla ad-hoc (statystyki faktów nie mieszają się między
różnymi konfiguracjami).

## Sesja (`session.svelte.ts`)

`Session` — klasa ze stanem reaktywnym Svelte 5 (`$state`):
`current`, `index`, `attempts`, `revealed`.

`submit(raw)` → maszyna stanów:
- `'wrong'` — zła odpowiedź, to samo zadanie (próby rosną),
- `'revealed'` — próby wyczerpane (`attempts >= maxAttempts`), pokazana odpowiedź,
- `'next'` — poprawnie, wylosowane następne zadanie,
- `'finished'` — koniec sesji.

Każde zadanie zapisuje `ProblemResult`:
`problem, attempts, correct, solvedOn, timeMs, guesses[]` (wszystkie wpisane
odpowiedzi — podstawa szczegółowego podsumowania i historii).

`maxAttempts = 0` → `Infinity` (ćwiczy aż do skutku, bez reveal).
`computeStats(results)` → zagregowane statystyki (poprawność, czasy, per-op,
błędne próby, „do powtórki").

## Storage (`storage.ts`)

Baza Dexie `rachunki`, 3 tabele:

| Tabela | Klucz | Zawartość |
|---|---|---|
| `sets` | `id, createdAt` | zapisane zestawy; edycja zachowuje `id` + `createdAt` |
| `sessions` | `++id, date` | historia sesji + `results[]` per zadanie |
| `facts` | `[spaceId+key]` | statystyki faktu: seen/correct/wrong/avgTimeMs/lastWrongAt |

- **Migracje v1→v4** — schemat faktów z kluczem kompozytowym; wersje 2–4 deklarują
  identyczny schemat (Dexie nie wspiera zmiany klucza głównego),
- `ensureStorage()` — otwarcie przy starcie, fallback do odtworzenia bazy,
- `toPlain()` — głęboka kopia przez JSON, bo IndexedDB nie klonuje proxy `$state`,
- `resetStorage()` — tylko dla testów.

## User flow

```
Home (Zestawy) ──▶ Kreator ──▶ zapisane zestawy
     │ Play
     ▼
Trening ──▶ Podsumowanie ──▶ Jeszcze raz / Inne zestawy
     │ (sesja automatycznie zapisywana do IndexedDB)
     ▼
Postępy: tabela sesji ▶ rozwiń ▶ wykres + każde zadanie
Worksheety: zestaw + liczba ▶ kartka do druku (Ctrl+P / PDF)
```

## Design system (`app.css`)

- **Paleta** (w duchu pi.dev — badana na prawdziwym CSS pi.dev):
  `canvas #13151b`, `panel #181b22`, `panel-soft #1d2028`, `edge #262a33`,
  `edge-soft #21242c`,
- **Akcent:** `accent #7886ad` (teksty/bordery/paski) + `accent-strong #5d6b8c`
  (wypełnienia z białym tekstem — kontrast 5.32:1, WCAG AA),
- **Font:** Bricolage Grotesque (jeden uniformowy: sans/mono/serif),
- **Interakcje:** ślizgająca się pigułka zakładek (mierzona `offsetLeft/Width`),
  shake przy błędzie, KaTeX wszędzie,
- **A11y:** focus ring w akcencie; pole odpowiedzi w treningu ma klasę
  `.no-focus-ring` (zero outline — nawet przeglądarkowy UA; reguła nielayerowana
  wygrywa z Tailwindem i UA stylesheet),
- **Druk:** `@media print` ukrywa `.no-print`.

## Testy (Vitest + fake-indexeddb)

- `domain.test.ts` — zadania z luką: spójność równań dla wszystkich operacji,
  mix pozycji luki, klucze faktów, integracja z sesją,
- `scheduler.test.ts` — zakaz natychmiastowych powtórek,
- `session.test.ts` — submit() we wszystkich ścieżkach, maxAttempts (w tym `0`),
  statystyki, guesses,
- `storage.test.ts` — roundtrip proxy `$state` → IndexedDB, `maxAttempts: 0`
  przetrwany (test deterministyczny — wybór po unikalnej nazwie), edycja
  zachowuje id/createdAt, tryb `missing`, wyniki per zadanie, migracja v2→v4.

Walidacja: `npm run check` (svelte-check + tsc — 0 błędów), `npm test`,
`npm run build`.
