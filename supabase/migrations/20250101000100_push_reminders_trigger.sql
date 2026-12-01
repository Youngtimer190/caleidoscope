-- ============================================================
-- Push notifications — przypomnienia taskowe (Milestone 1, część 2)
--
-- Warstwa triggera schematu natywnego. (Kolumny + tabela
-- push_subscriptions zostały dodane w migracji 20250101000000.)
--
--   pg_cron (co minutę) -> public.run_reminders() (SECURITY DEFINER)
--   -> net.http_post -> Edge Function send-reminders -> web-push
--
-- Uwaga: pg_net (schema `net`) jest włączane przez
-- Supabase Dashboard -> Database -> Extensions, a nie przez
-- migrację (CREATE EXTENSION nie znajduje tam pliku kontrolnego,
-- mimo że net.http_* faktycznie działają). Trzeba je włączyć w UI.
-- ============================================================

-- 1) Funkcja bazowa wołająca Edge Function po HTTP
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
      'task_id',       rec.id,
      'title',         rec.title,
      'body',          rec.body,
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

grant execute on function public.run_reminders() to anon, authenticated;

-- 3) pg_cron — odwołuj się co minutę
SELECT cron.schedule('task-reminders', '* * * * *', $$ SELECT public.run_reminders() $$);
