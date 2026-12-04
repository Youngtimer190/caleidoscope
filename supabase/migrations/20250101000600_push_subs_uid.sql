-- ============================================================
-- push_subscriptions: naprawa RLS (Milestone: fix RLS insert)
--
-- Problem: klient wysyła INSERT z `user_id`, a polityka
--   `for insert with check (auth.uid() = user_id)` odrzuca wiersz,
--   gdy auth.uid() (z JWT w żądaniu) nie równa się wysilanemu user_id
--   (np. token niedopasowany / polityka insert brak).
--
-- Rozwiązanie (wzorowane na oficjalnym wzorcu Supabase):
--   1. trigger SET push_subscriptions_uid ustawia user_id := auth.uid()
--      PRZED wstawieniem — klient nie musi (i nie powinien) podawać id,
--      a polityka insert zawsze przechodzi, bo user_id = auth.uid().
--   2. idempotentne upewnienie się, że wszystkie 4 polityki istnieją.
-- ============================================================

-- Trigger nadaje user_id z aktualnie zalogowanego użytkownika (auth.uid()).
create or replace function public.set_push_sub_user_id()
returns trigger
language plpgsql
as $$
begin
  new.user_id := auth.uid();
  return new;
end;
$$;

drop trigger if exists push_subscriptions_uid on public.push_subscriptions;
create trigger push_subscriptions_uid
  before insert on public.push_subscriptions
  for each row
  execute function public.set_push_sub_user_id();

-- Idempotentne upewnienie się, że polityki istnieją (na всяki przypadek,
-- gdyby jakaś się nie utworzyła przy wcześniejszych migracjach).
drop policy if exists "PushSubscriptions: owner select" on public.push_subscriptions;
create policy "PushSubscriptions: owner select"
  on public.push_subscriptions for select using (auth.uid() = user_id);

drop policy if exists "PushSubscriptions: owner insert" on public.push_subscriptions;
create policy "PushSubscriptions: owner insert"
  on public.push_subscriptions for insert with check (auth.uid() = user_id);

drop policy if exists "PushSubscriptions: owner update" on public.push_subscriptions;
create policy "PushSubscriptions: owner update"
  on public.push_subscriptions for update using (auth.uid() = user_id);

drop policy if exists "PushSubscriptions: owner delete" on public.push_subscriptions;
create policy "PushSubscriptions: owner delete"
  on public.push_subscriptions for delete using (auth.uid() = user_id);
