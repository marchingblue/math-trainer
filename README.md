# Rachunki — trening arytmetyki w pamięci

Aplikacja do nauki dodawania, odejmowania, mnożenia i dzielenia w pamięci. Jedno
zadanie na ekran, natychmiastowa informacja zwrotna, pełna personalizacja zestawów
i statystyki postępów. W 100% po stronie klienta — działa na dowolnym statycznym
hostingu (GitHub Pages, Cloudflare Pages).

**Live:** <https://marchingblue.github.io/math-trainer/>

Zakładki mają własne adresy (hash-routing): `#/zestawy`, `#/postepy`, `#/worksheety` —
można linkować bezpośrednio, a back/forward przeglądarki przełącza widoki.

---

## Funkcje

### Kreator zestawów
Zamiast gotowych paczek — definiujesz **przestrzeń zadań** deklaratywnie:
- operacje: `+` `−` `×` `÷` (mix z wagami, np. 60% dodawanie / 40% odejmowanie),
- zakresy lewej i prawej liczby (suwaki dwuuchwytowe),
- przeniesienie / pożyczka (`Tak`, `Nie`, `Obojętnie`),
- limit wyniku,
- dzielenie tylko bez reszty, mnożenie w obu kolejnościach (`7×4` i `4×7`),
- działania pisemne (kolumnowo, jak w zeszycie — KaTeX),
- **brakująca liczba**: wynik / luka w działaniu (`20 + … = 26`) / mix —
  trening szukania niewiadomej i zależności między liczbami,
- limit prób: domyślnie 3, opcjonalnie **bez limitu** (ćwiczy aż do skutku),
- podgląd na żywo — każdy suwak od razu zmienia przykłady.

Zestawy można zapisywać, edytować i usuwać. Edycja zachowuje `id` zestawu,
więc statystyki faktów się nie zrywają.

### Trening
- odpowiedź wpisujesz **wprost w lukę równania** (`20 + ▭ = 26`), nie w osobne pole,
- auto-zatwierdzenie: wpisujesz tyle cyfr, ile ma odpowiedź → submit sam,
- błąd: subtelny shake, pole się czyści (bez komunikatów),
- po wyczerpaniu prób pokazywana jest odpowiedź, potem następne zadanie,
- **scheduler adaptacyjny**: niewidziane zadania najpierw, słabe (błędy w tej
  sesji i w historii z IndexedDB) wracają częściej,
- podsumowanie: poprawność, czasy, per-działanie, „do powtórki" oraz każde
  zadanie z osobna (czas, próby, wszystkie wpisane odpowiedzi).

### Postępy
- historia sesji w tabeli (monospace),
- rozwijane wiersze: **wykres gładkości** (czas na każde zadanie, oś czasu po
  lewej, zielone/czerwone punkty) + lista zadań ze szczegółami.

### Worksheety
- kartki z działaniami do wydruku / PDF (`window.print()`),
- tryb pisemny: zapis kolumnowy z linią na odpowiedź,
- bez imienia i zbędnych nagłówków na kartce.

## Stack

| Warstwa | Technologia |
|---|---|
| Framework | Svelte 5 (runes) + TypeScript |
| Build | Vite 8 |
| Style | Tailwind CSS 4 (`@theme` tokeny) |
| Baza danych | Dexie 4 (IndexedDB) — lokalna, bez backendu |
| Konto i statystyki w chmurze | Supabase (Auth + Postgres, RLS) |
| Matematyka | KaTeX (render LaTeX) |
| Ikony | lucide-svelte |
| Font | Bricolage Grotesque (fontsource) |
| Testy | Vitest 4 + fake-indexeddb (44 testy) |

Szczegóły architektury: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## Logowanie i statystyki w chmurze (Supabase)

Aplikacja działa w pełni offline, ale po zalogowaniu wyniki synchronizują się
z Supabase (Auth + tabela `sessions` w Postgres) i są dostępne na każdym
urządzeniu.

- **Logowanie:** e-mail z kodem (OTP) **albo linkiem** (magic link — kliknięcie
  wraca do aplikacji i loguje automatycznie), ewentualnie Google OAuth (redirect).
