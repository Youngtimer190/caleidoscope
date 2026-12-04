import { useEffect, Fragment } from 'react'
import { Routes, Route } from 'react-router-dom'
import { useNav, useEditor } from './ui'
import { useAuth } from './auth/AuthContext'
import { ProjectProvider, useProject } from './store'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import TaskModal from './components/TaskModal'
import StickyNoteModal from './components/StickyNoteModal'
import Toasts from './components/Toasts'
import BoardView from './views/BoardView'
import TodayView from './views/TodayView'
import AllTasksView from './views/AllTasksView'
import ArchiveView from './views/ArchiveView'
import AuthScreen from './auth/AuthScreen'
import ResetPasswordView from './views/ResetPasswordView'
import PushPrompt from './components/PushPrompt'
import { Loader2, LayoutGrid, CalendarDays, ListTodo, Archive, Plus } from 'lucide-react'

const VIEWS = {
  board: BoardView,
  today: TodayView,
  all: AllTasksView,
  archive: ArchiveView,
}

function AppInner() {
  const { view } = useNav()
  const { editorTask, openEditor } = useEditor()
  const { tasks, loading } = useProject()
  const ActiveView = VIEWS[view] || BoardView

  // Deep link z powiadomienia push: /?task=<id> otwiera edytor zadania.
  useEffect(() => {
    if (loading) return
    const params = new URLSearchParams(window.location.search)
    const taskId = params.get('task')
    if (!taskId) return

    const task = tasks.find((t) => t.id === taskId)
    if (task) openEditor(task)

    // Usuń parametr, żeby odświeżenie strony nie otwierało modala ponownie.
    params.delete('task')
    const qs = params.toString()
    window.history.replaceState(
      {},
      '',
      window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash,
    )
  }, [loading, tasks, openEditor])

  // Skrót: 'n' tworzy nowe zadanie (poza polami tekstowymi)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() === 'n' && !isTypingTarget(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        openEditor({ _new: true })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openEditor])

  return (
    <div className="app-shell relative flex min-h-[100dvh] bg-[#eef0f8] text-slate-900 md:h-[100dvh] md:overflow-hidden dark:bg-[#0b0e16] dark:text-slate-100">
      {/* Dekoracyjna poświata tła */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 right-1/4 h-72 w-72 rounded-full bg-navy-500/10 blur-3xl dark:bg-navy-500/[.07]" />
        <div className="absolute bottom-0 left-1/4 h-64 w-64 rounded-full bg-navy-600/5 blur-3xl dark:bg-navy-600/[.05]" />
      </div>

      <Sidebar />

      <main className="relative z-0 flex min-w-0 flex-1 flex-col">
        <TopBar />
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-24 pt-5 sm:px-6 md:pb-8 lg:px-8 xl:max-w-[1400px] xl:mx-auto xl:w-full">
          <ActiveView />
        </div>
      </main>

      {/* Młynek na wąskich ekranach */}
      <MobileNav />

      {editorTask && editorTask._type !== 'sticky' && <TaskModal />}
      {editorTask && editorTask._type === 'sticky' && <StickyNoteModal />}
      <Toasts />
      <PushPrompt />
    </div>
  )
}

function isTypingTarget(el) {
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}

/** Dolna nawigacja mobilna (sidebar jest ukryty < md) */
function MobileNav() {
  const { view, setView } = useNav()
  const { openEditor } = useEditor()
  const ITEMS = [
    { id: 'board', label: 'Tablica', Icon: LayoutGrid },
    { id: 'today', label: 'Dziś', Icon: CalendarDays },
    { id: 'all', label: 'Lista', Icon: ListTodo },
    { id: 'archive', label: 'Archiwum', Icon: Archive },
  ]
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-slate-200/70 bg-white/90 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur dark:border-white/5 dark:bg-slate-900/90 md:hidden">
      {ITEMS.map((it) => {
        const Icon = it.Icon
        const active = view === it.id
        return (
          <button
            key={it.id}
            onClick={() => setView(it.id)}
            className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold transition-all active:scale-95 ${
              active ? 'text-navy-600 dark:text-navy-300' : 'text-slate-400 active:text-slate-500'
            }`}
          >
            <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-2'}`} />
            {it.label}
          </button>
        )
      })}
      <button
        onClick={() => openEditor({ _new: true })}
        className="ml-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-navy-600 to-navy-700 text-white shadow-lg shadow-navy-700/30 active:scale-95 active:shadow-md"
        aria-label="Nowe zadanie"
      >
        <Plus className="h-6 w-6" strokeWidth={2.5} />
      </button>
    </nav>
  )
}

/** Loading spinner shown while auth initializes */
function AuthLoading() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#eef0f8] dark:bg-[#0b0e16]">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-3 border-navy-500 border-t-transparent" />
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Ładowanie sesji…</p>
      </div>
    </div>
  )
}

/** Loading shown while tasks/notes are fetched from Supabase after login */
function DataLoading() {
  const { loading, stickyLoading } = useProject()
  const isLoading = loading || stickyLoading

  if (!isLoading) return null

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#eef0f8]/95 dark:bg-[#0b0e16]/95 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-4">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <Loader2 className="h-16 w-16 text-navy-500 animate-spin" />
          <div className="absolute inset-0 animate-ping rounded-full border-4 border-navy-500/30" />
        </div>
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
          {loading && stickyLoading
            ? 'Ładowanie zadań i notatek...'
            : loading
            ? 'Ładowanie zadań...'
            : 'Ładowanie notatek...'}
        </p>
      </div>
    </div>
  )
}

function AppInnerWithLoading() {
  return (
    <>
      <DataLoading />
      <AppInner />
    </>
  )
}

export default function App() {
  const { user, loading } = useAuth()

  if (loading) return <AuthLoading />

  // Routing zawsze aktywny - reset-password dostępny bez logowania,
  // reszta aplikacji wymaga zalogowania (sprawdzane w komponentach)
  return (
    <Routes>
      <Route path="/reset-password" element={<ResetPasswordView />} />
      <Route
        path="*"
        element={
          !user ? (
            <AuthScreen />
          ) : (
            <ProjectProvider userId={user.id}>
              <AppInnerWithLoading />
            </ProjectProvider>
          )
        }
      />
    </Routes>
  )
}