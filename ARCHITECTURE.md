# ARCHITECTURE — CaleidoScope (v4)

Task management PWA ("CaleidoScope · Zarządzanie zadaniami", package name `taskflow`).
React SPA with a Kanban board + list/calendar views, drag-and-drop, sticky notes,
and a multi-user backend on Supabase (PostgreSQL + RLS). UI text is in Polish;
all code identifiers are in English.

## 1) Tech Stack

| Layer        | Technology |
|--------------|------------|
| Build        | Vite 6 (`vite.config.js`), `@vitejs/plugin-react` |
| UI framework | React 18.3 (`.jsx`), `React.StrictMode` |
| Routing      | `react-router-dom` 7 (`BrowserRouter`) |
| Styling      | Tailwind CSS 4 (`@tailwindcss/vite`), `src/index.css` |
| Icons        | `lucide-react` 0.454 |
| Drag & drop  | `@hello-pangea/dnd` 17 (`Draggable` / `Droppable`) |
| Backend      | Supabase (`@supabase/supabase-js` 2.45) — Postgres + Auth + RLS |
| PWA          | `vite-plugin-pwa` + `@vite-pwa/assets-generator` |
| Edge Function| Supabase Functions `delete-account` + `send-reminders` (TypeScript) |
| Testing (dev)| Playwright (`datetest*.mjs`, not part of the app) |

