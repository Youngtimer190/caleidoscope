# CaleidoScope — menedżer zadań w pracy

Nowoczesna aplikacja do zarządzania zadaniami z naciskiem na UX. Kanban, widok „Dziś”, pełna lista, archiwum z serią dni — dane trzymane w **Supabase (PostgreSQL)** z autoryzacją użytkowników.

## Stack

- **React 18** + **Vite 6**
- **Tailwind CSS v4** (motyw jasny/ciemny)
- **@hello-pangea/dnd** — przeciągnij i upuść (drag & drop)
- **lucide-react** — ikony
- **@supabase/supabase-js** — backend + Auth
- Dane w **Supabase** (RLS per użytkownik), motyw w `localStorage`

## Szybki start

### 1. Instalacja

```bash
npm install
```

### 2. Konfiguracja Supabase

1. **Utwórz projekt** w [Supabase Dashboard](https://supabase.com/dashboard) (lub użyj istniejącego).
2. W **Settings → API** skopiuj:
   - **Project URL** (np. `https://abcdef.supabase.co`)
   - **anon public** key
3. Skopiuj plik przykładowy i wypełnij wartościami:

```bash
cp .env.example .env
```

Edytuj `.env`:
```env
VITE_SUPABASE_URL=https://twój-projekt.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

4. W Supabase Dashboard → **SQL Editor** → New Query, wklej zawartość `supabase/schema.sql` i uruchom (Run). To utworzy tabelę `tasks` z RLS i triggerami.

5. **(Tylko do testów)** W Supabase → **Authentication → Providers → Email** wyłącz **Confirm email**. W przeciwnym razie nowo zarejestrowany użytkownik musi kliknąć link w mailu, by się zalogować.

### 3. Uruchomienie

```bash
npm run dev     # otwiera http://localhost:5173
```

Build produkcyjny:

```bash
npm run build   # wynik w dist/
npm run preview
```

## Funkcje

- **Tablica kanban** — 3 kolumny (Do zrobienia / W trakcie / Zrobione), drag & drop zadań między kolumnami i zmiana kolejności.
- **Widok „Dziś”** — zaległe, na dziś, wkrótce 7 dni, bez terminu.
- **Wszystkie zadania** — filtr po statusie + globalne wyszukiwanie (`/`).
- **Archiwum** — ukończone zadania + statystyki (łącznie, w tym tygodniu, seria dni).
- **Karta zadania** — priorytet, termin (z kolorowym kodem przeterminowania), etykiety, podzadania, osoba odpowiedzialna, opis.
- **Modal dodawania/edycji** — szybkie ustawienia terminu i priorytetu, podzadania, etykiety.
- **Autentykacja** — rejestracja/logowanie email+hasło, wylogowanie (TopBar), dane izolowane per użytkownik (RLS).
- **Motyw jasny/ciemny**, **powiadomienia (toasty)**, skróty klawiszowe, responsywność.

## Skróty klawiszowe

| Skrót | Akcja |
|-------|-------|
| `n` | Nowe zadanie |
| `/` | Fokus na wyszukiwarkę |
| `Esc` | Zamknięcie modala / czyszczenie wyszukiwania |

## Struktura bazy (skrótowo)

Tabela `public.tasks` (per-user, RLS):

| Kolumna | Typ | Opis |
|---------|-----|------|
| `id` | uuid | PK, `gen_random_uuid()` |
| `user_id` | uuid | FK → `auth.users`, RLS `auth.uid() = user_id` |
| `title` | text | Tytuł zadania |
| `description` | text | Opis |
| `status` | text | `todo` / `inprogress` / `done` |
| `priority` | text | `high` / `medium` / `low` |
| `due_date` | date | Termin (nullable) |
| `tags` | text[] | Tablica etykiet |
| `assignee` | text | Osoba odpowiedzialna |
| `subtasks` | jsonb | `[{id,title,done}]` |
| `position` | int | Kolejność w kolumnie |
| `created_at` | timestamptz | Automatyczny |
| `completed_at` | timestamptz | Ustawiane przez trigger przy `status='done'` |

Trigger `trg_tasks_completed_at` aktualizuje `completed_at`. Trigger `trg_tasks_position` nadaje auto-position przy INSERT.

## Uwagi

- Motyw (jasny/ciemny) zapisywany lokalnie w `localStorage` kluczem `taskflow.theme`.
- Przycisk **Wyloguj** w TopBar (ikona wylogowania obok awatara).
- Email użytkownika widoczny w Sidebarze (pod logo).
- Po zalogowaniu tablica startuje pusta — brak migracji danych demo z `localStorage` (zgodnie z decyzją).
- Produkcja: w Supabase Auth włącz z powrotem **Confirm email** dla bezpieczeństwa.

## Pliki konfiguracyjne

- `.env.example` — szablon zmiennych środowiskowych (bez wrażliwych danych)
- `supabase/schema.sql` — DDL + RLS + triggery do wklejenia w SQL Editor
- `src/lib/supabase.js` — klient Supabase + mapowanie snake_case ↔ camelCase
- `src/auth/AuthContext.jsx` — `AuthProvider`, `useAuth`
- `src/auth/AuthScreen.jsx` — ekran logowania/rejestracji