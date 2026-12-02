import { Pencil, Trash2, Check, AlertTriangle, CalendarDays, ListChecks, RotateCcw } from 'lucide-react'
import { useProject } from '../store'
import { useEditor, useToast } from '../ui'
import { formatDate, isOverdue, isToday, initials, avatarColor } from '../utils'
import { DueChip, PriorityChip } from './chips'
import ConfirmDeleteModal from './ConfirmDeleteModal'
import { useState } from 'react'
import { cancelReminder, PUSH_RESULT } from '../lib/push'

export default function TaskRowCard({ task }) {
  const { setStatus, deleteTask, archiveTask } = useProject()
  const { openEditor } = useEditor()
  const { toast } = useToast()
  const done = task.status === 'done'
  const subsDone = (task.subtasks || []).filter((s) => s.done).length
  const subsTotal = (task.subtasks || []).length
  const [showUnarchiveConfirm, setShowUnarchiveConfirm] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const complete = async (e) => {
    e.stopPropagation()
    // Anuluj harmonogram push jeśli istnieje.
    if (task._scheduleId && !done) {
      cancelReminder(task._scheduleId, 'zakonczona')
    }
    setStatus(task.id, done ? 'todo' : 'done')
    if (!done) toast('Zadanie ukończone ���', 'success')
  }

  const handleUnarchive = async (e) => {
    e.stopPropagation()
    // Anuluj harmonogram push jeśli istnieje.
    if (task._scheduleId) {
      cancelReminder(task._scheduleId, 'zakonczona')
    }
    archiveTask(task.id, false)
    toast('Zadanie przywrócone do "Zrobione"', 'success')
    setShowUnarchiveConfirm(false)
  }

  const handleUnarchiveConfirm = () => {
    handleUnarchive({ stopPropagation: () => {} })
  }

  const handleUnarchiveCancel = () => {
    setShowUnarchiveConfirm(false)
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

  return (
    <div
      onClick={() => openEditor(task)}
      className={`group flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 transition-all ${
        done
          ? 'border-slate-200/60 bg-white/50 dark:border-white/5 dark:bg-white/[.02]'
          : 'border-slate-200/80 bg-white shadow-sm hover:-translate-y-px hover:shadow-md hover:shadow-slate-900/5 dark:border-white/10 dark:bg-slate-900'
      }`}
    >
      <button
        onClick={complete}
        aria-label={done ? 'Oznacz jako niezrobione' : 'Oznacz jako zrobione'}
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 ${
          done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 text-transparent hover:border-navy-400 hover:text-navy-500 dark:border-slate-600'
        }`}
      >
        <Check className="h-3 w-3 animate-pop" strokeWidth={3} />
      </button>

      <div className="min-w-0 flex-1">
        <div className={`text-sm font-semibold ${done ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'}`}>
          {task.title}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <DueChip dueDate={task.dueDate} dueDateEnd={task.dueDateEnd} done={done} />
          <PriorityChip priority={task.priority} done={done} />
          {subsTotal > 0 && (
            <span className={`flex items-center gap-1 text-[11px] font-medium ${subsDone === subsTotal && !done ? 'text-emerald-500' : 'text-slate-400 dark:text-slate-500'}`}>
              <ListChecks className="h-3 w-3" />
              {subsDone}/{subsTotal}
            </span>
          )}
          {(task.tags || []).slice(0, 3).map((tag) => (
            <span key={tag} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-white/5 dark:text-slate-400">
              #{tag}
            </span>
          ))}
        </div>
      </div>

      {task.assignee && (
        <span
          className={`hidden h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-sm sm:flex ${avatarColor(task.assignee)}`}
          title={task.assignee}
        >
          {initials(task.assignee)}
        </span>
      )}

      <div className="flex shrink-0 items-center gap-1 md:gap-0.5 md:opacity-0 md:transition-opacity md:group-hover:opacity-100">
        <button
          onClick={(e) => {
            e.stopPropagation()
            openEditor(task)
          }}
          className="hidden rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:hover:bg-white/10 dark:hover:text-white sm:block"
          aria-label="Edytuj"
        >
          <Pencil className="h-4 w-4" />
        </button>

        {/* Unarchive button - only for archived tasks in Archive view */}
        {task.archived && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              setShowUnarchiveConfirm(true)
            }}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-600 active:scale-90 dark:hover:bg-emerald-500/10"
            aria-label="Przywróć do Zrobione"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}

        <button
          onClick={confirmDelete}
          className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-90 dark:hover:bg-rose-500/10"
          aria-label="Usuń"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Unarchive confirmation modal */}
      <ConfirmDeleteModal
        isOpen={showUnarchiveConfirm}
        onConfirm={handleUnarchiveConfirm}
        onCancel={handleUnarchiveCancel}
        title="Przywróć zadanie?"
        message="Zadanie wróci do kolumny Zrobione na tablicy."
        itemName={task.title}
        confirmText="Przywróć"
        confirmClassName="btn-emerald"
        icon={RotateCcw}
        iconBgClass="bg-emerald-100 dark:bg-emerald-500/20"
        iconColorClass="text-emerald-600 dark:text-emerald-400"
      />

      {/* Delete confirmation modal */}
      <ConfirmDeleteModal
        isOpen={showDeleteConfirm}
        onConfirm={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
        title="Usuń zadanie?"
        message="Ta akcja jest nieodwracalna. Zadanie"
        itemName={task.title}
      />
    </div>
  )
}