Key env vars (`.env`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
(`VITE_SUPABASE_SERVICE_ROLE` is referenced by the delete-account Edge Function).
Build script: `vite build`. No TypeScript type-check step in build.

Edge Function secrets are deployed via `supabase secrets set --env-file <file>`
(`--yes` to confirm in agent mode) and read from `Deno.env`, NOT from `.env`.
Names: `SUPABASE_URL` (wbudowane, nie trzeba ustawiać), `SERVICE_ROLE_KEY`,
`ANON_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
Uwaga: nazwy sekretów NIE mogą zaczyna się od `SUPABASE_` (zastrzeżone prefix) —
stąd `SERVICE_ROLE_KEY` / `ANON_KEY` zamiast `SUPABASE_SERVICE_ROLE_KEY`.

## 2) File-by-File Purpose & Connections

### Entry & App shell
- **`index.html`** — Vite entry. `<title>CaleidoScope …</title>`, `<div id="root">`,
  loads `/src/main.jsx`. Favicon / apple-touch-icon links, Inter font preconnect.
- **`src/main.jsx`** — Boots the app: `createRoot(...).render(<BrowserRouter><AuthProvider><UIProvider><App /></UIProvider></AuthProvider></BrowserRouter>)`.
  Calls `navigator.storage.persist()` to keep localStorage (incl. Supabase session)
  from being cleared.
- **`src/App.jsx`** — Root component + router. Renders `<Routes>`:
  - `/reset-password` → `ResetPasswordView` (works without login).
  - `*` → `AuthScreen` when no user, else `<ProjectProvider userId={user.id}><AppInner/></ProjectProvider>`.
  - `AppInner` lays out the shell: `<Sidebar>`, `<main>` containing `<TopBar>` + active view,
    `<MobileNav>` (bottom bar for `<md`), global modals, and `<Toasts>`.
  - Global `keydown` handler: `n` opens the new-task editor (outside inputs).
  - Helpers: `isTypingTarget`, `MobileNav`, `AuthLoading`, `DataLoading`.
- **`vite.config.js`** (40 lines) — Vite + React + Tailwind + PWA plugins.

### Global state (UI layer) — `src/ui.jsx`
Single provider wiring four contexts used app-wide:
- **Theme** (`useTheme`) — toggles `.dark` class on `document.documentElement`;
  persisted under `taskflow.theme`; respects `prefers-color-scheme`.
- **Nav** (`useNav`) — current `view` (`board`/`today`/`all`/`archive`) + `search`/`setSearch`.
- **Toast** (`useToast`) — `toast(message, tone)` / `dismissToast(id)`; auto-dismiss 3.2s.
- **Editor** (`useEditor`) — `editorTask` (a task object, `{ _new: true }` for new,
  `null` = closed). `openEditor`/`closeEditor`.
- `useEscape(handler)` — helper hook (Esc closes modals).

### Auth — `src/auth/`
- **`AuthContext.jsx`** — `AuthProvider` manages `session`/`user`/`loading` via
  `supabase.auth.getSession()` + `onAuthStateChange`. Handles iOS background token
  refresh on `visibilitychange`/`pageshow` (BFCache). Exposes `signUp`, `signIn`,
  `signOut`, `resetPassword`, `deleteAccount`. `deleteAccount` POSTs to the
  `delete-account` Edge Function with the session access token. `useAuth()` consumer hook.
- **`AuthScreen.jsx`** — Login / signup / reset-password screen (`<form>`,
  `#auth-title`). Calls `useAuth` actions and `useToast`.

### Data store — `src/store.jsx` (1154 lines, the core)
`ProjectProvider({ userId })` + `useProject()`. Two `useReducer`s:
- **tasks** (`reducer`) — actions: `init/add/update/delete/setStatus/setArchive/
  toggleSub/reorder/reset`. `reorder` moves a task between status columns and updates
  its `status`.
- **stickyNotes** (`stickyNotesReducer`) — `init/add/update/delete/reorder` with
  per-column `positionX/Y` recalculation (baseY 20, spacing 100).

Loading: on `userId` change, `loadTasks()` (`.from('tasks').eq('user_id', userId)`)
and `loadStickyNotes()` (`.from('sticky_notes').…`). When `userId` is null → empty
state, no DB calls.

**Optimistic mutations** (all accept optimistic `t-*` / `sn-*` IDs and resolve them
to real DB UUIDs via `optimisticIdMap.current` with a DB-by-title/content fallback):
`addTask`, `updateTask`, `deleteTask`, `setStatus`, `archiveTask`, `toggleSub`,
`onDragEnd` (task DnD, converts render index by subtracting sticky-note count),
`handleStickyNoteDragEnd` (sticky DnD), `addStickyNote`, `updateStickyNote`,
`deleteStickyNote`, `moveStickyNote`. `reset`/`clearAllData` wipe local state
(after account deletion). Errors re-fetch from DB to restore consistency.

Exported config used across components:
- `STATUSES` / `STATUS_MAP` (`todo`/`inprogress`/`done`)
- `STICKY_COLORS` / `STICKY_COLOR_MAP` (8 colors)
- `PRIORITIES` / `PRIORITY_KEYS` / `PRIORITY_ACCENT` (`high`/`medium`/`low`)
- `uid(prefix)` — optimistic ID generator
- `groupByStatus(tasks)` — groups non-archived tasks by status (used by views)
- `tagCounts(tasks)` — tag popularity counts

### Supabase data layer — `src/lib/supabase.js`
- Creates the Supabase client (throws if env vars missing).
- Row↔model mappers: `toTask`/`toTasks` (snake_case → camelCase), `toRow` (model → DB row),
  `toStickyNote`/`toStickyNotes`, `toStickyRow`.

### Shared components — `src/components/`
- **`Sidebar.jsx`** — nav links (board/today/all/archive) + counts
  (`useProject`, `groupByStatus`, `useNav`, `useEditor`, `useAuth`, `isToday`).
- **`TopBar.jsx`** — search input, "new task" button, theme toggle, user menu,
  sign-out, delete-account trigger. Own `keydown` + click-outside handling.
- **`Column.jsx`** — one Kanban column: wraps `Droppable`, renders `TaskCard`s and
  `StickyNote`s; `+` button adds a sticky note; tracks rect for cross-column DnD.
- **`TaskCard.jsx`** — draggable task card: inline complete/archive/delete confirm modals,
  subtask count, chips (`DueChip`/`PriorityChip`).
- **`TaskRowCard.jsx`** — list-view row variant: complete, unarchive, delete, subtasks.
- **`StickyNote.jsx`** — draggable sticky note: inline delete confirm, color picker,
  editable content, click-outside handling.
- **`StickyNoteModal.jsx`** — sticky note editor (color picker + content save/remove).
- **`TaskModal.jsx`** — full task editor (title, description, status, priority, due
  dates, tags, assignee, subtasks).
- **`CalendarFilter.jsx`** — month/day date filter.
- **`chips.jsx`** — `DueChip`, `PriorityChip` (uses `PRIORITIES`, date utils).
- **`ConfirmDeleteModal.jsx`** / **`DeleteAccountModal.jsx`** — portal-based confirm dialogs.
- **`EmptyState.jsx`** — placeholder for empty lists.
- **`Toasts.jsx`** — renders `useToast().toasts`.

### Web Push — `src/lib/push.js`, `src/sw.ts`, `src/components/PushPrompt.jsx`
- **`src/lib/push.js`** — `subscribe()` (await `navigator.serviceWorker.ready` →
  `pushManager.subscribe({ userVisibleOnly, applicationServerKey: VITE_VAPID_PUBLIC_KEY })` →
  zapis w `push_subscriptions`), `unsubscribe()`, `getActiveSubscription()`,
  `getStoredSubscription()`, `isSubscribed()`, `isPushSupported()`, `detectPlatform()`.
- **`src/sw.ts`** — Service Worker bundle'owany przez `vite-plugin-pwa` (`injectManifest`,
  `srcDir: 'src'`, `filename: 'sw.ts'` → `dist/sw.js`). `precacheAndRoute` (9 pozycji)
  + SPA fallback (`createHandlerBoundToURL('/')`), CacheFirst dla obrazków storage,
  StaleWhileRevalidate dla `/v1/` API. Listener `push` → `showNotification` z akcjami
  `open`/`close`; `notificationclick` → `clients.openWindow('/task/:id')` lub `focus()`.
  Browser deszyfruje push automatycznie (klucze subskrypcji) — bez `vapidKeys` w showNotification.
