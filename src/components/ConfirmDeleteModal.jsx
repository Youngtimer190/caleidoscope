import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Archive } from 'lucide-react'

export default function ConfirmDeleteModal({
  isOpen,
  onConfirm,
  onCancel,
  title,
  message,
  itemName,
  confirmText = 'Usuń',
  confirmClassName = 'btn-destructive',
  icon: CustomIcon,
  iconBgClass = 'bg-rose-100 dark:bg-rose-500/20',
  iconColorClass = 'text-rose-600 dark:text-rose-400',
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

  const Icon = CustomIcon || AlertTriangle

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm animate-fade-in" onClick={onCancel}>
      <div className="card relative w-full max-w-sm animate-modal-in rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-800" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-col items-center gap-3">
          <div className={`flex h-12 w-12 items-center justify-center rounded-full ${iconBgClass}`}>
            <Icon className={`h-6 w-6 ${iconColorClass}`} />
          </div>
          <div className="text-center">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {message}
              {itemName && <strong> {itemName}</strong>}
            </p>
          </div>
          <div className="flex w-full gap-2">
            <button onClick={onCancel} className="btn-ghost flex-1 justify-center">
              Anuluj
            </button>
            <button onClick={onConfirm} className={`${confirmClassName} flex-1`}>
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  // Portal to document.body to avoid any parent clipping/overflow issues
  return createPortal(modalContent, document.body)
}