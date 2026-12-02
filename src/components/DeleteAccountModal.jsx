import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, UserX } from 'lucide-react'

export default function DeleteAccountModal({
  isOpen,
  onConfirm,
  onCancel,
  isLoading,
}) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  if (!isOpen) return null

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm animate-fade-in" onClick={onCancel}>
      <div className="card relative w-full max-w-sm animate-modal-in rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-800" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-500/20">
            <UserX className="h-6 w-6 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="text-center">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Usuń konto?</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Ta akcja jest <strong>nieodwracalna</strong>. Zostaną trwale usunięte:
            </p>
            <ul className="mt-3 text-left text-sm text-slate-600 dark:text-slate-300 space-y-1">
              <li>• Wszystkie Twoje zadania</li>
              <li>• Wszystkie notatki</li>
              <li>• Historia i postępy</li>
            </ul>
          </div>
          <div className="flex w-full gap-2">
            <button
              onClick={onCancel}
              disabled={isLoading}
              className="btn-ghost flex-1 justify-center"
            >
              Anuluj
            </button>
            <button
              onClick={onConfirm}
              disabled={isLoading}
              className="btn-destructive flex-1 justify-center"
            >
              {isLoading ? 'Usuwanie…' : 'Usuń konto i dane'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  // Portal to document.body to avoid any parent clipping/overflow issues
  return createPortal(modalContent, document.body)
}