- **`src/components/PushPrompt.jsx`** — snackbar zachęcający do włączenia push; pojawia się
  raz (gdy push wspierany + brak subskrypcji + zalogowany), przycisk „Włącz” → `subscribe()`.
  Oczekuje na `navigator.serviceWorker.ready` przed sprawdzeniem `pushManager` (na iOS push
  staje się dostępny dopiero po rejestracji SW — inaczej pasek się nie pokazuje).
- **`src/components/PushSettingsModal.jsx`** — modal z menu ustawień (`TopBar`): status
  „Włączone/Wyłączone” + ręczne „Włącz/Wyłącz powiadomienia” (`subscribe`/`unsubscribe`) z
  informacją o błędzie. Zapas droga, gdy automatyczny snackbar jest niedostępny (iOS).

### Views — `src/views/`
- **`BoardView.jsx`** — Kanban: columns via `groupByStatus`, `Droppable` per column,
  handles task + sticky drag end.
- **`TodayView.jsx`** — tasks due today.
- **`AllTasksView.jsx`** — full list (`TaskRowCard`s).
- **`ArchiveView.jsx`** — archived tasks (unarchive support).
- **`ResetPasswordView.jsx`** — password reset callback page.

### Utils & styles
- **`src/utils.js`** — date helpers (`formatDate`, `formatDateRange`, `isOverdue`,
  `isOverdueRange`, `isToday`, `isTodayRange`, `addDays`, `todayISO`) +
  task helpers (`initials`, `avatarColor`).
- **`src/index.css`** — global styles + Tailwind directives + CSS variables
  (navy palette, light/dark theme tokens).

### Backend (Supabase)
- **`supabase/schema.sql`** — `public.tasks` and `public.sticky_notes` tables with
  RLS owner-access policies, indexes, and triggers: auto `position` on insert,
  `completed_at` sync on status change, `updated_at` on sticky update.
- **`supabase/functions/delete-account/index.ts`** — Edge Function that removes the
  user from auth (called by `AuthContext.deleteAccount`).
