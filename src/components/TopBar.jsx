import { useEffect, useRef, useState } from 'react'
import { Search, Plus, Command, LogOut, User, Settings, Trash2, ChevronDown } from 'lucide-react'
import { useProject } from '../store'
import { useNav, useEditor, useToast } from '../ui'
import { useAuth } from '../auth/AuthContext'
import { initials, avatarColor } from '../utils'
import DeleteAccountModal from './DeleteAccountModal'

const META = {
  board: { title: 'Tablica zadań', sub: 'Twoja kanbanowa przestrzeń pracy' },
  today: { title: 'Dziś', sub: 'Plan na najbliższe 24 godziny' },
  all: { title: 'Wszystkie zadania', sub: 'Pełna lista bez filtra statusu' },
  archive: { title: 'Archiwum', sub: 'Zadania, które udało się domknąć' },
}

export default function TopBar() {
  const { view, search, setSearch } = useNav()
  const { openEditor } = useEditor()
  const { tasks, clearAllData } = useProject()
  const { user, signOut, deleteAccount } = useAuth()
  const { toast } = useToast()
  const inputRef = useRef(null)
  const [showSettings, setShowSettings] = useState(false)
  const [showDeleteAccount, setShowDeleteAccount] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const settingsRef = useRef(null)

  const openCount = tasks.filter((t) => t.status !== 'done').length

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !isTypingTarget(e.target)) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Close settings dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setShowSettings(false)
      }
    }
    if (showSettings) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showSettings])

  const handleSignOut = async () => {
    try {
      await signOut()
      toast('Wylogowano', 'default')
    } catch (err) {
      toast('Błąd wylogowania', 'error')
    }
  }

  const handleDeleteAccount = async () => {
    setIsDeleting(true)
    setShowDeleteAccount(false)
    setShowSettings(false)
    try {
      await deleteAccount()
      // Clear local data after successful deletion
      clearAllData()
      // Explicit signOut to ensure local session is cleared (fallback)
      await signOut()
      toast('Konto i dane usunięte', 'success')
    } catch (err) {
      console.error('Delete account error:', err)
      toast('Błąd usuwania konta: ' + err.message, 'error')
    } finally {
      setIsDeleting(false)
    }
  }

  const meta = META[view] || META.board

  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-slate-200/70 bg-[#eef0f8]/90 px-5 py-3.5 backdrop-blur dark:border-white/5 dark:bg-[#0b0e16]/80 sm:px-7">
      <div className="min-w-0">
        <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white">{meta.title}</h1>
        <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
          {view === 'today'
            ? `${openCount} otwartych zadań ma termin na dziś`
            : `${openCount} otwartych zadań ogółem`}
        </p>
      </div>

      <div className="relative min-w-[180px] flex-1 sm:max-w-md sm:flex-initial">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && (e.currentTarget.value = '', setSearch(''))}
          placeholder="Szukaj zadań…"
          className="w-full rounded-xl border border-slate-200/80 bg-white py-2 pl-9 pr-16 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-navy-400 focus:ring-4 focus:ring-navy-500/15 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-white/10 dark:bg-white/5">
          <Command className="h-2.5 w-2.5" />/ <span className="sr-only">lub</span>
        </kbd>
      </div>

      <div className="flex items-center gap-2 ml-auto sm:ml-0">
        <button onClick={() => openEditor({ _new: true })} className="btn-primary">
          <Plus className="h-4 w-4" strokeWidth={2.5} />
          <span>Nowe zadanie</span>
        </button>

        {user && (
          <div className="relative flex items-center gap-2" ref={settingsRef}>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-sm ${avatarColor(user.email)}`}
              title={user.email}
            >
              {initials(user.email)}
            </span>

            {/* Settings dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowSettings(!showSettings)}
                className="btn-ghost px-2 py-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-white/10"
                aria-label="Ustawienia"
                aria-expanded={showSettings}
              >
                <Settings className="h-4 w-4" />
              </button>

              {showSettings && (
                <div className="absolute right-0 top-full mt-2 z-20 w-48 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg dark:border-white/10 dark:bg-slate-800 animate-scale-in">
                  <button
                    onClick={() => {
                      setShowSettings(false)
                      setShowDeleteAccount(true)
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Usuń konto i dane</span>
                  </button>
                  <hr className="my-1 border-slate-200/80 dark:border-white/10" />
                  <button
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:hover:bg-white/5 dark:text-slate-300"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Wyloguj się</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Delete Account Modal */}
        <DeleteAccountModal
          isOpen={showDeleteAccount}
          onConfirm={handleDeleteAccount}
          onCancel={() => setShowDeleteAccount(false)}
          isLoading={isDeleting}
        />
      </div>
    </div>
  )
}

function isTypingTarget(el) {
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}