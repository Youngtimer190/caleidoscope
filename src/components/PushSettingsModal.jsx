import { useEffect, useState } from 'react'
import { Bell, X } from 'lucide-react'
import { isSubscribed } from '../lib/push'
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
 * Modal „Powiadomienia” w menu ustawień — tylko informacja o statusie.
 * Przełącznik znajduje się w TaskModal przy polu "Przypomnienie".
 */
export default function PushSettingsModal({ onClose }) {
  const [status, setStatus] = useState('checking') // 'checking' | 'off' | 'on'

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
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

        {/* Treść */}
        <div className="px-4 py-4 sm:px-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-600 dark:bg-navy-500/15 dark:text-navy-300">
              <Bell className="h-5 w-5" />
            </div>
            <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Gdy nadchodzi zadanie, telefon przypomni o nim o ustalonej porze — działa nawet z zablokowanym ekranem.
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

          <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
            Przełącznik powiadomień znajduje się w formularzu dodawania/edycji zadania (pole "Przypomnienie").
          </p>
        </div>

        {/* Stopka */}
        <div className="border-t border-slate-200/80 bg-slate-50/50 px-4 py-3 dark:border-white/10 dark:bg-white/5">
          <button
            onClick={onClose}
            className="w-full rounded-xl bg-navy-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-navy-700 active:scale-[.98]"
          >
            Zamknij
          </button>
        </div>
      </div>
    </div>
  )
}