- **`supabase/functions/task-reminder/index.ts`** — Edge Function, **jedyny
  harmonogramista** (model FitPlanner). Akcje: `subscribe` (upsert
  push_subscriptions), `schedule` (insert push_schedules → 202 +
  `EdgeRuntime.waitUntil(waitAndSend(...))`), `cancel` (flaga `cancelled` z powodem
  w logach), `resume` (wewnętrzne ogniwo łańcucha, **tylko service_role**, 401
  dla każdego innego tokena), `status`. Długa przerwa = łańcuch: śpi `MAX_SLEEP_MS`
  (90 s), sprawdza `cancelled`, hop do siebie z `action:'resume'`. Push przez
  `esm.sh/web-push@4.0.0` (npm: spada w Deno). `sent_at` tylko gdy `sent > 0`.
  Autoryzacja: `resolveUser()` przez anon key (JWT użytkownika), `resume` przez
  service_role. Brak pg_cron / triggera / `net.http_post`.
- **`supabase/functions/send-reminders/index.ts`** — STARA funkcja (native
  pipeline). Trzyma do zielonych testów cutover (krok 7.6), potem usunąć.
- **`supabase/migrations/20250101000000_push_reminders.sql`** — `tasks.reminder_at` /
  `reminder_sent_at`, tabela `public.push_subscriptions` (RLS owner-access),
  indeks `tasks_reminder_idx`. (`push_subscriptions` dostaje dodatkowo kolumny
  `endpoint` + `last_used_at` i trigger wypełniający `endpoint` z `subscription`
  w migracji `20250101000200`.)
- **`supabase/migrations/20250101000100_push_reminders_trigger.sql`** — funkcja
  `public.run_reminders()` (SECURITY DEFINER, woła `net.http_post` do Edge
  `send-reminders`) + harmonogram `cron.schedule('task-reminders','* * * * *')`.
  **Trigger natywny:** `pg_cron` → `run_reminders()` → `net.http_post` → Edge
  → `web-push`. `pg_net` + `pg_cron` włączone w Dashboard → Extensions; wykonanie
  `pg_cron` zweryfikowane empirycznie (job odświeża dane co minutę).
- **`supabase/migrations/20250101000200_push_schedules.sql`** — tabela
  `public.push_schedules` (RLS owner-access, indeks na `ends_at where cancelled =
  false`), kolumny `endpoint`/`last_used_at` + trigger `push_sub_endpoint_fill`
  w `push_subscriptions`, oraz cutover: `cron.cancel('task-reminders')` +
  `drop function public.run_reminders()` (stary pipeline wyłączony).

### Config & misc
- **`vercel.json`**, **`.env`**, **`.gitignore`**, **`README.md`** — deployment,
  env, ignore rules, docs.
- **`datetest.html`** / **`src/datetest-entry.jsx`** / **`datetest4.mjs`** /
  **`datetest4.mjs`** — throwaway Playwright test harness (not part of the app).

## Core Data Flow
1. `main.jsx` mounts `<BrowserRouter>` → `AuthProvider` (Supabase session) →
   `UIProvider` (theme/nav/toast/editor contexts) → `App`.
2. `App` checks auth: no user → `AuthScreen`; else `<ProjectProvider userId={user.id}>`.
3. `ProjectProvider` loads tasks + sticky notes from Supabase on `userId` change and
   exposes the `useProject()` API (optimistic mutations).
4. `AppInner` renders `Sidebar` + `TopBar` + the active view (`BoardView`/`TodayView`/
   `AllTasksView`/`ArchiveView`) selected via `useNav().view`.
5. Views read `useProject().tasks` (often through `groupByStatus`) and dispatch
   mutations; optimistic `t-*`/`sn-*` IDs are resolved to real DB UUIDs via
   `optimisticIdMap` and written back to Supabase.
6. DnD (`@hello-pangea/dnd`) reorders tasks/columns and sticky notes; the store
   recalculates positions and persists them.
7. Global UI concerns (theme toggle, toasts, task/sticky editor modals, keyboard
   shortcuts) live in `ui.jsx` and are consumed everywhere via their hooks.

