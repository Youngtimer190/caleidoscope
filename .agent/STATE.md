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
