-- ============================================================
-- Push notifications — harmonogramy w Edge Function (Milestone 2: DB)
--
-- Przejście na model FitPlanner: JEDYNY harmonogramista to Edge Function
-- `task-reminder`. Brak pg_cron / triggera na taskach / net.http_post.
--
-- Ta migracja:
--   1. tworzy public.push_schedules (harmonogramy powiadomień, czyta TYLKO
--      Edge Function z kluczem service_role) — ze wszystkimi kolumnami,
--      których funkcja używa (ends_at, title, body, cancelled, sent_at,
--      subscription jsonb, timing jsonb, created_at);
--   2. dopisuje do push_subscriptions kolumny `endpoint` (unikalna, do
--      deduplikacji i onConflict) oraz `last_used_at`, plus trigger
--      synchronizujący endpoint z obiektem subscription (jsonb);
--   3. wykonuje cutover — wyłącza stary pg_cron i usuwa starą funkcję
--      run_reminders(), żeby przypomnienia nie wypaliły się dwa razy.
--
-- Cutover jest idempotentny (zabezpieczone), więc ponowne uruchomienie
-- migracji nic nie psuje.
-- ============================================================

-- ── 1. Harmonogramy powiadomień ───────────────────────────────────────────
create table if not exists public.push_schedules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  ends_at     timestamptz not null,
  title       text not null default 'CaleidoScope',
  body        text not null default '',
  cancelled   boolean not null default false,
  sent_at     timestamptz,
  subscription jsonb,
  timing      jsonb,
  created_at  timestamptz not null default now()
);

-- Szybki dostęp po użytkowniku + „aktywne" przypomnienia (bez anulowanych).
create index if not exists push_schedules_user_id_idx
  on public.push_schedules (user_id);
create index if not exists push_schedules_active_idx
  on public.push_schedules (ends_at)
  where cancelled = false;

alter table public.push_schedules enable row level security;

drop policy if exists "push_schedules_select_own" on public.push_schedules;
create policy "push_schedules_select_own" on public.push_schedules
  for select using (auth.uid() = user_id);

drop policy if exists "push_schedules_insert_own" on public.push_schedules;
create policy "push_schedules_insert_own" on public.push_schedules
  for insert with check (auth.uid() = user_id);

drop policy if exists "push_schedules_update_own" on public.push_schedules;
create policy "push_schedules_update_own" on public.push_schedules
  for update using (auth.uid() = user_id);

drop policy if exists "push_schedules_delete_own" on public.push_schedules;
create policy "push_schedules_delete_own" on public.push_schedules
  for delete using (auth.uid() = user_id);

-- ── 2. push_subscriptions: endpoint + last_used_at + trigger ──────────────
-- Funkcja `subscribe` robi upsert z `onConflict: 'endpoint'`, więc endpoint
-- musi być unikalny. Dodajemy go (bez utraty istniejących wierszy — NULL-e
-- w unikalnym indeksie są dozwolone) i dopisujemy last_used_at.
alter table public.push_subscriptions
  add column if not exists endpoint text unique,
  add column if not exists last_used_at timestamptz;

-- Wypełnij endpoint dla dotychczasowych subskrypcji (na wypadek, gdyby
-- jakieś istniały), żeby deduplikacja od razu działała.
update public.push_subscriptions
  set endpoint = subscription->>'endpoint'
  where subscription->>'endpoint' is not null;

-- Trigger trzyma endpoint zgodny z obiektem subscription (jsonb), gdyż
-- klient wysyła cały PushSubscription, a nie sam endpoint.
create or replace function public.set_subscription_endpoint()
returns trigger
language plpgsql
as $$
begin
  new.endpoint := coalesce(new.subscription->>'endpoint', new.endpoint);
  return new;
end;
$$;

drop trigger if exists push_subscriptions_endpoint_trigger on public.push_subscriptions;
create trigger push_subscriptions_endpoint_trigger
  before insert or update of subscription, endpoint on public.push_subscriptions
  for each row
  execute function public.set_subscription_endpoint();

grant execute on function public.set_subscription_endpoint() to authenticated, anon, service_role;

-- ── 3. Cutover — wyłącz starą ścieżkę ─────────────────────────────────────
-- Anuluj plan pg_cron (idempotentnie — błędem nie skończy się, jeśli go już
-- nie ma) i usuń starą funkcję run_reminders(). Bez tego stare przypomnienie
-- o tym samym zadaniu wypaliłoby się dwa razy (nowa ścieżka nie ustawia
-- tasks.reminder_sent_at, więc stary cron wciąż by je skanował).
DO $$
DECLARE
  has_cron boolean;
BEGIN
  SELECT (count(*) > 0) INTO has_cron FROM pg_extension WHERE extname = 'pg_cron';
  IF has_cron THEN
    BEGIN
      -- Główna metoda: trwale usuń job przez cron.cancel.
      EXECUTE format('SELECT cron.cancel($1)') USING 'task-reminders';
      -- Fallback: jeśli cron.cancel jest niedostępny (niestandardowa instalacja),
      -- usuń wiersz joba bezpośrednio.
      EXECUTE format('DELETE FROM cron.job WHERE jobname = $1') USING 'task-reminders';
    EXCEPTION WHEN OTHERS THEN
      NULL;  -- błędy cron nie mogą zamykać migracji; run_reminders i tak usuwamy
    END;
  END IF;
END
$$;

DROP FUNCTION IF EXISTS public.run_reminders();
