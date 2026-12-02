import { useState, useRef, useEffect } from 'react'
import { Draggable } from '@hello-pangea/dnd'
import { Trash2, GripVertical, Palette, Check } from 'lucide-react'
import { useProject, STICKY_COLOR_MAP, STICKY_COLORS } from '../store'
import { useToast } from '../ui'
import ConfirmDeleteModal from './ConfirmDeleteModal'

function StickyNoteContent({ note, provided, snapshot }) {
  const { updateStickyNote, deleteStickyNote } = useProject()
  const { toast } = useToast()
  const [isEditing, setIsEditing] = useState(false)
  const [showColorPicker, setShowColorPicker] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const textareaRef = useRef(null)
  const colorPickerRef = useRef(null)
  const color = STICKY_COLOR_MAP[note.color] || STICKY_COLOR_MAP.yellow

  const confirmDelete = (e) => {
    e.stopPropagation()
    setShowDeleteConfirm(true)
  }

  const handleDeleteConfirm = () => {
    deleteStickyNote(note.id)
    toast('Usunięto notatkę', 'default')
    setShowDeleteConfirm(false)
  }

  const handleDeleteCancel = () => {
    setShowDeleteConfirm(false)
  }

  // Close color picker on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (colorPickerRef.current && !colorPickerRef.current.contains(e.target)) {
        setShowColorPicker(false)
      }
    }
    if (showColorPicker) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showColorPicker])

  const handleColorChange = (newColor) => {
    updateStickyNote({ ...note, color: newColor })
    setShowColorPicker(false)
  }

  const handleContentChange = (e) => {
    const newContent = e.target.value
    updateStickyNote({ ...note, content: newContent })
  }

  const handleClick = () => {
    if (!isEditing) {
      setIsEditing(true)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      textareaRef.current?.blur()
    }
    if (e.key === 'Escape') {
      textareaRef.current?.blur()
    }
  }

  const handleBlur = () => {
    // Small delay to allow click on drag handle or other elements without immediately closing
    setTimeout(() => setIsEditing(false), 100)
  }

  // Auto-focus when entering edit mode
  useEffect(() => {
    if (isEditing) {
      textareaRef.current?.focus()
    }
  }, [isEditing])

  // Only apply dnd styles, don't override background
  const combinedStyle = {
    ...provided.draggableProps.style,
  }

  return (
    <div
      ref={provided.innerRef}
      {...provided.draggableProps}
      style={combinedStyle}
      className={`group w-full ${color.bg} ${color.border} ${color.text} ${color.shadow} border-2 rounded-xl p-3 select-none ${
        snapshot.isDragging
          ? 'z-20 scale-[1.02] shadow-xl ring-2 ring-navy-500/40 dark:ring-navy-300/60'
          : 'hover:shadow-lg cursor-grab'
      }`}
    >
      {/* VISIBLE DRAG HANDLE BAR at top - large, obvious target that doesn't interfere with content */}
      <div
        {...provided.dragHandleProps}
        className="relative -mx-3 -mt-3 mb-2 h-8 rounded-t-xl flex items-center justify-between px-2 bg-slate-200/50 dark:bg-white/10 hover:bg-slate-200/80 dark:hover:bg-white/20 transition-colors cursor-grab touch-none active:cursor-grabbing group-hover:opacity-100 opacity-60"
        style={{ cursor: 'grab' }}
        aria-label="Przeciągnij notatkę"
      >
        <GripVertical className="h-4 w-4 text-slate-400" />
        <div className="flex items-center gap-0.5" ref={colorPickerRef}>
          {/* Color picker button - always visible on mobile, hover on desktop */}
          <button
            onClick={(e) => {
              e.stopPropagation()
              setShowColorPicker(!showColorPicker)
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600 active:scale-90 dark:hover:bg-white/20 dark:hover:text-slate-300 transition md:opacity-0 md:group-hover:opacity-100"
            aria-label="Zmień kolor notatki"
          >
            <Palette className="h-4 w-4" />
          </button>

          {/* Color picker dropdown */}
          {showColorPicker && (
            <div className="absolute right-0 top-full mt-1 z-20 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg p-2">
              <div className="grid grid-cols-4 gap-2">
                {STICKY_COLORS.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => handleColorChange(c.id)}
                    className={`relative h-11 w-11 rounded-lg border-2 transition-all active:scale-90 ${
                      note.color === c.id
                        ? 'border-navy-500 shadow-[0_0_0_2px_theme(colors.navy.500)] scale-105'
                        : 'border-transparent hover:border-slate-300 dark:hover:border-white/20'
                    } ${c.bg} ${c.border}`}
                    aria-label={c.name}
                    aria-pressed={note.color === c.id}
                  >
                    {note.color === c.id && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="h-5 w-5 rounded-full bg-white/80 text-navy-600 dark:bg-navy-900/80 dark:text-navy-300">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Delete button - always visible on mobile, hover on desktop */}
          <button
            onClick={confirmDelete}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 active:scale-90 dark:hover:bg-rose-500/10 dark:hover:text-rose-400 transition md:opacity-0 md:group-hover:opacity-100"
            aria-label="Usuń notatkę"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Delete confirmation modal - portal to avoid clipping */}
      <ConfirmDeleteModal
        isOpen={showDeleteConfirm}
        onConfirm={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
        title="Usuń notatkę?"
        message="Ta akcja jest nieodwracalna. Notatka"
        itemName=""
      />

      {/* Content - editable textarea */}
      <textarea
        ref={textareaRef}
        value={note.content}
        onChange={handleContentChange}
        onClick={handleClick}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder="Treść notatki…"
        className={`w-full min-h-[80px] resize-none bg-transparent outline-none text-sm leading-relaxed placeholder:text-slate-400 focus:ring-0 transition-colors ${
          isEditing
            ? 'bg-white/50 dark:bg-white/10 ring-2 ring-navy-500/30'
            : 'hover:bg-white/30 dark:hover:bg-white/5'
        }`}
        spellCheck={false}
      />
    </div>
  )
}

export default function StickyNote({ note, index = 0 }) {
  return (
    <Draggable draggableId={`sn-${note.id}`} index={index}>
      {(provided, snapshot) => (
        <StickyNoteContent
          note={note}
          provided={provided}
          snapshot={snapshot}
        />
      )}
    </Draggable>
  )
}