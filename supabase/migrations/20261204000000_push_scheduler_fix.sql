-- ============================================================
-- Push notifications — niezawodny dispatcher (pg_cron) + poprawki.
--
-- Zamiast łańcucha Edge Function (spanie + hop co 90 s) wysyłką
-- zajmuje się dispatcher w bazie:
--   pg_cron (co minutę) -> public.dispatch_due_push_schedules()
--   -> net.http_post -> Edge Function send-reminders -> web-push
--
-- Zalety:
--   • przypomnienia mogą być dowolnie odległe w czasie,
--   • przeżywa restart/redeploy Edge Function,
--   • jeden cron zamiast setek bezczynnych invocationów.
--
-- Migracja jest idempotentna.
-- ============================================================

-- 1) Kolumny potrzebne dispatcherowi i kliknięciu w powiadomienie.
alter table public.push_schedules
  add column if not exists task_id uuid references public.tasks(id) on delete set null,
  add column if not exists claimed_at timestamptz;

create index if not exists push_schedules_task_id_idx
  on public.push_schedules (task_id)
  where task_id is not null;

create index if not exists push_schedules_due_idx
  on public.push_schedules (ends_at)
  where cancelled = false and sent_at is null;

-- 2) Trigger user_id NIE może nadpisywać jawnie podanego user_id.
--    Dzięki temu Edge Function (service_role) może wstawić wiersz z user_id,
--    a klient (JWT użytkownika) nadal dostaje auth.uid().
create or replace function public.set_push_sub_user_id()
returns trigger
language plpgsql
as $$
begin
  if new.user_id is null then
    new.user_id := auth.uid();
  end if;
  return new;
end;
$$;

-- 3) Dispatcher: bierze wymagalne harmonogramy i woła send-reminders.
create or replace function public.dispatch_due_push_schedules()
returns void
language plpgsql
security definer
set search_path = public, net, pg_temp
as $$
declare
  rec record;
  subs jsonb;
  payload jsonb;
begin
  for rec in
    select s.id, s.user_id, s.title, s.body, s.task_id
    from public.push_schedules s
    where s.cancelled = false
      and s.sent_at is null
      and s.ends_at <= now() + interval '10 seconds'
      and s.ends_at > now() - interval '30 minutes'
      and (s.claimed_at is null or s.claimed_at < now() - interval '5 minutes')
    order by s.ends_at
    for update skip locked
  loop
    select coalesce(jsonb_agg(ps.subscription), '[]'::jsonb)
      into subs
    from public.push_subscriptions ps
    where ps.user_id = rec.user_id;

    payload := jsonb_build_object(
      'schedules', jsonb_build_array(
        jsonb_build_object(
          'id', rec.id,
          'title', rec.title,
          'body', rec.body,
          'task_id', rec.task_id,
          'subscriptions', subs
        )
      )
    );

    -- Claim przed wysłaniem: chroni przed podwójną wysyłką, gdy Edge Function
    -- nie zdąży oznaczyć sent_at przed następnym przebiegiem crona.
    update public.push_schedules
      set claimed_at = now()
      where id = rec.id;

    perform net.http_post(
      url := 'https://pcawveickeunombtjikm.supabase.co/functions/v1/send-reminders',
      body := payload,
      params := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 10000
    );
  end loop;
end;
$$;

grant execute on function public.dispatch_due_push_schedules() to service_role;

-- 4) Cron: co minutę. Usuwamy stary job diagnostyczny i ewentualny stary
--    harmonogram task-reminders (gdyby został po cutoverze).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('task-reminders');
    exception when others then null;
    end;

    begin
      perform cron.unschedule('diag-test');
    exception when others then null;
    end;

    perform cron.schedule(
      'push-schedules-dispatch',
      '* * * * *',
      $cron$ select public.dispatch_due_push_schedules(); $cron$
    );
  end if;
end
$$;
