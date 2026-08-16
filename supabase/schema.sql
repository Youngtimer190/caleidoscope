-- ============================================================
-- CaleidoScope — schema Supabase (PostgreSQL) + RLS
-- Uruchom w Supabase Dashboard → SQL Editor → New Query
-- ============================================================

-- 1) Tabela zadań ------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text default '',
  status text not null default 'todo' check (status in ('todo', 'inprogress', 'done')),
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  due_date date not null,
  due_date_end date,
  tags text[] default '{}',
  assignee text,
  subtasks jsonb default '[]',
  archived boolean not null default false,
  position int not null default 0,
  created_at timestamptz default now(),
  completed_at timestamptz
);

-- Indeksy dla wydajności
create index if not exists tasks_user_id_idx on public.tasks (user_id);
create index if not exists tasks_status_idx on public.tasks (user_id, status);
create index if not exists tasks_position_idx on public.tasks (user_id, status, position);
create index if not exists tasks_archived_idx on public.tasks (user_id, archived);

-- 2) Tabela notatek (sticky notes) na tablicy --------------------
create table if not exists public.sticky_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null default '',
  color text not null default 'yellow' check (color in ('yellow', 'orange', 'red', 'pink', 'purple', 'blue', 'green', 'gray')),
  column_id text check (column_id in ('todo', 'inprogress', 'done')),
  position_x int not null default 0,
  position_y int not null default 0,
  z_index int not null default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Indeksy dla wydajności
create index if not exists sticky_notes_user_id_idx on public.sticky_notes (user_id);
create index if not exists sticky_notes_column_idx on public.sticky_notes (user_id, column_id);

-- 3) Row Level Security ------------------------------------------
alter table public.tasks enable row level security;
alter table public.sticky_notes enable row level security;

-- SELECT/UPDATE/DELETE: użytkownik widzi/edytuje tylko swoje
create policy "Tasks: owner access" on public.tasks
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "StickyNotes: owner access" on public.sticky_notes
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Opcjonalnie: publiczny dostęp do odczytu (jeśli chcesz share linki w przyszłości)
-- create policy "Tasks: public read" on public.tasks for select using (true);

-- 4) Helper function: aktualizacja completed_at przy status = 'done'
create or replace function public.set_completed_at()
returns trigger language plpgsql as $$
begin
  if new.status = 'done' and old.status <> 'done' then
    new.completed_at := now();
  elsif new.status <> 'done' and old.status = 'done' then
    new.completed_at := null;
  end if;
  return new;
end $$;

drop trigger if exists trg_tasks_completed_at on public.tasks;
create trigger trg_tasks_completed_at
  before update on public.tasks
  for each row execute function public.set_completed_at();

-- 4) Helper function: auto-position na końcu kolumny przy INSERT
create or replace function public.set_task_position()
returns trigger language plpgsql as $$
declare
  max_pos int;
begin
  select coalesce(max(position), -1) + 1
  into max_pos
  from public.tasks
  where user_id = new.user_id and status = new.status;
  new.position := max_pos;
  return new;
end $$;

drop trigger if exists trg_tasks_position on public.tasks;
create trigger trg_tasks_position
  before insert on public.tasks
  for each row execute function public.set_task_position();

-- 5) Helper function: auto-update updated_at dla sticky_notes
create or replace function public.set_sticky_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_sticky_updated_at on public.sticky_notes;
create trigger trg_sticky_updated_at
  before update on public.sticky_notes
  for each row execute function public.set_sticky_updated_at();

-- 6) (Opcjonalne) Realtime — odkomentuj, jeśli chcesz live-sync między urządzeniami
-- alter publication supabase_realtime add table public.tasks;
-- alter publication supabase_realtime add table public.sticky_notes;