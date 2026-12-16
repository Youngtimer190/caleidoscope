import React, { createContext, useContext, useEffect, useReducer, useMemo, useCallback, useState, useRef } from 'react'
import { supabase, toTask, toTasks, toRow, toStickyNote, toStickyNotes, toStickyRow } from './lib/supabase'
import { fireConfetti } from './lib/confetti'

// ---- Konfiguracja statusów ----
export const STATUSES = [
  { id: 'todo', label: 'Do zrobienia', short: 'Możliwe', color: 'text-slate-500 dark:text-slate-400', dot: 'bg-slate-400', ring: 'ring-slate-300/60' },
  { id: 'inprogress', label: 'W trakcie', short: 'Aktywne', color: 'text-navy-600 dark:text-navy-400', dot: 'bg-navy-500', ring: 'ring-navy-300/60' },
  { id: 'done', label: 'Zrobione', short: 'sukcesy', color: 'text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500', ring: 'ring-emerald-300/60' },
]

export const STATUS_MAP = Object.fromEntries(STATUSES.map((s) => [s.id, s]))

// ---- Kolory notatek (sticky notes) ----
export const STICKY_COLORS = [
  { id: 'yellow', name: 'żółty', bg: 'bg-yellow-200 dark:bg-yellow-700/30', border: 'border-yellow-300 dark:border-yellow-600', text: 'text-yellow-900 dark:text-yellow-100', shadow: 'shadow-yellow-300/50 dark:shadow-yellow-800/30' },
  { id: 'orange', name: 'Pomarańczowy', bg: 'bg-orange-200 dark:bg-orange-700/30', border: 'border-orange-300 dark:border-orange-600', text: 'text-orange-900 dark:text-orange-100', shadow: 'shadow-orange-300/50 dark:shadow-orange-800/30' },
  { id: 'red', name: 'Czerwony', bg: 'bg-rose-200 dark:bg-rose-700/30', border: 'border-rose-300 dark:border-rose-600', text: 'text-rose-900 dark:text-rose-100', shadow: 'shadow-rose-300/50 dark:shadow-rose-800/30' },
  { id: 'pink', name: 'Różowy', bg: 'bg-pink-200 dark:bg-pink-700/30', border: 'border-pink-300 dark:border-pink-600', text: 'text-pink-900 dark:text-pink-100', shadow: 'shadow-pink-300/50 dark:shadow-pink-800/30' },
  { id: 'purple', name: 'Fioletowy', bg: 'bg-purple-200 dark:bg-purple-700/30', border: 'border-purple-300 dark:border-purple-600', text: 'text-purple-900 dark:text-purple-100', shadow: 'shadow-purple-300/50 dark:shadow-purple-800/30' },
  { id: 'blue', name: 'Niebieski', bg: 'bg-sky-200 dark:bg-sky-700/30', border: 'border-sky-300 dark:border-sky-600', text: 'text-sky-900 dark:text-sky-100', shadow: 'shadow-sky-300/50 dark:shadow-sky-800/30' },
  { id: 'green', name: 'Zielony', bg: 'bg-emerald-200 dark:bg-emerald-700/30', border: 'border-emerald-300 dark:border-emerald-600', text: 'text-emerald-900 dark:text-emerald-100', shadow: 'shadow-emerald-300/50 dark:shadow-emerald-800/30' },
  { id: 'gray', name: 'Szary', bg: 'bg-slate-200 dark:bg-slate-700/30', border: 'border-slate-300 dark:border-slate-600', text: 'text-slate-900 dark:text-slate-100', shadow: 'shadow-slate-300/50 dark:shadow-slate-800/30' },
]

export const STICKY_COLOR_MAP = Object.fromEntries(STICKY_COLORS.map((c) => [c.id, c]))

// ---- Konfiguracja priorytetów ----
export const PRIORITIES = {
  high: {
    label: 'Wysoki',
    sort: 0,
    dropdown: 'text-rose-700 dark:text-rose-300 focus-within:border-rose-400 focus-within:ring-rose-500/15',
    badge: 'bg-rose-50 text-rose-600 ring-rose-200/70 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/20',
    dot: 'bg-rose-500',
  },
  medium: {
    label: 'Średni',
    sort: 1,
    dropdown: 'text-amber-700 dark:text-amber-300 focus-within:border-amber-400 focus-within:ring-amber-500/15',
    badge: 'bg-amber-50 text-amber-700 ring-amber-200/70 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20',
    dot: 'bg-amber-500',
  },
  low: {
    label: 'Niski',
    sort: 2,
    dropdown: 'text-sky-700 dark:text-sky-300 focus-within:border-sky-400 focus-within:ring-sky-500/15',
    badge: 'bg-sky-50 text-sky-700 ring-sky-200/70 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/20',
    dot: 'bg-sky-500',
  },
}
export const PRIORITY_KEYS = ['high', 'medium', 'low']

/** Kolor pełnej belki dla kart o najwyższym priorytecie */
export const PRIORITY_ACCENT = {
  high: 'from-rose-500 to-rose-400',
  medium: 'from-amber-400 to-amber-300',
  low: 'from-sky-400 to-sky-300',
}

// ---- Identyfikatory ----
let seq = 0
export function uid(prefix = 't') {
  seq += 1
  return `${prefix}-${Date.now().toString(36)}${seq}`
}

