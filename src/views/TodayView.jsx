import { AlertCircle, CalendarDays, CalendarClock, PartyPopper, Plus } from 'lucide-react'
import { useProject } from '../store'
import { useNav, useEditor } from '../ui'
import { todayISO, addDays, fullDateLabel, matchesSearch } from '../utils'
import TaskRowCard from '../components/TaskRowCard'
import EmptyState from '../components/EmptyState'

function Section({ icon, title, tone, items }) {
  if (!items.length) return null
  return (
    <section className="animate-slide-up">
      <header className="mb-2.5 flex items-center gap-2">
        {icon}
        <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200">{title}</h2>
        <span className={`rounded-full px-1.5 text-[11px] font-bold ${tone}`}>{items.length}</span>
      </header>
      <div className="space-y-2">
        {items.map((t) => (
          <TaskRowCard key={t.id} task={t} />
        ))}
      </div>
    </section>
  )
}

export default function TodayView() {
  const { tasks } = useProject()
  const { search } = useNav()
  const { openEditor } = useEditor()

  const f = tasks.filter((t) => matchesSearch(t, search) && t.status !== 'done')
  const today = todayISO()
  const overdue = f.filter((t) => t.dueDate && t.dueDate < today)
  const dueToday = f.filter((t) => t.dueDate === today)
  const upcoming = f.filter((t) => t.dueDate && t.dueDate > today && t.dueDate <= addDays(7))
  const rest = f.filter((t) => !t.dueDate)

  return (
    <div className="mx-auto max-w-3xl space-y-7 pb-8">
      <header>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 capitalize dark:text-white sm:text-2xl">{fullDateLabel(today)}</h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          {dueToday.length} zadań na dziś{overdue.length ? ` · ${overdue.length} zaległych` : ''} — skup się na jednej rzeczy 🤍
        </p>
      </header>

      {overdue.length + dueToday.length + upcoming.length + rest.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-8 w-8" />}
          title="Czysta karta na dziś"
          subtitle="Nie masz żadnych zadań na najbliższe 7 dni. Dodaj pierwsze albo po prostu złap oddech."
          action={
            <button onClick={() => openEditor({ _new: true })} className="btn-primary">
              <Plus className="h-4 w-4" /> Dodaj zadanie
            </button>
          }
        />
      ) : (
        <>
          <Section
            icon={<AlertCircle className="h-4 w-4 text-rose-500" />}
            title="Zaległe"
            tone="bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"
            items={overdue}
          />
          <Section
            icon={<CalendarDays className="h-4 w-4 text-navy-500" />}
            title="Na dziś"
            tone="bg-navy-100 text-navy-600 dark:bg-navy-500/15 dark:text-navy-300"
            items={dueToday}
          />
          <Section
            icon={<CalendarClock className="h-4 w-4 text-sky-500" />}
            title="Wkrótce · 7 dni"
            tone="bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300"
            items={upcoming}
          />
          {rest.length > 0 && (
            <Section
              icon={<PartyPopper className="h-4 w-4 text-slate-400" />}
              title="Bez terminu"
              tone="bg-slate-200 text-slate-500 dark:bg-white/10 dark:text-slate-300"
              items={rest}
            />
          )}
        </>
      )}
    </div>
  )
}