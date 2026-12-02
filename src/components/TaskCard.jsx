import { useState } from 'react'
import { Draggable } from '@hello-pangea/dnd'
import { Trash2, Check, ListChecks, GripVertical, Archive } from 'lucide-react'
import { useProject } from '../store'
import { initials, avatarColor } from '../utils'
import { useEditor, useToast } from '../ui'
import { DueChip, PriorityChip } from './chips'
import ConfirmDeleteModal from './ConfirmDeleteModal'
import { cancelReminder, PUSH_RESULT } from '../lib/push'

export default function TaskCard({ task, index }) {
  const { setStatus, deleteTask, archiveTask } = useProject()
  const { openEditor } = useEditor()
  const { toast } = useToast()
  const done = task.status === 'done'
  const subsDone = (task.subtasks || []).filter((s) => s.done).length
  const subsTotal = (task.subtasks || []).length
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false)

  const complete = async (e) => {
    e.stopPropagation()
    // Anuluj harmonogram push jeśli istnieje.
    if (task._scheduleId && !done) {
      cancelReminder(task._scheduleId, 'zakonczona')
    }
    setStatus(task.id, done ? 'todo' : 'done')
    if (!done) toast('Zadanie ukończone �����', 'success')
  }

  const confirmDelete = (e) => {
    e.stopPropagation()
    setShowDeleteConfirm(true)
  }

  const handleDeleteConfirm = async () => {
    // Anuluj harmonogram push jeśli istnieje.
    if (task._scheduleId) {
      cancelReminder(task._scheduleId, 'zakonczona')
    }
    deleteTask(task.id)
    toast('Usunięto zadanie', 'default')
    setShowDeleteConfirm(false)
  }

  const handleDeleteCancel = () => {
    setShowDeleteConfirm(false)
  }

  const confirmArchive = (e) => {
    e.stopPropagation()
    setShowArchiveConfirm(true)
  }

  const handleArchiveConfirm = async () => {
    // Anuluj harmonogram push jeśli istnieje.
    if (task._scheduleId) {
      cancelReminder(task._scheduleId, 'zakonczona')
    }
    archiveTask(task.id, true)
    toast('Zadanie archiwizowane', 'success')
    setShowArchiveConfirm(false)
  }

  const handleArchiveCancel = () => {
    setShowArchiveConfirm(false)
  }

  return (
    <Draggable draggableId={task.id} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          onClick={() => openEditor(task)}
          className={`group relative mb-2.5 cursor-pointer rounded-2xl border p-3.5 transition-all duration-200
            ${
              snapshot.isDragging
                ? 'z-20 rotate-[.6deg] scale-[1.02] border-navy-300 bg-white shadow-xl shadow-slate-900/10 ring-2 ring-navy-500/40 dark:border-navy-500/50 dark:bg-slate-800'
                : done
                  ? 'border-slate-200/70 bg-white/70 shadow-sm dark:border-white/5 dark:bg-slate-900/50'
                  : 'border-slate-200/90 bg-white shadow-sm hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-900/5 dark:border-white/10 dark:bg-slate-900 dark:hover:border-white/20'
            }`}
        >
          {/* Drag handle bar at top - separate from content */}
          <div
            {...provided.dragHandleProps}
            className="relative -mx-3.5 -mt-3.5 mb-2 h-8 rounded-t-2xl flex items-center justify-between px-2 bg-slate-200/50 dark:bg-white/10 hover:bg-slate-200/80 dark:hover:bg-white/20 transition-colors cursor-grab touch-none active:cursor-grabbing group-hover:opacity-100 opacity-60"
            style={{ cursor: 'grab' }}
            aria-label="Przeciągnij zadanie"
          >
            <GripVertical className="h-4 w-4 text-slate-400" />
            {/* Action buttons on drag handle bar (consistent with StickyNote) */}
            <div className="flex items-center gap-1.5">
              {/* Archive button - only for done tasks */}
              {done && !task.archived && (
                <button
                  onClick={confirmArchive}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-400 transition active:scale-90 md:opacity-0 md:group-hover:opacity-100"
                  aria-label="Archiwizuj zadanie"
                >
                  <Archive className="h-4 w-4" />
                </button>
              )}
              {/* Delete button - always visible on mobile, hover on desktop */}
              <button
                onClick={confirmDelete}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400 transition active:scale-90 md:opacity-0 md:group-hover:opacity-100"
                aria-label="Usuń zadanie"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!done && task.priority === 'high' && (
            <span className="pointer-events-none absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-gradient-to-r from-rose-500/70 to-rose-400/40" />
          )}

          <div className="flex items-start gap-2.5">
            {/* Checkbox ukończenia */}
            <button
              onClick={complete}
              aria-label={done ? 'Oznacz jako niezrobione' : 'Oznacz jako zrobione'}
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-200 active:scale-90 ${
                done
                  ? 'border-emerald-500 bg-emerald-500 text-white'
                  : 'border-slate-300 text-transparent hover:border-navy-400 hover:text-navy-400 dark:border-slate-600'
              }`}
            >
              <Check className="h-3 w-3 animate-pop" strokeWidth={3} />
            </button>

            <div className="min-w-0 flex-1">
              <div className={`text-[13.5px] font-semibold leading-snug ${done ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'}`}>
                {task.title}
              </div>

              {!done && task.description && (
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400 dark:text-slate-500">{task.description}</p>
              )}

              {(task.dueDate || task.priority) && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <DueChip dueDate={task.dueDate} dueDateEnd={task.dueDateEnd} done={done} />
                  <PriorityChip priority={task.priority} done={done} />
                </div>
              )}

              {(task.tags?.length > 0 || subsTotal > 0 || task.assignee) && (
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {subsTotal > 0 && (
                      <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                        <ListChecks className="h-3 w-3" />
                        {subsDone}/{subsTotal}
                      </span>
                    )}
                    {subsTotal > 0 && subsDone === subsTotal && !done && (
                      <span className="h-1 w-8 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                        <span className="block h-full bg-emerald-400" style={{ width: '100%' }} />
                      </span>
                    )}
                    <div className="flex min-w-0 items-center gap-1 overflow-hidden">
                      {(task.tags || []).slice(0, 3).map((tag) => (
                        <span key={tag} className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-white/5 dark:text-slate-400">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {task.assignee && (
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm ${avatarColor(task.assignee)}`}
                      title={task.assignee}
                    >
                      {initials(task.assignee)}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Delete confirmation modal - portal to avoid clipping */}
          <ConfirmDeleteModal
            isOpen={showDeleteConfirm}
            onConfirm={handleDeleteConfirm}
            onCancel={handleDeleteCancel}
            title="Usuń zadanie?"
            message="Ta akcja jest nieodwracalna. Zadanie"
            itemName={task.title}
          />

          {/* Archive confirmation modal - portal to avoid clipping */}
          <ConfirmDeleteModal
            isOpen={showArchiveConfirm}
            onConfirm={handleArchiveConfirm}
            onCancel={handleArchiveCancel}
            title="Archiwizuj zadanie?"
            message="Zadanie zostanie przeniesione do Archiwum. Będziesz mógł je odzyskać w widoku Archiwum."
            itemName={task.title}
            confirmText="Archiwizuj"
            confirmClassName="btn-emerald"
          />
        </div>
      )}
    </Draggable>
  )
}