// ---- Reducer ----
function upsertStatus(task, status) {
  if (task.status === status) return task
  const done = status === 'done'
  return { ...task, status, completedAt: done ? Date.now() : null }
}

function upsertArchive(task, archived) {
  if (task.archived === archived) return task
  return { ...task, archived }
}

function reducer(state, action) {
  switch (action.type) {
    case 'init':
      return action.tasks
    case 'add':
      return [...state, action.task]
    case 'update':
      // `from` pozwala podmienić zadanie po starym (optymistycznym) id —
      // bez tego widmo `t-...` zostaje na liście obok prawdziwego UUID.
      return state.map((t) => (t.id === (action.from ?? action.task.id) ? action.task : t))
    case 'delete':
      return state.filter((t) => t.id !== action.id)
    case 'setStatus':
      return state.map((t) => (t.id === action.id ? upsertStatus(t, action.status) : t))
    case 'setArchive':
      return state.map((t) => (t.id === action.id ? upsertArchive(t, action.archived) : t))
    case 'toggleSub':
      return state.map((t) => {
        if (t.id !== action.taskId) return t
        return {
          ...t,
          subtasks: t.subtasks.map((s) => (s.id === action.subId ? { ...s, done: !s.done } : s)),
        }
      })
    case 'reorder': {
      const { source, destination } = action
      if (!destination) return state
      const sourceCol = state.filter((t) => t.status === source.droppableId)
      const moved = sourceCol[source.index]
      if (!moved) return state
      if (source.droppableId === destination.droppableId && source.index === destination.index) return state
      const movedTask = upsertStatus(moved, destination.droppableId)
      const rest = state.filter((t) => t.id !== moved.id)
      const out = []
      let placed = false
      let seenInDest = 0
      for (const t of rest) {
        if (!placed && t.status === destination.droppableId && seenInDest === destination.index) {
          out.push(movedTask)
          placed = true
        }
        if (t.status === destination.droppableId) seenInDest += 1
        out.push(t)
      }
      if (!placed) out.push(movedTask)
      return out
    }
    case 'reset':
      return []
    default:
      return state
  }
}

// Sticky Notes reducer
function stickyNotesReducer(state, action) {
  switch (action.type) {
    case 'init':
      return action.notes
    case 'add':
      return [...state, action.note]
    case 'update':
      return state.map((n) => (n.id === action.note.id ? action.note : n))
    case 'delete':
      return state.filter((n) => n.id !== action.id)
    case 'reorder': {
      // Same pattern as tasks reducer - uses source/destination objects with index
      const { source, destination } = action
      if (!destination) return state

      const sourceColumnId = source.droppableId
      const destColumnId = destination.droppableId
      const sourceIndex = source.index
      const destIndex = destination.index

      // Get notes in source column sorted by position
      const sourceNotes = state
        .filter((n) => n.columnId === sourceColumnId)
        .sort((a, b) => (a.positionY || 0) - (b.positionY || 0) || (a.positionX || 0) - (b.positionX || 0))

      const movedNote = sourceNotes[sourceIndex]
      if (!movedNote) return state

      if (sourceColumnId === destColumnId) {
        // Same column reorder
        const reordered = [...sourceNotes]
        const [moved] = reordered.splice(sourceIndex, 1)
        reordered.splice(destIndex, 0, moved)

        // Assign new positions
        const baseY = 20
        const spacing = 100
        const updatedNotes = reordered.map((n, i) => ({
          ...n,
          positionY: baseY + i * spacing,
          positionX: n.positionX ?? 20,
        }))

        const otherNotes = state.filter((n) => n.columnId !== sourceColumnId)
        return [...otherNotes, ...updatedNotes]
      } else {
        // Cross column move
        const destNotes = state
          .filter((n) => n.columnId === destColumnId)
          .sort((a, b) => (a.positionY || 0) - (b.positionY || 0) || (a.positionX || 0) - (b.positionX || 0))

        // Remove from source
        const newSourceNotes = sourceNotes.filter((_, i) => i !== sourceIndex)
        // Insert into dest
        const newDestNotes = [...destNotes]
        newDestNotes.splice(destIndex, 0, { ...movedNote, columnId: destColumnId })

        // Assign new positions to both columns
        const baseY = 20
        const spacing = 100
        const updatedSource = newSourceNotes.map((n, i) => ({
          ...n,
          positionY: baseY + i * spacing,
          positionX: n.positionX ?? 20,
        }))
        const updatedDest = newDestNotes.map((n, i) => ({
          ...n,
          positionY: baseY + i * spacing,
          positionX: n.positionX ?? 20,
        }))

        const otherNotes = state.filter((n) => n.columnId !== sourceColumnId && n.columnId !== destColumnId)
        return [...otherNotes, ...updatedSource, ...updatedDest]
      }
    }
    case 'reset':
      return []
    default:
      return state
  }
}

// ---- Provider ----
const ProjectContext = createContext(null)

/**
 * ProjectProvider oczekuje `userId` (string lub null).
 * Gdy userId jest null (brak sesji) → pusta tablica, brak zapytań do Supabase.
 * Gdy userId się zmieni → przeładuj zadania z bazy.
 */
