import { useState, useRef, useEffect } from 'react'
import { X, Palette, Check } from 'lucide-react'
import { useProject, STICKY_COLORS, STICKY_COLOR_MAP } from '../store'
import { useEditor, useToast, useEscape } from '../ui'

function ColorPicker({ selectedColor, onChange }) {
  return (
    <div className="space-y-3">
      <label className="flex items-baseline justify-between text-[13px] font-semibold text-slate-600 dark:text-slate-300">
        Kolor notatki
        <Palette className="h-4 w-4 text-slate-400" />
      </label>
      <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Wybierz kolor notatki">
        {STICKY_COLORS.map((c) => {
          const isSelected = selectedColor === c.id
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(c.id)}
              className={`relative aspect-square rounded-xl border-4 transition-all active:scale-90 ${
                isSelected
                  ? 'border-navy-500 shadow-[0_0_0_2px_theme(colors.navy.500)] scale-105'
                  : 'border-transparent hover:border-slate-300 dark:hover:border-white/20'
              } ${c.bg} ${c.border}`}
              aria-label={c.name}
            >
              {isSelected && (
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="h-5 w-5 rounded-full bg-white/80 text-navy-600 dark:bg-navy-900/80 dark:text-navy-300">
                    <Check className="h-4 w-4" />
                  </span>
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function StickyNoteModal() {
  const { editorTask, closeEditor } = useEditor()
  const { addStickyNote, updateStickyNote } = useProject()
  const { toast } = useToast()
  const isNew = editorTask?._new === true || editorTask?._type === 'sticky' && editorTask._new === true
  const isStickyNote = editorTask?._type === 'sticky'

  const [content, setContent] = useState('')
  const [color, setColor] = useState('yellow')
  const [columnId, setColumnId] = useState('todo')
  const [error, setError] = useState('')
  const textareaRef = useRef(null)

  useEscape(closeEditor)

  // Initialize from editorTask
  useEffect(() => {
    if (editorTask && !isNew) {
      setContent(editorTask.content || '')
      setColor(editorTask.color || 'yellow')
      setColumnId(editorTask.columnId || 'todo')
    } else if (editorTask && isNew) {
      // For new sticky notes, use the columnId from editorTask (set by the column's + button)
      setContent('')
      setColor(editorTask.color || 'yellow')
      setColumnId(editorTask.columnId || 'todo')
    } else {
      setContent('')
      setColor('yellow')
      setColumnId('todo')
    }
  }, [editorTask, isNew])

  // Auto-focus textarea
  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  const save = () => {
    if (!content.trim()) {
      setError('Notatka nie może być pusta.')
      return
    }

    // Preserve existing position for edits, use defaults for new notes
    const payload = {
      content: content.trim(),
      color,
      columnId,
      positionX: editorTask?.positionX ?? 0,
      positionY: editorTask?.positionY ?? 0,
      zIndex: editorTask?.zIndex ?? Date.now() % 1000,
    }

    if (isNew || (isStickyNote && editorTask._new === true)) {
      addStickyNote(payload)
      toast('Notatka dodana', 'success')
    } else {
      updateStickyNote({ ...editorTask, ...payload })
      toast('Zapisano zmiany', 'success')
    }
    closeEditor()
  }

  const remove = () => {
    // Note: delete is handled by the StickyNote component, not here
    closeEditor()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm animate-fade-in" onClick={closeEditor} />
      <div
        role="dialog"
        aria-modal="true"
        className="card relative flex max-h-[100dvh] w-full max-w-md animate-modal-in flex-col overflow-hidden rounded-b-none pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:max-h-[92vh] sm:rounded-2xl sm:pb-0"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-4 dark:border-white/10">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {isNew ? 'Nowa notatka' : 'Edytuj notatkę'}
            </h2>
            <p className="text-xs text-slate-400">
              {isNew ? 'Dodaj notatkę na tablicę' : 'Wprowadź zmiany i zapisz'}
            </p>
          </div>
          <button onClick={closeEditor} className="rounded-xl p-2.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:hover:bg-white/10 dark:hover:text-white" aria-label="Zamknij">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="space-y-2">
            <label className="block">
              <span className="mb-1.5 flex items-baseline justify-between text-[13px] font-semibold text-slate-600 dark:text-slate-300">
                Treść notatki
              </span>
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => {
                  setContent(e.target.value)
                  setError('')
                }}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && e.ctrlKey && save()}
                placeholder="Wpisz treść notatki…"
                rows={5}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-navy-500 focus:ring-4 focus:ring-navy-500/15 bg-white dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-navy-400 dark:focus:ring-navy-400/30 ${error ? 'border-rose-400 ring-4 ring-rose-500/10' : ''}`}
                spellCheck={false}
                aria-label="Treść notatki"
              />
              {error && <span role="alert" className="mt-1 inline-block text-xs font-medium text-rose-500">{error}</span>}
            </label>
          </div>

          <ColorPicker selectedColor={color} onChange={setColor} />

          <div className="space-y-2">
            <label className="block">
              <span className="mb-1.5 flex items-baseline justify-between text-[13px] font-semibold text-slate-600 dark:text-slate-300">
                Kolumna
              </span>
              <select
                value={columnId}
                onChange={(e) => setColumnId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-navy-500 focus:ring-4 focus:ring-navy-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
              >
                <option value="todo">Do zrobienia</option>
                <option value="inprogress">W trakcie</option>
                <option value="done">Zrobione</option>
              </select>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 px-5 py-4 dark:border-white/10">
          {isNew ? (
            <span className="hidden text-xs text-slate-400 sm:block">Esc aby anulować · Ctrl+Enter aby zapisać</span>
          ) : (
            <button onClick={closeEditor} className="btn-ghost px-2 py-2 text-rose-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
              Anuluj
            </button>
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button onClick={closeEditor} className="btn-ghost">Anuluj</button>
            <button onClick={save} className="btn-primary">
              {isNew ? 'Dodaj notatkę' : 'Zapisz zmiany'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}