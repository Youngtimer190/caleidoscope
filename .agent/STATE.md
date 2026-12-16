# Stan projektu — CaleidoScope v4

## 2026-12-14b — Naprawa skompromitowanych emoji (toast ukończenia)

### Co zrobione
- `TaskCard.jsx:28` i `TaskRowCard.jsx:27`: „Zadanie ukończone" miało w źródle 5x U+FFFD (renderowało się jako ???? na iOS) → teraz ✅ (U+2705).
- `store.jsx:16`: nazwa koloru „żółty" miała 2x U+FFFD na początku → naprawione.
- Cały `src` przejrzany pod kątem U+FFFD — brak korupcji.

### Dowody
- `grep -rn $'\xef\xbf\xbd' src` → brak wyników.
- `npm run build` → EXIT=0.

## 2026-12-14 — Clear reminder field (TaskModal)

### Co zrobione
- Dodano przycisk „Wyczyść" przy polu `datetime-local` przypomnienia w `src/components/TaskModal.jsx`.
- Przyczyna problemu: iOS `datetime-local` w PWA nie respektuje systemowego „Wyzeruj" z natywnego pickera — użytkownik nie mógł usunąć zaplanowanego powiadomienia.

### Dowody
- `npm run build` → EXIT=0, 79 modułów, bez błędów.

### Jak działa czyszczenie
- Po wyczyszczeniu pola `reminderAt` jest pusty string.
- `save()` zawsze wywołuje `cancelRemindersForTask(taskId, 'zastapienie')` → stary push z Edge Function zostaje anulowany.
- Następnie `schedulePushReminder` nie planuje nic (bo `reminderAt` jest pusty).
- Efekt: usuwa zaplanowane powiadomienie push z serwera.

### Następny krok
- Wdrożyć na Vercel (`npm run build && vercel --prod`) jeśli zmiana ma trafić na produkcję.
- Przetestować na iPhonie: otworzyć zadanie z przypomnieniem → kliknąć „Wyczyść" → zapisać → potwierdzić w aplikacji że przypomnienie zniknęło.
## 2026-12-14c — Checkbox na TaskCard (tablica)

- Checkbox ukończenia przeniesiony z lewej na prawą stronę karty, powiększony h-5→h-7 / Check h-3→h-4 (TaskCard.jsx). Build EXIT=0.

## 2026-12-14d — Naprawa przezroczystości dark mode

- Przyczyna: `.card` miał `dark:bg-white/[.04]`, toasty success/error `dark:bg-*-500/10` — czytelne tylko z backdrop-blur, usuniętym w 3fbf832. Fix: `.card` → `dark:bg-[#161b28]`, toasty → `dark:bg-emerald-950` / `dark:bg-rose-950`.
- Build EXIT=0, push 970e764 + 0ea5d66.

## 2026-12-16 — DIAGNOZA: podwójne powiadomienia push po edycji treści zadania

### Objaw
Dodanie zadania z przypomnieniem push → zmiana treści → zapis → w godzinie przypomnienia użytkownik dostaje 2 (potem N) powiadomień.

### Przyczyna główna (kod)
1. `store.jsx` `addTask`: dispatch `add` z optymistycznym id `t-...`, potem dispatch `update` z prawdziwym UUID. Reducer `update` podmienia tylko po dokładnym `id` → **widmo `t-...` zostaje na liście na zawsze**.
2. `TaskModal.save()` przekazuje `editorTask.id` prosto do `cancelRemindersForTask` i `schedulePushReminder`. Jeśli to id widmo `t-...`:
   - `cancelRemindersForTask` — guard `UUID_RE` cicho przerywa (anulowanie NIGDY nie dociera do serwera),
   - `scheduleReminder` — serwer (`task-reminder`, action schedule) też testuje `UUID_RE` i zapisuje wiersz z `task_id = NULL`.
3. Wiersz z `task_id = NULL` **nie da się anulować** ścieżką cancel po `task_id` (jedyna, której używa klient) → każdy kolejny zapis dopuszcza kolejny aktywny wiersz → dispatcher (`dispatch_due_push_schedules`) wysyła wszystkie o czasie.

### Dowody (Supabase CLI, `db query --linked`)
- `cron.job`: jeden job `push-schedules-dispatch` (stary `task-reminders`/`run_reminders` NIE jest winny).
- `net._http_response` (14.12 10:36): DWA osobne POST-y do `send-reminders`, oba 200, `sent:7` — dla wierszy `db32e9cd` i `83331a45`, utworzonych 3 s w odstępach, ten sam `ends_at` 10:36, oba `task_id = NULL`, oba `sent` → użytkownik dostał podwójne powiadomienia.
- Wszystkie testowe wiersze z 14.12 (10:35:04, 10:35:07, 10:37:12) mają `task_id = NULL`; wiersze utworzone z prawdziwym UUID (np. Faktura 13.12 21:15) mają `task_id` ustawiony, a edycja z 15.12 poprawnie anulowała stary wiersz — mechanizm cancel+schedule działa, dopóki id jest UUID.
- `updateTask` w store obejmuje id `t-...` przez `optimisticIdMap` — dowód, że widma istnieją w stanie; `TaskModal.save()` nie ma takiego resolution.

