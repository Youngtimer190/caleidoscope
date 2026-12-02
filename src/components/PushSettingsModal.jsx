import { useEffect, useState } from 'react'
import { Bell, X, Square } from 'lucide-react'
import {
  subscribe,
  unsubscribe,
  isSubscribed,
  isStandalone,
  requestPushPermission,
  detectPlatform,
} from '../lib/push'
import { useToast } from '../ui'

/** Czy PWA działa jako zainstalowana (standalone)? — model FitPlanner */
function useIsInstalled() {
  const [installed, setInstalled] = useState(() => {
    if (typeof window === 'undefined') return false
    const nav = /** @type {Navigator & { standalone?: boolean }} */ (navigator)
    return (
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      nav.standalone === true
    )
  })
  useEffect(() => {
    const mql = window.matchMedia('(display-mode: standalone)')
    const onChange = () => {
      const nav = /** @type {Navigator & { standalone?: boolean }} */ (navigator)
      setInstalled(
        mql.matches === true || nav.standalone === true,
      )
    }
    mql.addEventListener?.('change', onChange)
    return () => mql.removeEventListener?.('change', onChange)
  }, [])
  return installed
}

/**
 * Modal „Powiadomienia” w menu ustawień — ręczne włączanie/wyłączanie push.
 *
 * Model FitPlanner:
 * 1. Najpierw requestPushPermission() — wywołuje NATYWNY DIALOG iOS
 * 2. Potem subscribe() — zapisuje subskrypcję w bazie
 */
export default function PushSettingsModal({ onClose }) {
  const [status, setStatus] = useState('checking') // 'checking' | 'off' | 'on'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { toast } = useToast()
  const installed = useIsInstalled()
  const platform = detectPlatform()
  const iosNotInstalled = platform === 'ios' && !installed

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const subscribed = await isSubscribed()
        if (!cancelled) setStatus(subscribed ? 'on' : 'off')
      } catch {
        if (!cancelled) setStatus('off')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const handleToggle = async () => {
    setError('')
    setLoading(true)
    try {
      if (status === 'on') {
        await unsubscribe()
        setStatus('off')
        toast?.('Powiadomienia wyłączone', 'default')
      } else {
        /* ── KLUCZOWE: model FitPlanner ───────────────────────────────
           1. Sprawdź standalone — na iOS dialog pojawi się TYLKO gdy
              aplikacja jest otwarta z ikony (standalone).
           2. Poproś o zgodę — to wywołuje NATYWNY DIALOG iOS.
           3. Zapisz subskrypcję w bazie. */
        if (!isStandalone()) {
          throw new Error(
            'Powiadomienia wymagają, aby aplikacja była OTWARTA Z EKRANU GŁÓWNEGO (z ikony PWA). Otwórz ją ponownie z ikony i spróbuj.',
          )
        }

        // Poproś o zgodę — to wywołuje NATYWNY DIALOG iOS.
        const perm = await requestPushPermission()
        console.log('[PushSettingsModal] requestPushPermission:', perm)

        if (perm === 'denied') {
          throw new Error('Odmówiono dostępu do powiadomień w ustawieniach iPhone\'a.')
        }
        if (perm === 'unsupported') {
          throw new Error(
            'Powiadomienia nie są wspierane w tej przeglądarce. Użyj Safari na iOS.',
          )
        }

        // Zapisz subskrypcję.
        await subscribe()
        console.log('[PushSettingsModal] subscribe OK')
        setStatus('on')
        toast?.('Powiadomienia włączone ✅', 'success')
      }
    } catch (err) {
      const msg = err?.message ?? 'Nie udało się zmienić ustawień.'
      setError(msg)
      console.error('[PushSettingsModal] error:', msg)
      toast?.(msg, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      {/*
        Kluczowe zmiany:
        - overflow-y-auto: treść przewijana gdy za długa na ekran iPhone
        - max-h-[90dvh]: nie wyższy niż 90% wysokości viewportu
        - pb-[max(1rem,env(safe-area-inset-bottom))]: safe area na dole
      */}
      <div
        className="flex w-full max-w-md flex-col overflow-hidden overflow-y-auto rounded-t-2xl bg-white shadow-xl dark:bg-slate-900 sm:rounded-2xl"
        style={{ maxHeight: '90dvh', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nagłówek */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200/80 bg-white px-4 py-3 dark:border-white/10 dark:bg-slate-900 sm:px-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Powiadomienia o terminach</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Zamknij"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Treść — przewijana */}
        <div className="px-4 py-4 sm:px-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-600 dark:bg-navy-500/15 dark:text-navy-300">
              {iosNotInstalled ? <Square className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
            </div>
            <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              {iosNotInstalled
                ? 'Push na iOS działa tylko gdy aplikacja jest OTWARTA Z EKRANU GŁÓWNEGO (z ikony), a nie z karty Safari. Otwórz ją z ekranu głównego, potem wróć tutaj i kliknij „Włącz".'
                : 'Gdy nadchodzi zadanie, telefon przypomni o nim o ustalonej porze — działa nawet z zablokowanym ekranem.'}
            </p>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 dark:border-white/10 dark:bg-white/5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Status:{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {status === 'on' ? 'Włączone' : status === 'off' ? 'Wyłączone' : 'Sprawdzam…'}
              </span>
            </p>
          </div>

          {error && (
            <p role="alert" className="mt-3 text-sm font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>

        {/* Stopka z przyciskiem */}
        <div className="sticky bottom-0 flex flex-col gap-2 border-t border-slate-200/80 bg-slate-50/50 px-4 py-3 dark:border-white/10 dark:bg-white/5 sm:flex-row sm:px-5">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 active:scale-[.98] dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
          >
            Zamknij
          </button>
          <button
            onClick={handleToggle}
            disabled={loading}
            className={`flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold text-white transition active:scale-[.98] disabled:opacity-60 ${
              status === 'on' ? 'bg-slate-500 hover:bg-slate-600' : 'bg-navy-600 hover:bg-navy-700'
            }`}
          >
            {loading
              ? 'Ładowanie…'
              : status === 'on'
              ? 'Wyłącz powiadomienia'
              : iosNotInstalled
              ? 'Włącz (wymaga instalacji)'
              : 'Włącz powiadomienia'}
          </button>
        </div>
      </div>
    </div>
  )
}
