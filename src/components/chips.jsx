import { Calendar, AlertCircle } from 'lucide-react'
import { PRIORITIES } from '../store'
import { formatDateRange, isOverdueRange, isTodayRange } from '../utils'

export function DueChip({ dueDate, dueDateEnd, done }) {
  if (!dueDate) return null
  const overdue = !done && isOverdueRange(dueDate, dueDateEnd)
  const today = !done && isTodayRange(dueDate, dueDateEnd)
  const cls = overdue
    ? 'bg-rose-50 text-rose-600 ring-rose-200/70 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/20'
    : today
      ? 'bg-navy-50 text-navy-600 ring-navy-200/70 dark:bg-navy-500/10 dark:text-navy-300 dark:ring-navy-500/20'
      : 'bg-slate-50 text-slate-500 ring-slate-200/70 dark:bg-white/5 dark:text-slate-400 dark:ring-white/10'
  return (
    <span className={`chip ring-1 ${cls}`}>
      {overdue ? <AlertCircle className="h-3 w-3" /> : <Calendar className="h-3 w-3" />}
      {done ? 'zrobione' : formatDateRange(dueDate, dueDateEnd)}
    </span>
  )
}

export function PriorityChip({ priority, done }) {
  const prio = PRIORITIES[priority] || PRIORITIES.medium
  if (done) return null
  return (
    <span className={`chip ring-1 ${prio.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${prio.dot}`} />
      {prio.label}
    </span>
  )
}