### Plan naprawy (do wykonania)
1. `store.jsx addTask`: po wstawieniu realnego wiersza usuwać widmo — `dispatch({ type: 'delete', id: optimisticTask.id })` (reducer `delete` już istnieje).
2. `TaskModal.save()`: przed cancel/schedule resolution do prawdziwego UUID (eksponować np. `resolveTaskId` ze store, fallback: lookup po tytułu jak `updateTask`).
3. Wzmocnienie serwera (`task-reminder`, action `schedule`): przed insertem anulować aktywne wiersze tego samego `user_id`+`task_id` (defensywny duplikat przy podwójnym zapisie). Opcjonalnie: wiersze `task_id IS NULL` starsze niż X — sprzątać.

### Następny krok
Wykonać pkt 1-3, `npm run build`, test na iPhonie: dodaj zadanie z przypomnieniem (minutę do przodu), edytuj treść, zapisz → dokładnie jedno powiadomienie.

### Wykonane 2026-12-16 (naprawa)
- `store.jsx`: reducer `update` przyjmuje `action.from`; `addTask` podmienia widmo `t-...` przez `update` z `from`; dodane `resolveTaskId` (mapa + fallback po tytule) i wystawione w `api`.
- `TaskModal.jsx`: `save()` najpierw `resolveTaskId(taskId)`, potem cancel+schedule na prawdziwym UUID; brak UUID = brak harmonogramu (nie tworzy osieroconego wiersza).
- `task-reminder` (action `schedule`): przed insertem anuluje aktywne wiersze tego samego `user_id`+`task_id` (deduplikacja przy podwójnym zapisie).
- Dowody: `npm run build` EXIT=0; `supabase functions deploy task-reminder --yes` → "Deployed Functions."; commit `db56303` wypchnięty na GitHub (Vercel: wdrożyć `vercel --prod` jeśli auto-deploy z gałęzi nie działa).
- Ryzyko known: stare wiersze `push_schedules` z `task_id IS NULL` (jeśli jeszcze aktywne) nie da się anulować po task_id — do ręcznego sprzątania SQL-em; testowe z 14.12 są już `sent`.

## 2026-12-19 — Sticky notes: wygląd prawdziwej karteczki
- Cel: karteczki na kanbanie mają wyglądać jak papierowe Post-ity.
- Zrobione: `index.css` — klasa `.sticky-paper` (gradient papieru z jasnym paskiem kleju u góry, podwinięty róg `::after`, miękki cień z offsetem, 8 wariantów `--paper`/`--paper-deep`), `--font-hand: Caveat` w `@theme`; `index.html` — font Caveat w Google Fonts; `store.jsx` — `STICKY_COLORS` na nowe klasy (`sticky-paper sticky-*`, atramentowe `text-*-900`, puste `border`/`shadow`); `StickyNote.jsx` — przezroczysty pasek uchwytu (grip przy hover), deterministyczny przechył `rotate` per notatka, `stopPropagation` na `mousedown` przycisków i dropdownu, nowa treść/edycja textarea.
- Dowody: `npm run build` EXIT=0; w dist CSS obecne `.sticky-paper` (9×), warianty, Caveat, `text-*-900`; `verify-ui.mjs` EXIT=0 (app startuje, konsola czysta); brak mojibake w `src`.
- Następny krok / known: wizualnie nie obejrzane w przeglądarce (wymaga logowania do Supabase) — do potwierdzenia kliknięciem po zalogowaniu.

## 2026-12-19 — Dopracowanie ColorPicker w StickyNoteModal
- Zrobione: próbki kolorów bez bordere'ów — zaznaczony ma obrómkę `ring-*-900/60` w kolorze atramentu danej karteczki + `scale-105`; ticker na środku = okrągły badge `bg-*-900/90` z białą ptaszką (`strokeWidth=3`), animacja `animate-pop`; hover unosi próbkę (`-translate-y-0.5` + cień); obok labela "Kolor notatki" chip z nazwą wybranego koloru (zamiast dekoracyjnej ikony Palette); nazwy kolorów znormalizowane do małych liter; focus-visible ring dla klawiatury.
- Dowody: `npm run build` EXIT=0; brak mojibake; `Palette` nie jest już importowany w modalu.
- Następny krok: potwierdzić wizualnie po zalogowaniu (modal → Nowa notatka → sekcja "Kolor notatki").
