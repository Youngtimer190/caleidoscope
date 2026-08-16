import { LayoutGrid, CalendarDays, ListTodo, Archive, Moon, Sun, Sparkles, Mail } from 'lucide-react'
import { useProject, groupByStatus } from '../store'
import { useNav, useTheme, useEditor } from '../ui'
import { useAuth } from '../auth/AuthContext'
import { isToday } from '../utils'

const NAV = [
  { id: 'board', label: 'Tablica', icon: LayoutGrid },
  { id: 'today', label: 'Dziś', icon: CalendarDays },
  { id: 'all', label: 'Wszystkie zadania', icon: ListTodo },
  { id: 'archive', label: 'Archiwum', icon: Archive },
]

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-navy-600 to-navy-700 shadow-lg shadow-navy-700/30">
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8z" />
          <path d="M12 6v6l4 2" />
        </svg>
      </span>
      <div className="leading-tight">
        <div className="text-[17px] font-extrabold tracking-tight text-slate-900 dark:text-white">
          Caleido<span className="text-navy-500">Scope</span>
        </div>
        <div className="text-[10px] font-medium uppercase tracking-widest text-slate-400">twój horyzont zadań</div>
      </div>
    </div>
  )
}

export default function Sidebar() {
  const { tasks } = useProject()
  const { view, setView } = useNav()
  const { theme, toggleTheme } = useTheme()
  const { openEditor } = useEditor()
  const { user } = useAuth()

  const { done: doneList, todo, inprogress } = groupByStatus(tasks)
  const open = [...todo, ...inprogress]
  const dueToday = open.filter((t) => isToday(t.dueDate)).length
  const total = tasks.length
  const archivedCount = tasks.filter((t) => t.archived).length
  const activeTotal = total - archivedCount
  const pct = total ? Math.round((doneList.length / total) * 100) : 0

  const counts = {
    board: open.length,
    today: dueToday,
    all: activeTotal,
    archive: archivedCount,
  }

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200/70 bg-white/60 px-4 py-5 dark:border-white/5 dark:bg-white/[.02] md:flex">
      <Logo />

      {user && (
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Mail className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{user.email}</span>
        </div>
      )}

      <nav className="mt-7 space-y-1">
        <p className="px-3 text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Nawigacja</p>
        {NAV.map((item) => {
          const Icon = item.icon
          const active = view === item.id
          return (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-navy-500/10 text-navy-700 shadow-sm shadow-navy-500/5 ring-1 ring-navy-500/15 dark:bg-navy-500/15 dark:text-navy-300 dark:ring-navy-500/30'
                  : 'text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white'
              }`}
            >
              <Icon className={`h-[18px] w-[18px] ${active ? 'text-navy-500 dark:text-navy-300' : ''}`} strokeWidth={active ? 2.4 : 2} />
              <span className="flex-1 text-left">{item.label}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                  active ? 'bg-navy-500/15 text-navy-600 dark:text-navy-300' : 'bg-slate-900/5 text-slate-400 dark:bg-white/10 dark:text-slate-400'
                }`}
              >
                {counts[item.id]}
              </span>
            </button>
          )
        })}
      </nav>

      <div className="mt-auto space-y-3 pt-6">
        {/* Karta motywacyjna */}
        <div className="card relative overflow-hidden p-4">
          <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-navy-500/10 blur-2xl" />
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-navy-400" />
            Postęp
          </div>
          <div className="mt-2 flex items-end gap-1">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white">{pct}%</span>
            <span className="mb-1 text-xs text-slate-400">ukończonych</span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-navy-500 to-navy-600 transition-all duration-700"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Suwak motywu */}
        <button
          onClick={toggleTheme}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="h-[18px] w-[18px] text-amber-400" /> : <Moon className="h-[18px] w-[18px] text-slate-400" />}
          {theme === 'dark' ? 'Tryb jasny' : 'Tryb ciemny'}
          <span className={`ml-auto h-6 w-11 rounded-full p-0.5 transition-colors ${theme === 'dark' ? 'bg-amber-400/30' : 'bg-slate-300'}`}>
            <span
              className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${theme === 'dark' ? 'translate-x-5' : 'translate-x-0'}`}
            />
          </span>
        </button>
      </div>
    </aside>
  )
}