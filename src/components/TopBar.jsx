import { useEffect, useRef, useState } from 'react'
import { Search, Plus, Command, LogOut, Settings, Trash2, Moon, Sun, X, Bell } from 'lucide-react'
import { useProject } from '../store'
import { useNav, useEditor, useToast, useTheme } from '../ui'
import { useAuth } from '../auth/AuthContext'
import { initials, avatarColor } from '../utils'
import DeleteAccountModal from './DeleteAccountModal'
import PushSettingsModal from './PushSettingsModal'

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
  const { theme, toggleTheme } = useTheme()
  const inputRef = useRef(null)
  const mobileInputRef = useRef(null)
  const [showSettings, setShowSettings] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [showDeleteAccount, setShowDeleteAccount] = useState(false)
  const [showPushSettings, setShowPushSettings] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const settingsRef = useRef(null)

  const openCount = tasks.filter((t) => t.status !== 'done').length

  // Skrót: '/' aktywuje wyszukiwarkę (desktop)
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

  // Zamknij dropdown ustawień po kliknięciu na zewnątrz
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

  // Autofocus mobilnej wyszukiwarki po rozwinięciu
  useEffect(() => {
    if (showSearch) {
      const t = setTimeout(() => mobileInputRef.current?.focus(), 60)
      return () => clearTimeout(t)
    }
  }, [showSearch])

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
      clearAllData()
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
    <div
      className="sticky z-10 border-b border-slate-200/70 bg-[#eef0f8]/90 backdrop-blur dark:border-white/5 dark:bg-[#0b0e16]/80"
      style={{ top: 'env(safe-area-inset-top)' }}
    >
      <div className="flex items-center gap-2 px-4 py-2.5 sm:gap-3 sm:px-7 sm:py-3.5">
        {/* Tytuł widoku */}
        <div className="min-w-0 flex-1 sm:flex-initial">
          <h1 className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-lg">{meta.title}</h1>
          <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 lg:block">
            {view === 'today'
              ? `${openCount} otwartych zadań ma termin na dziś`
              : `${openCount} otwartych zadań ogółem`}
          </p>
        </div>

        {/* Wyszukiwarka — desktop (inline) */}
        <div className="relative hidden min-w-0 flex-1 sm:block sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setSearch('')}
            placeholder="Szukaj zadań…"
            className="w-full rounded-xl border border-slate-200/80 bg-white py-2 pl-9 pr-16 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-navy-400 focus:ring-4 focus:ring-navy-500/15 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-white/10 dark:bg-white/5 sm:flex">
            <Command className="h-2.5 w-2.5" />/
            <span className="sr-only">lub</span>
          </kbd>
        </div>

        {/* Wyszukiwarka — mobile (przełącznik ikony) */}
        <button
          onClick={() => setShowSearch((s) => !s)}
          className={`btn-ghost px-2.5 py-2.5 sm:hidden ${showSearch ? 'text-navy-600 dark:text-navy-300' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-white/10'}`}
          aria-label="Szukaj zadań"
          aria-expanded={showSearch}
        >
          <Search className="h-5 w-5" />
        </button>

        {/* Nowe zadanie */}
        <button onClick={() => openEditor({ _new: true })} className="btn-primary" aria-label="Nowe zadanie">
          <Plus className="h-4 w-4" strokeWidth={2.5} />
          <span className="hidden sm:inline">Nowe zadanie</span>
        </button>

        {/* Avatar + ustawienia */}
        <div className="relative flex items-center gap-1.5 sm:gap-2" ref={settingsRef}>
          {user && (
            <span
              className={`hidden h-9 w-9 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-sm sm:flex ${avatarColor(user.email)}`}
              title={user.email}
            >
              {initials(user.email)}
            </span>
          )}

          <button
            onClick={() => setShowSettings(!showSettings)}
            className="btn-ghost px-2.5 py-2.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Ustawienia"
            aria-expanded={showSettings}
          >
            <Settings className="h-5 w-5" />
          </button>

          {showSettings && (
            <div className="absolute right-0 top-full mt-2 z-30 w-60 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg dark:border-white/10 dark:bg-slate-800 animate-scale-in">
              {/* Nagłówek konta */}
              {user && (
                <div className="flex items-center gap-2.5 border-b border-slate-200/80 px-3 py-2.5 dark:border-white/10">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${avatarColor(user.email)}`}>
                    {initials(user.email)}
                  </span>
                  <span className="min-w-0 truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{user.email}</span>
                </div>
              )}

              {/* Przełącznik motywu */}
              <button
                onClick={toggleTheme}
                className="flex w-full items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 active:scale-[.98] dark:text-slate-300 dark:hover:bg-white/5"
                aria-label={theme === 'dark' ? 'Włącz tryb jasny' : 'Włącz tryb ciemny'}
              >
                {theme === 'dark' ? <Sun className="h-[18px] w-[18px] text-amber-400" /> : <Moon className="h-[18px] w-[18px] text-slate-400" />}
                <span>{theme === 'dark' ? 'Tryb jasny' : 'Tryb ciemny'}</span>
                <span className={`ml-auto h-6 w-11 rounded-full p-0.5 transition-colors ${theme === 'dark' ? 'bg-amber-400/30' : 'bg-slate-300'}`}>
                  <span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${theme === 'dark' ? 'translate-x-5' : 'translate-x-0'}`} />
                </span>
              </button>

              <button
                onClick={() => {
                  setShowSettings(false)
                  setShowPushSettings(true)
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 active:scale-[.98] dark:text-slate-300 dark:hover:bg-white/5"
              >
                <Bell className="h-[18px] w-[18px] text-slate-400" />
                <span>Powiadomienia</span>
              </button>
              <hr className="my-1 border-slate-200/80 dark:border-white/10" />
              <button
                onClick={() => {
                  setShowSettings(false)
                  setShowDeleteAccount(true)
                }}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-rose-600 hover:bg-rose-50 active:bg-rose-100 dark:hover:bg-rose-500/10 dark:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
                <span>Usuń konto i dane</span>
              </button>
              <hr className="my-1 border-slate-200/80 dark:border-white/10" />
              <button
                onClick={handleSignOut}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50 active:bg-slate-100 dark:hover:bg-white/5 dark:text-slate-300"
              >
                <LogOut className="h-4 w-4" />
                <span>Wyloguj się</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal usuwania konta */}
        <DeleteAccountModal
          isOpen={showDeleteAccount}
          onConfirm={handleDeleteAccount}
          onCancel={() => setShowDeleteAccount(false)}
          isLoading={isDeleting}
        />
      </div>

      {/* Modal ustawień push */}
      {showPushSettings && <PushSettingsModal onClose={() => setShowPushSettings(false)} />}

      {/* Wyszukiwarka — mobile (rozwijany wiersz) */}
      {showSearch && (
        <div className="border-t border-slate-200/70 px-4 pb-2.5 pt-2 dark:border-white/5 sm:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={mobileInputRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && (setSearch(''), setShowSearch(false))}
              placeholder="Szukaj zadań…"
              className="w-full rounded-xl border border-slate-200/80 bg-white py-2.5 pl-9 pr-9 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-navy-400 focus:ring-4 focus:ring-navy-500/15 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500"
              aria-label="Szukaj zadań"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600 active:scale-90 dark:hover:text-slate-200"
                aria-label="Wyczyść wyszukiwanie"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function isTypingTarget(el) {
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}
