import { useMemo, useState } from 'react'
import { ListTodo, SearchX } from 'lucide-react'
import { useProject, groupByStatus, STATUSES } from '../store'
import { useNav, useEditor } from '../ui'
import { matchesSearch } from '../utils'
import TaskRowCard from '../components/TaskRowCard'
import EmptyState from '../components/EmptyState'

const FILTERS = [
  { id: 'all', label: 'Wszystkie' },
  ...STATUSES.map((s) => ({ id: s.id, label: s.label })),
]

export default function AllTasksView() {
  const { tasks } = useProject()
  const { search } = useNav()
  const { openEditor } = useEditor()
  const [statusFilter, setStatusFilter] = useState('all')

  const filtered = useMemo(
    () =>
      tasks
        .filter((t) => !t.archived) // Wyklucz zarchiwizowane z widoku "Wszystkie zadania"
        .filter((t) => {
          if (statusFilter !== 'all' && t.status !== statusFilter) return false
          return matchesSearch(t, search)
        }),
    [tasks, search, statusFilter]
  )

  const groups = groupByStatus(filtered)
  const activeStatuses = STATUSES.filter((s) => groups[s.id]?.length > 0 && (statusFilter === 'all' || statusFilter === s.id))
  const hasAny = filtered.length > 0

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-8">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">Status:</span>
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setStatusFilter(f.id)}
            className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition ${
              statusFilter === f.id
                ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {!hasAny ? (
        <EmptyState
          icon={<SearchX className="h-8 w-8" />}
          title={search ? 'Brak wyników' : 'Brak zadań w tym widoku'}
          subtitle={search ? `Nic nie pasuje do „${search}”. Spróbuj innej frazy.` : 'Dodaj pierwsze zadanie, aby zobaczyć je tutaj.'}
          action={
            <button onClick={() => openEditor({ _new: true })} className="btn-primary">
              Dodaj zadanie
            </button>
          }
        />
      ) : (
        activeStatuses.map((s, idx) => (
          <section key={s.id} className="animate-slide-up" style={{ animationDelay: `${idx * 40}ms` }}>
            <header className="mb-2.5 flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${s.dot}`} />
              <h2 className={`text-sm font-bold ${s.color}`}>{s.label}</h2>
              <span className="rounded-full bg-slate-200/70 px-1.5 text-[11px] font-bold text-slate-500 dark:bg-white/10 dark:text-slate-400">
                {groups[s.id].length}
              </span>
              {s.id === 'done' && <ListTodo className="ml-auto h-4 w-4 text-slate-300 dark:text-slate-600" />}
            </header>
            <div className="space-y-2">
              {groups[s.id].map((t) => (
                <TaskRowCard key={t.id} task={t} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  )
}