- **Sync:** każda sesja ma stabilny `clientId` (unikalny w bazie) — synchronizacja
  jest idempotentna, wielokrotne logowanie nie tworzy duplikatów. Lokalna
  historia wypycha się do chmury automatycznie przy logowaniu (throttling 30 s).
- **Bezpieczeństwo:** dostęp do sesji ograniczony polityką RLS
  (`auth.uid() = user_id`) — każdy widzi tylko swoje wyniki.

### Konfiguracja od zera

```bash
# 1. utwórz projekt w https://supabase.com, potem:
cp .env.example .env   # uzupełnij URL projektu i klucz publishable (sb_publishable_...)

# 2. tabela + RLS (SQL Editor w dashboardzie lub psql):
#    skrypt: docs/supabase-schema.sql

# 3. Authentication → URL Configuration:
#    Site URL: https://marchingblue.github.io/math-trainer/
#    Redirect URLs: https://marchingblue.github.io/math-trainer/**, http://localhost:5173/**
#
# 3a. Authentication → Emails → Templates → „Magic Link":
#     Domyślny szablon ma TYLKO link ({{ .ConfirmationURL }}), więc mail nie
#     zawiera 6-cyfrowego kodu, na który czeka aplikacja. Dodaj {{ .Token }}, np.:
#       <p>Twój kod: <b>{{ .Token }}</b></p>
#       <p><a href="{{ .ConfirmationURL }}">Albo kliknij, aby zalogować</a></p>
#
# 4. Google OAuth (opcjonalnie): Authentication → Providers → Google,
#    z client ID/secret z Google Cloud Console. Bez tego przycisk Google zwróci błąd.
```

> **Uwaga:** `.env` jest w `.gitignore` — `npm run build` **wymaga** lokalnego
> `.env` (wartości są wbudowywane do bundla w czasie budowy). Bez `.env`
> aplikacja działa w trybie offline (bez logowania).

## Rozwój

```bash
npm install          # albo bun install
npm run dev          # dev server (http://localhost:5173)
npm run check        # svelte-check + tsc
npm test             # vitest (44 testy)
npm run build        # budowa do dist/
npm run preview      # podgląd produkcyjnego buildu
```

## Deployment

Aplikacja jest statyczna — cały stan siedzi w IndexedDB przeglądarki, więc hosting
nie potrzebuje backendu.

### GitHub Pages (przez gh CLI)

```bash
# 0. pierwszy raz: zainicjuj repo i zrób pierwszy commit
#    (dopiero wtedy gh repo create --push ma co wypchnąć)
git init -b main
git add -A && git commit -m "init"

# 1. zbuduj (base: './' w vite.config — działa na subścieżce)
npm run build

# 2. utwórz repo i wypchnij źródła
gh repo create math-trainer --public --source=. --push

# 3. wrzuć zbudowaną aplikację na branch gh-pages
#    (jeśli `git rm -rf .` wywali się na cache node_modules/.vite,
#    użyj wariantu z worktree poniżej)
git checkout --orphan gh-pages
git rm -rf .
cp -r dist/. .
git add -A && git commit -m "deploy"
git push origin gh-pages

# 3b. wariant z worktree (nie rusza working tree, omija uszkodzony cache):
#   git worktree add -b gh-pages /tmp/gh-pages-deploy
#   cd /tmp/gh-pages-deploy && rm -rf * && cp -r /path/to/dist/. .
#   git add -A && git commit -m "deploy" && git push origin gh-pages
#   cd /path/to/repo && git worktree remove /tmp/gh-pages-deploy

# 4. wróć na main (gh-pages ma tylko pliki dist)
git checkout main

# 5. włącz Pages wskazując na gh-pages
gh api repos/marchingblue/math-trainer/pages -X POST \
  -f "source[branch]=gh-pages" -f "source[path]=/"
```

Aplikacja dostępna pod `https://marchingblue.github.io/math-trainer/`
(zawsze z końcowym `/` — względne ścieżki assetów tego wymagają).

> Jeśli POST zwróci `409`, Pages jest już włączone — pomiń ten krok
> (albo użyj `-X PUT` do aktualizacji konfiguracji).

> **Uwaga:** `dist/` i `node_modules/` są w `.gitignore` — na gh-pages wrzucamy
> skopiowaną zawartość `dist/`, nie pliki źródłowe.
