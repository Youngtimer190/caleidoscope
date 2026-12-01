import { useEffect, useState } from 'react'
import { Bell, X, Square } from 'lucide-react'
import { subscribe, unsubscribe, isSubscribed, isPushSupported, detectPlatform } from '../lib/push'

/** Czy PWA działa jako zainstalowana (standalone)? */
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
 * Modal „Powiadomienia” w menu ustawień — ręczne włączanie/wyłączanie push,
 * ponieważ automatyczny snackbar na iOS bywa niedostępny (pushManager pojawia się
 * dopiero po rejestracji Service Workera).
 */
export default function PushSettingsModal({ onClose }) {
  const [status, setStatus] = useState('checking') // 'checking' | 'off' | 'on'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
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
      } else {
        // await serviceWorker.ready jest już wewnątrz subscribe(), ale dla pewności:
        if (navigator.serviceWorker) {
          try {
            await navigator.serviceWorker.ready
          } catch {
            /* ignore */
          }
        }
        await subscribe()
        setStatus('on')
      }
    } catch (err) {
      setError(err?.message || 'Nie udało się zmienić ustawień.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-md overflow-hidden rounded-t-2xl bg-white shadow-xl dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nagłówek */}
        <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-white/10 sm:px-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Powiadomienia o terminach</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Zamknij"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 py-4 sm:px-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-600 dark:bg-navy-500/15 dark:text-navy-300">
              {iosNotInstalled ? <Square className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
            </div>
            <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              {iosNotInstalled
                ? 'Aby włączyć powiadomienia, dodaj aplikację do ekranu głównego: dotknij przycisku „Udostępnij” w przeglądarce, potem „Dodaj do ekranu głównego”, potem wróć tutaj.'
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

          {error ? (
            <p role="alert" className="mt-3 text-sm font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          ) : null}
        </div>

        {/* Stopka z przyciskiem */}
        <div className="flex flex-reverse gap-2 border-t border-slate-200/80 bg-slate-50/50 px-4 py-3 dark:border-white/10 dark:bg-white/5 sm:px-5">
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
              : isPushSupportedSync()
              ? 'Włącz powiadomienia'
              : 'Włącz (wymaga instalacji)'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Szybki sprawdzic, czy pushManager jest widoczny (bez asynchroniczności). */
function isPushSupportedSync() {
  return !!(navigator.pushManager && 'subscribe' in navigator.pushManager)
}
