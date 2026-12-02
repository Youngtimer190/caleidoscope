import { useEffect, useState } from 'react'
import { Bell, X, Square } from 'lucide-react'
import { isPushSupported, subscribe, isSubscribed, detectPlatform } from '../lib/push'
import { useToast } from '../ui'

/** Czy PWA jest zainstalowana (działa w trybie standalone)? Tylko iOS wymaga instalacji do push. */
function useIsInstalled() {
  const [installed, setInstalled] = useState(
    typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches ?? false),
  )
  useEffect(() => {
    const mql = window.matchMedia('(display-mode: standalone)')
    const onChange = () => setInstalled(mql.matches)
    mql.addEventListener?.('change', onChange)
    return () => mql.removeEventListener?.('change', onChange)
  }, [])
  return installed
}

/**
 * Snackbar zachęcający do włączenia powiadomienia push. Pojawia się raz, gdy:
 * - push jest wspierany w przeglądarce,
 * - użytkownik nie jest jeszcze zasubscribowany,
 * - widzi aplikacji zalogowany.
 *
 * Uwaga iOS: Safari umożliwia subskrypcję push TYLKO po dodaniu do ekranu głównego
 * (iOS 16.4+). Jeśli użytkownik jest na iOS i nie ma instalacji — pokazujemy hint.
 */
export default function PushPrompt() {
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const { toast } = useToast()
  const installed = useIsInstalled()
  const platform = detectPlatform()

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        // Na iOS navigator.pushManager pojawia się dopiero po rejestracji SW — poczekaj.
        if (navigator.serviceWorker) {
          try {
            await navigator.serviceWorker.ready
          } catch {
            /* ignore */
          }
        }
        if (!(await isPushSupported())) return
        if (await isSubscribed()) {
          setDone(true)
          return
        }
        if (!cancelled) setShow(true)
      } catch {
        /* push niedostępny — po prostu nie pokazuj */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (!show || done) return null

  const handleEnable = async () => {
    setLoading(true)
    try {
      const result = await subscribe()
      console.log('[PushPrompt] subscribe result:', result)
      setDone(true)
      setShow(false)
    } catch (err) {
      console.error('[PushPrompt] subscribe error:', err.message)
      toast?.(err?.message ?? 'Nie udało się włączyć powiadomień', 'error')
      setLoading(false)
    }
  }

  const iosNotInstalled = platform === 'ios' && !installed

  return (
    <div className="fixed inset-x-4 z-40 sm:bottom-8 sm:max-w-md sm:mx-auto" style={{ bottom: 'max(2.5rem, env(safe-area-inset-bottom))' }}>
      <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/95">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-600 dark:bg-navy-500/15 dark:text-navy-300">
          {iosNotInstalled ? <Square className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">Powiadomienia o terminach</p>
          {iosNotInstalled ? (
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Aby włączyć powiadomienia, dodaj aplikację do ekranu głównego: dotknij przycisku „Udostępnij”
              w przeglądarce, potem „Dodaj do ekranu głównego”.
            </p>
          ) : (
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Otrzymaj powiadomienie w telefonie, gdy nadchodzi zadanie. Działa nawet z zablokowanym ekranem.
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-1 sm:flex-row sm:items-center">
          <button
            onClick={handleEnable}
            disabled={loading}
            className="rounded-lg bg-navy-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-700 active:scale-95 disabled:opacity-50"
          >
            {loading ? 'Ładowanie…' : iosNotInstalled ? 'Włącz (wymaga instalacji)' : 'Włącz'}
          </button>
          <button
            onClick={() => setShow(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Zamknij powiadomienie"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
