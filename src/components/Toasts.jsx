import { CheckCircle2, Info, X } from 'lucide-react'
import { useToast } from '../ui'

const TONES = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200',
  error: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200',
  default: 'border-slate-200 bg-white text-slate-800 shadow-lg shadow-slate-900/5 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100',
}

export default function Toasts() {
  const { toasts, dismissToast } = useToast()
  return (
    <div className="pointer-events-none fixed right-4 left-4 z-[60] flex flex-col gap-2 sm:left-auto sm:w-80" style={{ top: 'max(1rem, env(safe-area-inset-top))' }} role="status" aria-live="polite" aria-atomic="true">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex animate-toast-in items-center gap-3 rounded-2xl border px-3.5 py-3 text-sm font-medium shadow-xl backdrop-blur ${TONES[t.tone] || TONES.default}`}
        >
          {t.tone === 'success' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
          ) : (
            <Info className="h-5 w-5 shrink-0 text-sky-500" />
          )}
          <span className="flex-1 leading-snug">{t.message}</span>
          <button
            onClick={() => dismissToast(t.id)}
            className="rounded-md p-1 opacity-50 transition hover:opacity-100"
            aria-label="Zamknij powiadomienie"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}