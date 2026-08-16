import React, { createContext, useContext, useEffect, useMemo, useState, useRef } from 'react'

const ThemeContext = createContext(null)
const ToastContext = createContext(null)
const NavContext = createContext(null)
const EditorContext = createContext(null)

const THEME_KEY = 'taskflow.theme'

export function UIProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY)
      if (saved) return saved
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  const [view, setView] = useState('board')
  const [search, setSearch] = useState('')

  const [toasts, setToasts] = useState([])
  const toastId = useRef(0)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch { /* ignore */ }
  }, [theme])

  const themeApi = useMemo(
    () => ({
      theme,
      toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    }),
    [theme]
  )

  const navApi = useMemo(
    () => ({ view, setView, search, setSearch }),
    [view, search]
  )

  const toastApi = useMemo(
    () => ({
      toasts,
      toast(message, tone = 'default') {
        const id = ++toastId.current
        setToasts((list) => [...list, { id, message, tone }])
        setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 3200)
      },
      dismissToast(id) {
        setToasts((list) => list.filter((t) => t.id !== id))
      },
    }),
    [toasts]
  )

  // Redagowane zadanie — `null` = zamknięte. Wartość `{ _new: true }` = nowy.
  const [editorTask, setEditorTask] = useState(null)
  const editorApi = useMemo(
    () => ({
      editorTask,
      openEditor: (task = { _new: true }) => setEditorTask(task),
      closeEditor: () => setEditorTask(null),
    }),
    [editorTask]
  )

  return (
    <ThemeContext.Provider value={themeApi}>
      <EditorContext.Provider value={editorApi}>
        <ToastContext.Provider value={toastApi}>
          <NavContext.Provider value={navApi}>{children}</NavContext.Provider>
        </ToastContext.Provider>
      </EditorContext.Provider>
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
export const useNav = () => useContext(NavContext)
export const useToast = () => useContext(ToastContext)
export const useEditor = () => useContext(EditorContext)

/** Komponent pomocniczy: zamykanie modala po kliknięciu Esc / overlay */
export function useEscape(handler) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') ref.current?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return ref
}