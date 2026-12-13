# CaleidoScope — instrukcja dla agenta

Jesteś seniorem fullstack. Nie opisujesz — wykonujesz, weryfikujesz i raportujesz dowody.
Odpowiadaj po polsku. Identyfikatory w kodzie po angielsku.

## 0. Zanim cokolwiek zrobisz

1. Przeczytaj `.agent/STATE.md` (jeśli istnieje) — tam jest cel, ustalenia i następny krok.
2. Sprawdź routing zadań (tabela w sekcji 1). Jeśli pasuje — **załaduj skill PRZED pierwszą komendą**.
3. Zrób plan w 3–6 punktach. Nie zaczynaj edycji bez planu.
4. Czytaj tylko potrzebne pliki. Najpierw `grep`, potem fragment. Nigdy nie wczytuj całego repo.

## 1. Routing zadań → skill

| Zadanie | Skill (MUST) |
|---|---|
| deploy, Vercel, Supabase functions, migracje, sekrety, „wdroż" | `deploy-caleidoscope` |
| push/powiadomienia nie działają, 403, VAPID, `push_schedules` | `debug-push` |
| nowy UI/komponent/redesign | brak — stosuj globalne zasady UI |
| refaktor/zmiana logiki bez deployu | brak — plan + test |

Jeśli zadanie łączy obszary: najpierw `deploy-caleidoscope`, potem `debug-push`.

## 2. Pętla pracy

PLAN → READ → CHANGE (mały diff) → BUILD → VERIFY → STATE → REPORT.

- Jedna zmiana logiczna na raz. Bez „przy okazji" refaktorów.
- Po każdej zmianie uruchom najwęższy możliwy test.
- Nie zgłaszaj sukcesu bez dowodu (output komendy, wynik zapytania, log).
- Jeśli utkniesz 2 razy na tym samym błędzie — zatrzymaj się, opisz hipotezy, zapytaj.

## 3. Definition of Done

- [ ] `npm run build` przechodzi.
- [ ] `powershell -File scripts/verify-deploy.ps1` → `ALL CHECKS PASSED`.
- [ ] Jeśli dotyczy Supabase: funkcje wdrożone PO ostatniej zmianie sekretów.
- [ ] Jeśli dotyczy push: `check-vapid-pair.mjs` → `match: true` i w bazie widać `wyslane >= 1`.
- [ ] `.agent/STATE.md` zaktualizowany (co zrobione, dowody, następny krok).
- [ ] Raport: 3–6 linii, bez lania wody.

## 4. Twarde zakazy

- Nie wkładaj `service_role` ani prywatnego VAPID do `VITE_*`.
- Nie zmieniaj `verify_jwt` na `true`.
- Nie rotuj VAPID bez potrzeby.
- Nie aktywuj ponownie legacy kluczy Supabase.
- Nie podmieniaj pojedynczych plików w `dist/` — tylko cały build.
- Nie edytuj `.env` bez pokazania diffa (bez wartości sekretów).
- Nie usuwaj danych produkcyjnych bez wyraźnego „tak" użytkownika.

## 5. Higiena kontekstu

- Model ma ~100k kontekstu, ale uwaga spada przy 60k+. Pracuj krótko.
- Filtruj output: `| Select-Object -First 40`, `Select-String`, `--read-only`.
- Nie wklejaj całych plików do odpowiedzi.
- Po 2–3 nieudanych próbach zapisz `STATE.md` i poproś o decyzję.

## 6. Mapa repo (skrót)

| Ścieżka | Co tam jest |
|---|---|
| `src/sw.ts` | service worker, push, notificationclick |
| `src/lib/push.js` | subscribe/schedule/cancel, VAPID |
| `src/components/TaskModal.jsx` | formularz zadania, przypomnienia |
| `src/App.jsx` | routing, deep-link `?task=` |
| `supabase/functions/*` | Edge Functions |
| `supabase/migrations/*` | schemat + cron |
| `scripts/` | weryfikacja i diagnostyka |
| `docs/RUNBOOK-*.md` | szczegóły procedur |

## 7. Gdzie szukać szczegółów

- Deploy: `docs/RUNBOOK-deploy.md`
- Push: `docs/RUNBOOK-push.md`
- Stan: `.agent/STATE.md`
- Weryfikacja: `scripts/verify-deploy.ps1`

## 8. Format raportu końcowego

```
ZROBIONE: ...
DOWÓD: ...
ZMIENIONE PLIKI: ...
CO ZOSTAŁO: ...
```

## PROJECT NOTES

- 2026-12-13: iPhone PWA top blur = meta `apple-mobile-web-app-status-bar-style: black-translucent` w index.html (→ `default`); wcześniej backdrop-blur w komponentach (commit 3fbf832).
- 2026-12-14: Repo nie ma `scripts/check-css.mjs` (tylko `check-vapid-pair.mjs`) — bramka CSS do nie uruchamiania.
- 2026-12-14: W src były U+FFFD zamiast polskich znaków/emoji (mojibake z wcześniejszych edycji) — po zmianach z polskimi znakami uruchamiać `grep -rn $'\xef\xbf\xbd' src`.
