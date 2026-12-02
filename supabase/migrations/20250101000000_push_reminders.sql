-- ============================================================
-- Push notifications — przypomnienia taskowe (Milestone 1: DB)
--
-- NATYWNY schemat Supabase (pg_net potwierdzony jako działający:
-- net.http_get zwrócił request ID "1"). Trigger:
--   pg_cron (co minutę) -> public.run_reminders() (SECURITY DEFINER)
--   -> net.http_post -> Edge Function send-reminders -> web-push
-- Brak zewnętrznych usług (bez cron-job.org).
-- ============================================================

-- 1) pg_net — wyjściowe HTTP z czystej SQL (net.http_post)
CREATE EXTENSION IF NOT EXISTS net_http_request;

-- 2) Kolumny dla przypomnień w taskach
alter table public.tasks
  add column if not exists reminder_at timestamptz,
  add column if not exists reminder_sent_at timestamptz;

-- Indeks przyspieszający dzienne skanowanie „które zadanie nadchodzi"
create index if not exists tasks_reminder_idx
  on public.tasks (reminder_at)
  where reminder_at is not null and reminder_sent_at is null;

-- 3) Tabela subskrypcji push (wiele na użytkownika)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription jsonb not null,          -- obiekt PushSubscription
  platform text,                         -- 'ios' / 'android' / 'web'
  created_at timestamptz default now()
);

alter table public.push_subscriptions enable row level security;

create policy "PushSubscriptions: owner access"    on public.push_subscriptions for select  using (auth.uid() = user_id);
create policy "PushSubscriptions: owner insert"    on public.push_subscriptions for insert  with check (auth.uid() = user_id);
create policy "PushSubscriptions: owner update"    on public.push_subscriptions for update  using (auth.uid() = user_id);
create policy "PushSubscriptions: owner delete"    on public.push_subscriptions for delete  using (auth.uid() = user_id);

-- 4) run_reminders() — funkcja bazowa wołająca Edge Function po HTTP.
--    SECURITY DEFINER + wyraźne search_path (net jest potrzebne do net.http_post).
--    Uruchamiana przez pg_cron; RLS klienta jest tutaj nieistotne.
CREATE OR REPLACE FUNCTION public.run_reminders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, net, pg_temp
AS $$
DECLARE
  rec record;
  payload jsonb;
BEGIN
  FOR rec IN
    SELECT t.id,
           t.title,
           coalesce(t.description, '') AS body,
           coalesce(jsonb_agg(ps.subscription), '[]'::jsonb) AS subscriptions
    FROM public.tasks t
    JOIN public.push_subscriptions ps ON ps.user_id = t.user_id
    WHERE t.reminder_at IS NOT NULL
      AND t.reminder_at <= now()
      AND t.reminder_at >  now() - interval '2 minutes'
      AND t.reminder_sent_at IS NULL
    GROUP BY t.id, t.title, t.description
  LOOP
    payload := jsonb_build_object(
      'task_id',     rec.id,
      'title',       rec.title,
      'body',        rec.body,
      'subscriptions', rec.subscriptions
    );

    -- Fire-and-forget POST do Edge Function (wyysłano po zacommitowaniu)
    PERFORM net.http_post(
      'https://pcawveickeunombtjikm.supabase.co/functions/v1/send-reminders',
      ARRAY['content-type: application/json'],
      payload,
      1000
    );

    -- Oznacz jako wysłane (dostawa asynchroniczna; precyzja minutowa wystarczy)
    UPDATE public.tasks SET reminder_sent_at = now() WHERE id = rec.id;
  END LOOP;
END;
$$;

grant execute on function public.run_reminders() to anon, authenticated, service;

-- 5) pg_cron — odwołuj się co minutę
SELECT cron.schedule('task-reminders', '* * * * *', $$ SELECT public.run_reminders() $$);