## ROADMAP & PROGRESS

- [x] **Push notifications — backend DB**: kolumny `reminder_at`/`reminder_sent_at` w `public.tasks`, tabela `public.push_subscriptions` (RLS owner-access). **Trigger: natywny `pg_cron` → `run_reminders()` → `net.http_post` → Edge Function `send-reminders`** (`pg_net` + `pg_cron` potwierdzone jako działające; wykonanie `pg_cron` zweryfikowane empirycznie).
- [x] **Push notifications — Edge Function**: funkcja `send-reminders` (`web-push` + klucze VAPID jako Edge secret, odczyt wszystkich subskrypcji przez service_role). `web-push` w runtime Deno wymaga `esm.sh/web-push@4.0.0` (API 5.x: `setVapidDetails(subj,pub,priv)` + `sendNotification(sub,payload)`); `npm:web-push` spada w runtime (BOOT_ERROR).
- [x] **Push notifications — frontend**: subskrypcja push (`src/lib/push.js` — `subscribe()`/`unsubscribe()` + zapis w `push_subscriptions`), Service Worker (`src/sw.ts` — `push` + `notificationclick`, precache + SPA fallback; `injectManifest` → `srcDir: 'src'`, `filename: 'sw.ts'`), pole `datetime-local` „Przypomnienie” w `TaskModal.jsx` (auto-set 09:00 po wyborze daty), mapper `toTask`/`toRow`, komponent `PushPrompt.jsx` (snackbar zachęcający), `VITE_VAPID_PUBLIC_KEY` w `.env`.

### Migration to server-sent scheduler (FitPlanner model)

- [x] **1. Edge Function `task-reminder`** — rewrite: actions `subscribe`/`schedule`/`cancel`/`resume`/`status`, `EdgeRuntime.waitUntil` + `MAX_SLEEP_MS`/`SEND_GRACE_MS` hop chain, `resume` only via service_role, `sent_at` only when `sent > 0`. `web-push` via `esm.sh/web-push@4.0.0`. **ZDEPLOYOWANE** (`supabase functions deploy task-reminder --yes`) + sekrety ustawione (`SERVICE_ROLE_KEY`, `ANON_KEY`, `VAPID_*`). Do przetestowania.
- [x] **2. DB migration `20250101000200`** — table `public.push_schedules` (RLS + index on `ends_at where cancelled=false`), `endpoint`/`last_used_at` + trigger on `push_subscriptions`, cutover (`run_reminders` dropped ✅, cron job still registered but harmless — `run_reminders` is gone so it errors silently).
- [x] **3. Client `src/lib/push.js`** — `scheduleReminder()` / `cancelReminder()`, subscription-refresh-before-schedule with timeout, `MAX_PUSH_DELAY_MS` guard.
- [x] **4. TaskModal wiring** — schedule on save (with `registerSubscription` + `scheduleReminder`), cancel on edit/delete/archive/complete (via `cancelReminder`), `_scheduleId` stored in task object for list-view cancellation.

Cutover order: deploy `task-reminder` → deploy migration → deploy client → cancel pg_cron/drop function in Dashboard → smoke-test → only then delete old `send-reminders` + native-trigger migration.

Status: Milestones 2-4 complete — migration + client integration ready

### iOS Push Settings Modal Fix
- [x] **PushSettingsModal** — naprawiono przycinanie od góry: `overflow-y-auto` + `max-h-[90dvh]` + `paddingBottom` z `safe-area-inset-bottom`. Header i footer `sticky` (nie przewijają się). `requestPushPermission()` wywoływane PRZED `subscribe()` (model FitPlanner) — to wywołuje NATYWNY DIALOG iOS. `isStandalone()` check przed próbą subskrypcji.
- [x] **Przełącznik push przeniesiony do TaskModal** — usunięto przycisk "Włącz powiadomienia" z PushSettingsModal. Teraz przełącznik toggle (włącz/wyłącz) przy polu "Przypomnienie" w TaskModal. Wywołuje `requestPushPermission()` → `subscribe()` / `unsubscribe()`.