export function ProjectProvider({ children, userId }) {
  const [tasks, dispatch] = useReducer(reducer, [])
  const [loading, setLoading] = useState(true)
  const [stickyNotes, dispatchSticky] = useReducer(stickyNotesReducer, [])
  const [stickyLoading, setStickyLoading] = useState(true)
  const [columnRects, setColumnRects] = useState({})

  // Refs to always get latest state (avoids stale closure in callbacks)
  const tasksRef = useRef(tasks)
  tasksRef.current = tasks
  const stickyNotesRef = useRef(stickyNotes)
  stickyNotesRef.current = stickyNotes

  // Map optimistic IDs (sn-xxx, t-xxx) to real UUIDs from DB
  const optimisticIdMap = useRef(new Map())

  // Ładowanie zadań przy zmianie userId
  const loadTasks = useCallback(async () => {
    if (!userId) {
      dispatch({ type: 'init', tasks: [] })
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .eq('user_id', userId)
        .order('status')
        .order('position')
      if (error) throw error
      dispatch({ type: 'init', tasks: toTasks(data) })
    } catch (err) {
      console.error('Failed to load tasks:', err)
      dispatch({ type: 'init', tasks: [] })
    } finally {
      setLoading(false)
    }
  }, [userId])

  // Ładowanie notatek
  const loadStickyNotes = useCallback(async () => {
    if (!userId) {
      dispatchSticky({ type: 'init', notes: [] })
      setStickyLoading(false)
      return
    }
    setStickyLoading(true)
    try {
      const { data, error } = await supabase
        .from('sticky_notes')
        .select('*')
        .eq('user_id', userId)
        .order('position_y', { ascending: true })
        .order('position_x', { ascending: true })
      if (error) throw error
      dispatchSticky({ type: 'init', notes: toStickyNotes(data) })
    } catch (err) {
      console.error('Failed to load sticky notes:', err)
      dispatchSticky({ type: 'init', notes: [] })
    } finally {
      setStickyLoading(false)
    }
  }, [userId])

  useEffect(() => {
    loadTasks()
    loadStickyNotes()
  }, [loadTasks, loadStickyNotes])

  // Pomocnicza: powiadomienie o błędzie + przeładowanie
  const handleError = useCallback((err, actionName) => {
    console.error(`Supabase ${actionName} error:`, err)
    // Toast jest w UI, ale store nie ma dostępu do useToast — logujemy do konsoli.
    // App/TopBar używa useToast, więc ewentualne toasty do odczytu błędów z UI.
    loadTasks() // odzyskaj spójność z bazy
  }, [loadTasks])

  const handleStickyError = useCallback((err, actionName) => {
    console.error(`Supabase ${actionName} error:`, err)
    loadStickyNotes()
  }, [loadStickyNotes])

  // ---- API mutacji (optymistyczne) ----

  const addTask = useCallback(async (data) => {
    if (!userId) return null
    const optimisticTask = {
      id: uid('t'),
      createdAt: Date.now(),
      completedAt: null,
      subtasks: data.subtasks || [],
      ...data,
    }
    dispatch({ type: 'add', task: optimisticTask })
    try {
      const { data: inserted, error } = await supabase
        .from('tasks')
        .insert(toRow(optimisticTask, userId))
        .select()
        .single()
      if (error) throw error
      // Zastąp optymistyczne ID prawdziwym z bazy (uuid)
      const realTask = toTask(inserted)
      // Map optimistic ID -> real UUID for instant lookup
      optimisticIdMap.current.set(optimisticTask.id, realTask.id)
      // Podmień widmo `t-...` prawdziwym zadaniem (inaczej na liście zostają
      // dwa karty i edycja po starym id psuje harmonogramy push).
      dispatch({ type: 'update', task: realTask, from: optimisticTask.id })
      return realTask
    } catch (err) {
      handleError(err, 'addTask')
      return null
    }
  }, [userId, handleError])

  /**
   * Rozwiąż optymistyczne id (`t-...`) do prawdziwego UUID z bazy.
   * Mechanizm push (cancel/schedule w `task-reminder`) działa tylko na UUID —
   * wiersz `push_schedules` bez `task_id` nie da się już anulować.
   * Zwraca `null`, gdy nie da się ustalić prawdziwego id.
   */
  const resolveTaskId = useCallback(async (id) => {
    if (!id || typeof id !== 'string') return id
    if (!id.startsWith('t-')) return id

    const mappedId = optimisticIdMap.current.get(id)
    if (mappedId) return mappedId

    if (!userId) return null
    const existingTask = tasksRef.current.find((t) => t.id === id)
    if (!existingTask) return null

    try {
      const { data } = await supabase
        .from('tasks')
        .select('id')
        .eq('user_id', userId)
        .eq('title', existingTask.title)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (data) {
        optimisticIdMap.current.set(id, data.id)
        return data.id
      }
    } catch (err) {
      console.warn('[resolveTaskId] Nie udało się ustalić UUID:', err)
    }
    return null
  }, [userId])

  const updateTask = useCallback(async (task) => {
    if (!userId) return
    dispatch({ type: 'update', task })
    const prevTask = tasksRef.current.find((t) => t.id === task.id)
    if (task.status === 'done' && prevTask?.status !== 'done') fireConfetti()

    // If optimistic ID (t-...), look up real UUID from map first, then DB
    let dbId = task.id
    if (task.id.startsWith('t-')) {
      const mappedId = optimisticIdMap.current.get(task.id)
      if (mappedId) {
        dbId = mappedId
      } else {
        try {
          const currentTasks = tasksRef.current
          const existingTask = currentTasks.find(t => t.id === task.id)
          if (existingTask) {
            const { data } = await supabase
              .from('tasks')
              .select('id')
              .eq('user_id', userId)
              .eq('title', existingTask.title)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
            if (data) {
              dbId = data.id
              optimisticIdMap.current.set(task.id, dbId)
            }
          }
        } catch (err) {
          console.warn('[updateTask] Could not find real UUID:', err)
        }
      }
    }

    try {
      const { error } = await supabase.from('tasks').update(toRow(task, userId)).eq('id', dbId)
      if (error) throw error
    } catch (err) {
      handleError(err, 'updateTask')
    }
  }, [userId, handleError])

  const deleteTask = useCallback(async (id) => {
    if (!userId) return
    dispatch({ type: 'delete', id })

    // If optimistic ID (t-...), look up real UUID from map first, then DB
    let dbId = id
    if (id.startsWith('t-')) {
      const mappedId = optimisticIdMap.current.get(id)
      if (mappedId) {
        dbId = mappedId
      } else {
        try {
          const currentTasks = tasksRef.current
          const task = currentTasks.find(t => t.id === id)
          if (task) {
            const { data } = await supabase
              .from('tasks')
              .select('id')
              .eq('user_id', userId)
              .eq('title', task.title)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
            if (data) {
              dbId = data.id
              optimisticIdMap.current.set(id, dbId)
            }
          }
        } catch (err) {
          console.warn('[deleteTask] Could not find real UUID:', err)
        }
      }
    }

    try {
      const { error } = await supabase.from('tasks').delete().eq('id', dbId)
      if (error) throw error
    } catch (err) {
      handleError(err, 'deleteTask')
    }
  }, [userId, handleError])

  const setStatus = useCallback(async (id, status) => {
    if (!userId) return
    dispatch({ type: 'setStatus', id, status })
    if (status === 'done') fireConfetti()

    // If optimistic ID (t-...), look up real UUID from map first, then DB
    let dbId = id
    if (id.startsWith('t-')) {
      const mappedId = optimisticIdMap.current.get(id)
      if (mappedId) {
        dbId = mappedId
      } else {
        try {
          const currentTasks = tasksRef.current
          const task = currentTasks.find(t => t.id === id)
          if (task) {
            const { data } = await supabase
              .from('tasks')
              .select('id')
              .eq('user_id', userId)
              .eq('title', task.title)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
            if (data) {
              dbId = data.id
              optimisticIdMap.current.set(id, dbId)
            }
          }
        } catch (err) {
          console.warn('[setStatus] Could not find real UUID:', err)
        }
      }
    }

    try {
      const { error } = await supabase
        .from('tasks')
        .update({ status, completed_at: status === 'done' ? new Date().toISOString() : null })
        .eq('id', dbId)
      if (error) throw error
    } catch (err) {
      handleError(err, 'setStatus')
    }
  }, [userId, handleError])

  const archiveTask = useCallback(async (id, archived) => {
    if (!userId) return
    dispatch({ type: 'setArchive', id, archived })

    // If optimistic ID (t-...), look up real UUID from map first, then DB
    let dbId = id
    if (id.startsWith('t-')) {
      const mappedId = optimisticIdMap.current.get(id)
      if (mappedId) {
        dbId = mappedId
      } else {
        try {
          const currentTasks = tasksRef.current
          const task = currentTasks.find(t => t.id === id)
          if (task) {
            const { data } = await supabase
              .from('tasks')
              .select('id')
              .eq('user_id', userId)
              .eq('title', task.title)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
            if (data) {
              dbId = data.id
              optimisticIdMap.current.set(id, dbId)
            }
          }
        } catch (err) {
          console.warn('[archiveTask] Could not find real UUID:', err)
        }
      }
    }

    try {
      const { error } = await supabase
        .from('tasks')
        .update({ archived })
        .eq('id', dbId)
      if (error) throw error
    } catch (err) {
      handleError(err, 'archiveTask')
    }
  }, [userId, handleError])

  const toggleSub = useCallback(async (taskId, subId) => {
    if (!userId) return
    dispatch({ type: 'toggleSub', taskId, subId })
    // Pobierz zaktualizowane zadanie ze stanu i zapisz subtasks
    // Używamy timeout 0, by reducer zdążył zaktualizować stan
    setTimeout(() => {
      const task = tasksRef.current.find((t) => t.id === taskId)
      if (task) {
        supabase
          .from('tasks')
          .update({ subtasks: task.subtasks })
          .eq('id', taskId)
          .then(({ error }) => {
            if (error) handleError(error, 'toggleSub')
          })
      }
    }, 0)
  }, [userId, handleError])

  const onDragEnd = useCallback(async (result) => {
    if (!userId) return
    const { source, destination, draggableId } = result
    if (!destination) return

    // Check if it's a sticky note (draggableId starts with 'sn-')
    const isStickyNote = draggableId.startsWith('sn-')

    // Get current sticky notes count for index conversion (sticky notes render first)
    const currentStickyNotes = stickyNotesRef.current
    const sourceStickyCount = currentStickyNotes.filter(n => n.columnId === source.droppableId).length
    const destStickyCount = currentStickyNotes.filter(n => n.columnId === destination.droppableId).length

    if (isStickyNote) {
      // Handle sticky note drag - use SAME pattern as tasks
      // Sticky notes render first, so source.index === sticky-note index in source column
      // But destination.index is index in COMBINED list of dest column - clamp to dest sticky count
      const stickySourceIndex = source.index
      const stickyDestIndex = Math.min(destination.index, destStickyCount)

      // Optymistyczny reorder - dispatch to sticky notes reducer
      dispatchSticky({
        type: 'reorder',
        source: { ...source, index: stickySourceIndex },
        destination: { ...destination, index: stickyDestIndex },
      })

      // Use ref to get fresh stickyNotes state (avoids stale closure)
      const sourceStickyNotes = currentStickyNotes.filter(n => n.columnId === source.droppableId)
        .sort((a, b) => (a.positionY || 0) - (b.positionY || 0) || (a.positionX || 0) - (b.positionX || 0))
      const destStickyNotes = currentStickyNotes.filter(n => n.columnId === destination.droppableId)
        .sort((a, b) => (a.positionY || 0) - (b.positionY || 0) || (a.positionX || 0) - (b.positionX || 0))

      const sourceColumnId = source.droppableId
      const destColumnId = destination.droppableId

      // Build position updates for DB (same logic as tasks)
      const updates = []
      const baseY = 20
      const spacing = 100

      if (sourceColumnId === destColumnId) {
        // Same column - reorder positions
        const reordered = [...sourceStickyNotes]
        const [moved] = reordered.splice(stickySourceIndex, 1)
        reordered.splice(stickyDestIndex, 0, moved)

        for (let i = 0; i < reordered.length; i++) {
          const n = reordered[i]
          const newPositionY = baseY + i * spacing
          if (n.positionY !== newPositionY) {
            updates.push(
              supabase
                .from('sticky_notes')
                .update({
                  position_x: n.positionX,
                  position_y: newPositionY,
                  z_index: n.zIndex,
                  updated_at: new Date().toISOString(),
                })
                .eq('id', n.id.startsWith('sn-') ? (optimisticIdMap.current.get(n.id) || n.id) : n.id)
            )
          }
        }
      } else {
        // Cross column - remove from source, add to dest
        const sourceNote = sourceStickyNotes[stickySourceIndex]
        const newSourceStickyNotes = sourceStickyNotes.filter((_, i) => i !== stickySourceIndex)
        const newDestStickyNotes = [...destStickyNotes]
        newDestStickyNotes.splice(stickyDestIndex, 0, { ...sourceNote, columnId: destColumnId })

        // Update positions in source column
        for (let i = 0; i < newSourceStickyNotes.length; i++) {
          const n = newSourceStickyNotes[i]
          const newPositionY = baseY + i * spacing
          if (n.positionY !== newPositionY) {
            updates.push(
              supabase
                .from('sticky_notes')
                .update({
                  position_x: n.positionX,
                  position_y: newPositionY,
                  z_index: n.zIndex,
                  updated_at: new Date().toISOString(),
                })
                .eq('id', n.id.startsWith('sn-') ? (optimisticIdMap.current.get(n.id) || n.id) : n.id)
            )
          }
        }
        // Update positions + column in dest column
        for (let i = 0; i < newDestStickyNotes.length; i++) {
          const n = newDestStickyNotes[i]
          const newPositionY = baseY + i * spacing
          if (n.positionY !== newPositionY || n.columnId !== destColumnId) {
            updates.push(
              supabase
                .from('sticky_notes')
                .update({
                  column_id: destColumnId,
                  position_x: n.positionX,
                  position_y: newPositionY,
                  z_index: n.zIndex,
                  updated_at: new Date().toISOString(),
                })
                .eq('id', n.id.startsWith('sn-') ? (optimisticIdMap.current.get(n.id) || n.id) : n.id)
            )
          }
        }
      }

      try {
        await Promise.all(updates)
        console.log('[StickyDrag] DB update OK')
      } catch (err) {
        console.error('[StickyDrag] DB update error - REVERTING:', err)
        // Revert by reloading (simple, reliable)
        loadStickyNotes()
      }
      return
    }

    // Handle task drag - convert renderIndex to typeIndex by subtracting sticky count
    const taskSourceIndex = source.index - sourceStickyCount
    const taskDestIndex = destination.index - destStickyCount

    // Optymistyczny reorder with converted indices
    dispatch({ type: 'reorder', source: { ...source, index: taskSourceIndex }, destination: { ...destination, index: taskDestIndex } })

    // Use ref to get fresh tasks state (avoids stale closure)
    const currentTasks = tasksRef.current

    // Oblicz nowy stan KOLUMN na podstawie result
    const sourceStatus = source.droppableId
    const destStatus = destination.droppableId
    const sourceIndex = taskSourceIndex
    const destIndex = taskDestIndex

    // Zbuduj mapę nowych pozycji dla obu kolumn
    const updates = []

    if (sourceStatus === destStatus) {
      // Przesunięcie w tej samej kolumnie
      const colTasks = currentTasks.filter((t) => t.status === sourceStatus)
      // Przesuń element w kopii tablicy
      const reordered = [...colTasks]
      const [moved] = reordered.splice(sourceIndex, 1)
      reordered.splice(destIndex, 0, moved)
      for (let i = 0; i < reordered.length; i++) {
        const t = reordered[i]
        if (t.position !== i) {
          updates.push(supabase.from('tasks').update({ position: i }).eq('id', t.id))
        }
      }
    } else {
      // Przesunięcie między kolumnami
      const sourceTasks = currentTasks.filter((t) => t.status === sourceStatus)
      const destTasks = currentTasks.filter((t) => t.status === destStatus)

      // Usuń z źródła
      const newSourceTasks = sourceTasks.filter((_, i) => i !== sourceIndex)
      // Wstaw do dest
      const newDestTasks = [...destTasks]
      const movedTask = sourceTasks[sourceIndex]
      newDestTasks.splice(destIndex, 0, movedTask)

      // Aktualizuj pozycje w źródle
      for (let i = 0; i < newSourceTasks.length; i++) {
        const t = newSourceTasks[i]
        if (t.position !== i) {
          updates.push(supabase.from('tasks').update({ position: i }).eq('id', t.id))
        }
      }
      // Aktualizuj pozycje + status w dest
      for (let i = 0; i < newDestTasks.length; i++) {
        const t = newDestTasks[i]
        const newStatus = t.id === movedTask.id ? destStatus : t.status
        if (t.position !== i || t.status !== newStatus) {
          updates.push(supabase.from('tasks').update({ status: newStatus, position: i }).eq('id', t.id))
        }
      }
      if (destStatus === 'done' && sourceStatus !== 'done') fireConfetti()
    }

    try {
      await Promise.all(updates)
    } catch (err) {
      handleError(err, 'onDragEnd')
    }
  }, [userId, handleError])

  // Handle sticky note drag end
  const handleStickyNoteDragEnd = useCallback(async (result) => {
    const { source, destination, draggableId } = result
    const noteId = draggableId.replace('sn-', '')
    const sourceColumnId = source.droppableId
    const destColumnId = destination.droppableId

    console.log('[StickyDrag] Start:', { noteId, sourceColumnId, destColumnId, sameColumn: sourceColumnId === destColumnId, sourceIndex: source.index, destIndex: destination.index })

    // Use ref to get fresh stickyNotes state
    const currentStickyNotes = stickyNotesRef.current

    // Find the note
    let note = currentStickyNotes.find((n) => n.id === noteId)
    if (!note) {
      console.error('[StickyDrag] Note not found in ref:', noteId, 'Available:', currentStickyNotes.map(n => n.id))
      return
    }

    console.log('[StickyDrag] Found note:', { id: note.id, columnId: note.columnId, posX: note.positionX, posY: note.positionY })

    // If note has optimistic ID (sn-...), look up real UUID from map FIRST (instant), then DB
    let dbNoteId = noteId
    const isOptimisticId = noteId.startsWith('sn-')
    if (isOptimisticId && userId) {
      // 1. Check instant map (populated when DB insert completes)
      const mappedId = optimisticIdMap.current.get(noteId)
      if (mappedId) {
        dbNoteId = mappedId
        console.log('[StickyDrag] Found real UUID from map:', dbNoteId)
      } else {
        // 2. Fallback: query DB (in case map not populated yet)
        try {
          const { data, error } = await supabase
            .from('sticky_notes')
            .select('id, created_at')
            .eq('user_id', userId)
            .eq('content', note.content)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (!error && data) {
            dbNoteId = data.id
            optimisticIdMap.current.set(noteId, dbNoteId) // cache for next time
            console.log('[StickyDrag] Found real UUID from DB:', dbNoteId)
          } else {
            console.warn('[StickyDrag] No matching note found in DB for content:', note.content)
          }
        } catch (err) {
          console.warn('[StickyDrag] Could not find real UUID, using optimistic:', err)
        }
      }
    }

    // Get all sticky notes in the source column, sorted by current position
    const sourceNotes = currentStickyNotes
      .filter((n) => n.columnId === sourceColumnId)
      .sort((a, b) => (a.positionY || 0) - (b.positionY || 0) || (a.positionX || 0) - (b.positionX || 0))

    const sourceStickyCount = sourceNotes.length

    console.log('[StickyDrag] Source notes:', sourceNotes.map(n => ({ id: n.id, posY: n.positionY })))

    // If dropped in same column, reorder based on drag result
    if (sourceColumnId === destColumnId) {
      // Sticky notes render first in combined list, so renderIndex === sticky-note index
      const stickySourceIndex = source.index
      const stickyDestIndex = Math.min(destination.index, sourceStickyCount)

      // Single optimistic dispatch - reducer handles full reorder
      dispatchSticky({
        type: 'reorder',
        noteId,
        sourceColumnId,
        destIndex: stickyDestIndex,
        columnId: sourceColumnId,
        positionX: 20,
        positionY: 20, // will be recalculated by reducer
        zIndex: note.zIndex,
      })

      // Persist all to DB
      try {
        const baseY = 20
        const spacing = 100
        const reorderedNotes = [...sourceNotes]
        reorderedNotes.splice(stickyDestIndex, 0, reorderedNotes.splice(stickySourceIndex, 1)[0])

        const updates = reorderedNotes.map((n, i) => {
          const newPositionY = baseY + i * spacing
          return supabase
            .from('sticky_notes')
            .update({
              position_x: n.positionX,
              position_y: newPositionY,
              z_index: n.zIndex,
              updated_at: new Date().toISOString(),
            })
            .eq('id', n.id.startsWith('sn-') ? (optimisticIdMap.current.get(n.id) || n.id) : n.id)
        })
        await Promise.all(updates)
        console.log('[StickyDrag] Same column reorder OK')
      } catch (err) {
        console.error('[StickyDrag] Same column reorder error - REVERTING:', err)
        // REVERT: single dispatch to restore original order
        dispatchSticky({
          type: 'reorder',
          noteId,
          sourceColumnId,
          destIndex: stickySourceIndex,
          columnId: sourceColumnId,
          positionX: note.positionX,
          positionY: note.positionY,
          zIndex: note.zIndex,
        })
        handleStickyError(err, 'moveStickyNote')
      }
      return
    }

    // Cross-column move: get sticky notes in destination column
    const destNotes = currentStickyNotes
      .filter((n) => n.columnId === destColumnId)
      .sort((a, b) => (a.positionY || 0) - (b.positionY || 0) || (a.positionX || 0) - (b.positionX || 0))

    console.log('[StickyDrag] Dest notes count:', destNotes.length)

    // Position at end of sticky notes in new column
    const noteCount = destNotes.length
    const newPositionX = 20
    const newPositionY = 20 + noteCount * 100

    // Optimistic update - include sourceColumnId so reducer reorders both columns
    console.log('[StickyDrag] Dispatching optimistic reorder to:', destColumnId)
    dispatchSticky({
      type: 'reorder',
      noteId,
      sourceColumnId, // Include so reducer reorders source column too
      destIndex: noteCount, // Insert at end of dest column
      columnId: destColumnId,
      positionX: newPositionX,
      positionY: newPositionY,
      zIndex: note.zIndex,
    })

    // Persist to DB using real UUID
    try {
      const { error } = await supabase
        .from('sticky_notes')
        .update({
          column_id: destColumnId,
          position_x: newPositionX,
          position_y: newPositionY,
          z_index: note.zIndex,
          updated_at: new Date().toISOString(),
        })
        .eq('id', dbNoteId)
      if (error) throw error
      console.log('[StickyDrag] DB update OK')
    } catch (err) {
      console.error('[StickyDrag] DB update error - REVERTING optimistic update:', err)
      // REVERT: move note back to source column with proper reorder
      dispatchSticky({
        type: 'reorder',
        noteId,
        sourceColumnId: destColumnId, // Was in dest, moving back to source
        destIndex: 0, // Find original position in source - use 0 to prepend, reducer will sort
        columnId: sourceColumnId,
        positionX: note.positionX,
        positionY: note.positionY,
        zIndex: note.zIndex,
      })
      handleStickyError(err, 'moveStickyNote')
    }
  }, [userId, handleError])

  const reset = useCallback(() => {
    dispatch({ type: 'reset' })
  }, [])

  // Clear all local data (used after account deletion)
  const clearAllData = useCallback(() => {
    dispatch({ type: 'reset' })
    dispatchSticky({ type: 'reset' })
    // Clear optimistic ID map
    optimisticIdMap.current.clear()
  }, [])

  // ---- Sticky Notes API ----

  const addStickyNote = useCallback(async (data) => {
    if (!userId) return null
    const optimisticNote = {
      id: uid('sn'),
      content: data.content ?? '',
      color: data.color ?? 'yellow',
      columnId: data.columnId ?? null,
      positionX: data.positionX ?? 0,
      positionY: data.positionY ?? 0,
      zIndex: data.zIndex ?? 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    dispatchSticky({ type: 'add', note: optimisticNote })

    // Save to DB in background
    supabase
      .from('sticky_notes')
      .insert(toStickyRow(optimisticNote, userId))
      .select()
      .single()
      .then(({ data: inserted, error }) => {
        if (error) throw error
        const realNote = toStickyNote(inserted)
        // Map optimistic ID -> real UUID for instant lookup
        optimisticIdMap.current.set(optimisticNote.id, realNote.id)
        dispatchSticky({ type: 'update', note: realNote })
      })
      .catch((err) => {
        handleStickyError(err, 'addStickyNote')
      })

    // Return optimistic note immediately so caller can open editor
    return optimisticNote
  }, [userId, handleStickyError])

  const updateStickyNote = useCallback(async (note) => {
    if (!userId) return
    dispatchSticky({ type: 'update', note })

    // If optimistic ID (sn-...), look up real UUID from map first
    let dbId = note.id
    if (note.id.startsWith('sn-')) {
      // 1. Check instant map (populated when DB insert completes)
      const mappedId = optimisticIdMap.current.get(note.id)
      if (mappedId) {
        dbId = mappedId
      } else {
        // 2. Fallback: query DB (in case map not populated yet)
        try {
          const currentNotes = stickyNotesRef.current
          const existingNote = currentNotes.find(n => n.id === note.id)
          if (existingNote) {
            const { data } = await supabase
              .from('sticky_notes')
              .select('id')
              .eq('user_id', userId)
              .eq('content', existingNote.content)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
            if (data) {
              dbId = data.id
              optimisticIdMap.current.set(note.id, dbId) // cache for next time
            }
          }
        } catch (err) {
          console.warn('[updateStickyNote] Could not find real UUID:', err)
        }
      }
    }

    try {
      const { error } = await supabase.from('sticky_notes').update(toStickyRow(note, userId)).eq('id', dbId)
      if (error) throw error
    } catch (err) {
      handleStickyError(err, 'updateStickyNote')
    }
  }, [userId, handleStickyError])

  const deleteStickyNote = useCallback(async (id) => {
    if (!userId) return
    dispatchSticky({ type: 'delete', id })

    // If optimistic ID (sn-...), look up real UUID from map first
    let dbId = id
    if (id.startsWith('sn-')) {
      // 1. Check instant map (populated when DB insert completes)
      const mappedId = optimisticIdMap.current.get(id)
      if (mappedId) {
        dbId = mappedId
      } else {
        // 2. Fallback: query DB
        try {
          const currentNotes = stickyNotesRef.current
          const note = currentNotes.find(n => n.id === id)
          if (note) {
            const { data } = await supabase
              .from('sticky_notes')
              .select('id')
              .eq('user_id', userId)
              .eq('content', note.content)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
            if (data) {
              dbId = data.id
              optimisticIdMap.current.set(id, dbId)
            }
          }
        } catch (err) {
          console.warn('[deleteStickyNote] Could not find real UUID:', err)
        }
      }
    }

    try {
      const { error } = await supabase.from('sticky_notes').delete().eq('id', dbId)
      if (error) throw error
    } catch (err) {
      handleStickyError(err, 'deleteStickyNote')
    }
  }, [userId, handleStickyError])

  const moveStickyNote = useCallback(async (noteId, columnId, positionX, positionY, zIndex) => {
    if (!userId) return
    dispatchSticky({ type: 'reorder', noteId, columnId, positionX, positionY, zIndex })

    // If optimistic ID (sn-...), look up real UUID from map first
    let dbId = noteId
    if (noteId.startsWith('sn-')) {
      // 1. Check instant map (populated when DB insert completes)
      const mappedId = optimisticIdMap.current.get(noteId)
      if (mappedId) {
        dbId = mappedId
      } else {
        // 2. Fallback: query DB
        try {
          const currentNotes = stickyNotesRef.current
          const note = currentNotes.find(n => n.id === noteId)
          if (note) {
            const { data } = await supabase
              .from('sticky_notes')
              .select('id')
              .eq('user_id', userId)
              .eq('content', note.content)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
            if (data) {
              dbId = data.id
              optimisticIdMap.current.set(noteId, dbId)
            }
          }
        } catch (err) {
          console.warn('[moveStickyNote] Could not find real UUID:', err)
        }
      }
    }

    try {
      const { error } = await supabase
        .from('sticky_notes')
        .update({ column_id: columnId, position_x: positionX, position_y: positionY, z_index: zIndex, updated_at: new Date().toISOString() })
        .eq('id', dbId)
      if (error) throw error
    } catch (err) {
      handleStickyError(err, 'moveStickyNote')
    }
  }, [userId, handleStickyError])

  // Column rects for cross-column drag detection
  const updateColumnRect = useCallback((columnId, rect) => {
    setColumnRects(prev => ({ ...prev, [columnId]: rect }))
  }, [])

  const api = useMemo(
    () => ({
      tasks,
      loading,
      stickyNotes,
      stickyLoading,
      columnRects,
      addTask,
      updateTask,
      deleteTask,
      resolveTaskId,
      setStatus,
      toggleSub,
      onDragEnd,
      reset,
      clearAllData,
      archiveTask,
      // Sticky notes
      addStickyNote,
      updateStickyNote,
      deleteStickyNote,
      moveStickyNote,
      updateColumnRect,
    }),
    [
      tasks,
      loading,
      stickyNotes,
      stickyLoading,
      columnRects,
      addTask,
      updateTask,
      deleteTask,
      resolveTaskId,
      setStatus,
      toggleSub,
      onDragEnd,
      reset,
      clearAllData,
      archiveTask,
      addStickyNote,
      updateStickyNote,
      deleteStickyNote,
      moveStickyNote,
      updateColumnRect,
    ]
  )

  return <ProjectContext.Provider value={api}>{children}</ProjectContext.Provider>
}

export function useProject() {
  const ctx = useContext(ProjectContext)
  if (!ctx) throw new Error('useProject must be used within ProjectProvider')
  return ctx
}

/** Grupuje zadania wg statusu — używane w widokach (archiwizowane nie wracają do done) */
export function groupByStatus(tasks) {
  const groups = { todo: [], inprogress: [], done: [] }
  for (const t of tasks) {
    if (t.archived) continue // Archwizowane zadań nie pokazujemy na tablicy
    groups[t.status]?.push(t)
  }
  return groups
}

/** Lista unikalnych tagów z licznikami, posortowana wg popularności */
export function tagCounts(tasks) {
  const map = new Map()
  for (const t of tasks) for (const tag of t.tags || []) map.set(tag, (map.get(tag) || 0) + 1)
  return [...map.entries()].sort((a, b) => b[1] - a[1])
}