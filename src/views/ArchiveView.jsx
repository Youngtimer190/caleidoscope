import { useMemo } from 'react'
import { Archive, Trophy, Clock3 } from 'lucide-react'
import { useProject } from '../store'
import { useNav } from '../ui'
import { matchesSearch } from '../utils'
import TaskRowCard from '../components/TaskRowCard'
import EmptyState from '../components/EmptyState'

export default function ArchiveView() {
  const { tasks } = useProject()
  const { search } = useNav()

  const sorted = useMemo(
    () =>
      tasks
        .filter((t) => t.archived && matchesSearch(t, search))
        .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0)),
    [tasks, search]
  )

  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000
  const doneThisWeek = sorted.filter((t) => (t.completedAt || 0) >= weekAgo)

  const stats = [
    { icon: Archive, label: 'Łącznie archiwizowanych', value: sorted.length, color: 'text-emerald-500 dark:text-emerald-400' },
    { icon: Trophy, label: 'W tym tygodniu', value: doneThisWeek.length, color: 'text-amber-500 dark:text-amber-400' },
    { icon: Clock3, label: 'Seria dni z sukcesami', value: computeStreak(sorted), color: 'text-navy-500 dark:text-navy-400' },
  ]

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-8">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {stats.map((s) => {
          const Icon = s.icon
          return (
            <div key={s.label} className="card flex items-center gap-3 p-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/10">
                <Icon className={`h-5 w-5 ${s.color}`} />
              </span>
              <div>
                <div className={`text-2xl font-extrabold ${s.color}`}>{s.value}</div>
                <div className="text-[11px] font-medium text-slate-400">{s.label}</div>
              </div>
            </div>
          )
        })}
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          icon={<Archive className="h-8 w-8" />}
          title="Archiwum jest puste"
          subtitle="Archiwizuj ukończone zadania z kolumny Zrobione, by zachować porządek i nie tracić historii 🚀"
        />
      ) : (
        <section className="animate-slide-up">
          <header className="mb-2.5 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <h2 className="text-sm font-bold text-emerald-600 dark:text-emerald-400">Archiwizowane zadania</h2>
            <span className="rounded-full bg-emerald-100 px-1.5 text-[11px] font-bold text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
              {sorted.length}
            </span>
          </header>
          <div className="space-y-2">
            {sorted.map((t) => (
              <TaskRowCard key={t.id} task={t} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

/** Ile dni z rzędu (do dziś) odnotowano ukończone zadanie */
function computeStreak(sortedDone) {
  if (!sortedDone.length) return 0
  const days = new Set(sortedDone.map((t) => dayKey(t.completedAt || 0)))
  let streak = 0
  for (let d = 0; d < 400; d++) {
    const key = new Date(Date.now() - d * 24 * 3600 * 1000)
    if (days.has(`${key.getFullYear()}-${key.getMonth()}-${key.getDate()}`)) streak++
    else break
  }
  return streak
}

function dayKey(ts) {
  const d = new Date(ts)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}