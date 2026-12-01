import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Brak zmiennych środowiskowych VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. ' +
    'Skopiuj .env.example → .env i wypełnij wartościami z Supabase Dashboard → Settings → API.'
  )
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
})

// Mapowanie snake_case (baza) ↔ camelCase (JS)
export function toTask(row) {
  if (!row) return null
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    status: row.status,
    priority: row.priority,
    dueDate: row.due_date ?? null,
    dueDateEnd: row.due_date_end ?? null,
    reminderAt: row.reminder_at ? new Date(row.reminder_at).toISOString() : null,
    tags: row.tags ?? [],
    assignee: row.assignee ?? null,
    subtasks: row.subtasks ?? [],
    archived: row.archived ?? false,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    completedAt: row.completed_at ? new Date(row.completed_at).getTime() : null,
  }
}

export function toTasks(rows) {
  return (rows ?? []).map(toTask)
}

export function toRow(task, userId) {
  const row = {
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    due_date: task.dueDate ?? null,
    due_date_end: task.dueDateEnd ?? null,
    reminder_at: task.reminderAt ?? null,
    tags: task.tags ?? [],
    assignee: task.assignee ?? null,
    subtasks: task.subtasks ?? [],
    archived: task.archived ?? false,
    user_id: userId,
  }
  // position nie ustawiamy — trigger w bazie nadaje auto-position
  return row
}

// Sticky Notes mapping
export function toStickyNote(row) {
  if (!row) return null
  return {
    id: row.id,
    content: row.content,
    color: row.color,
    columnId: row.column_id,
    positionX: row.position_x,
    positionY: row.position_y,
    zIndex: row.z_index,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
  }
}

export function toStickyNotes(rows) {
  return (rows ?? []).map(toStickyNote)
}

export function toStickyRow(note, userId) {
  return {
    content: note.content ?? '',
    color: note.color ?? 'yellow',
    column_id: note.columnId ?? null,
    position_x: note.positionX ?? 0,
    position_y: note.positionY ?? 0,
    z_index: note.zIndex ?? 0,
    user_id: userId,
  }
}