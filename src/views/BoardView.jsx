import { DragDropContext } from '@hello-pangea/dnd'
import { memo, useState, useCallback } from 'react'
import { useProject, STATUSES, groupByStatus } from '../store'
import { useNav } from '../ui'
import { matchesSearch } from '../utils'
import Column from '../components/Column'
import CalendarFilter from '../components/CalendarFilter'

const COLUMN_CONFIG = Object.fromEntries(STATUSES.map((s) => [s.id, s]))

function greet() {
  const h = new Date().getHours()
  if (h < 5) return 'Dobrej nocy'
  if (h < 12) return 'Dzień dobry'
  if (h < 18) return 'Miłego popołudnia'
  return 'Dobry wieczór'
}

function matchesMonthDay(task, month, day) {
  if (!month) return true
  if (!task.dueDate) return false
  if (!task.dueDate.startsWith(month)) return false
  if (day && task.dueDate !== day) return false
  return true
}

function BoardViewInner() {
  const { tasks, onDragEnd } = useProject()
  const { search } = useNav()
  const [calMonth, setCalMonth] = useState('')
  const [calDay, setCalDay] = useState('')

  const handleCalChange = useCallback((month, day) => {
    setCalMonth(month || '')
    setCalDay(day || '')
  }, [])

  const baseFiltered = tasks.filter((t) => matchesSearch(t, search))
  const filtered = baseFiltered.filter((t) => matchesMonthDay(t, calMonth, calDay))
  const groups = groupByStatus(filtered)

  const todayTitle = new Date().toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="flex h-full flex-col">
      <header className="mb-4">
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
          {greet()} <span className="inline-block animate-pop">👋</span>
        </h1>
        <p className="mt-0.5 text-sm capitalize text-slate-500 dark:text-slate-400">{todayTitle}</p>
      </header>

      <div className="xl:max-w-[1300px]">
        <CalendarFilter onChange={handleCalChange} />

        {/* Separator pod filtrem */}
        <div className="mt-2 mb-4 border-t border-slate-200/60 dark:border-white/10" />

        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex min-h-0 flex-1 flex-col gap-4 pb-2 md:flex-row md:overflow-x-auto md:pb-2">
            {STATUSES.map((status) => (
              <Column
                key={status.id}
                droppableId={status.id}
                config={COLUMN_CONFIG[status.id]}
                tasks={groups[status.id] || []}
              />
            ))}
          </div>
        </DragDropContext>
      </div>
    </div>
  )
}

export default memo(BoardViewInner)