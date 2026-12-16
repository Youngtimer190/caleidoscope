import { useRef, useEffect, useMemo } from 'react'
import { Droppable } from '@hello-pangea/dnd'
import { Plus, StickyNote as StickyNoteIcon } from 'lucide-react'
import TaskCard from './TaskCard'
import StickyNote from './StickyNote'
import { useEditor } from '../ui'
import { useProject } from '../store'

export default function Column({ droppableId, config, tasks }) {
  const { openEditor } = useEditor()
  const { stickyNotes, addStickyNote, moveStickyNote, columnRects, updateColumnRect } = useProject()
  const count = tasks.length
  const columnRef = useRef(null)

  // Filter sticky notes for this column and sort by position (Y then X)
  const columnStickyNotes = useMemo(
    () => stickyNotes
      .filter((note) => note.columnId === droppableId)
      .sort((a, b) => (a.positionY || 0) - (b.positionY || 0) || (a.positionX || 0) - (b.positionX || 0)),
    [stickyNotes, droppableId]
  )

  // Combine all draggables for dnd: sticky notes first, then tasks
  // Store both: renderIndex (position in combined list) and typeIndex (position within type)
  const allDraggables = useMemo(() => [
    ...columnStickyNotes.map((note, i) => ({ type: 'sticky', id: note.id, renderIndex: i, typeIndex: i, data: note })),
    ...tasks.map((task, i) => ({ type: 'task', id: task.id, renderIndex: columnStickyNotes.length + i, typeIndex: i, data: task })),
  ], [columnStickyNotes, tasks])

  // Measure column rect for cross-column detection (for sticky notes if needed)
  useEffect(() => {
    const updateRect = () => {
      if (columnRef.current) {
        const rect = columnRef.current.getBoundingClientRect()
        updateColumnRect(droppableId, {
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
        })
      }
    }
    updateRect()
    window.addEventListener('resize', updateRect)
    window.addEventListener('scroll', updateRect, true)
    return () => {
      window.removeEventListener('resize', updateRect)
      window.removeEventListener('scroll', updateRect, true)
    }
  }, [droppableId, updateColumnRect])

  const handleAddStickyNote = () => {
    // Position at end of existing sticky notes in this column
    const noteCount = columnStickyNotes.length
    const newPositionY = 20 + noteCount * 100
    openEditor({ _new: true, _type: 'sticky', columnId: droppableId, color: 'yellow', content: '', positionX: 20, positionY: newPositionY, zIndex: 100 })
  }

  return (
    <Droppable droppableId={droppableId}>
      {(provided, snapshot) => (
        <section
          ref={columnRef}
          className="flex w-full shrink-0 flex-col rounded-2xl bg-slate-900/[.03] md:w-auto md:flex-1 md:min-w-[300px] dark:bg-white/[.03]"
        >
          <header className="flex items-center gap-2 px-3 pb-2 pt-3">
            <span className={`h-2 w-2 rounded-full ${config.dot}`} />
            <h2 className={`text-[13px] font-bold uppercase tracking-wide ${config.color}`}>{config.label}</h2>
            <span className="rounded-full bg-slate-200/70 px-1.5 text-[11px] font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-400">
              {count}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <button
                onClick={handleAddStickyNote}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-yellow-50 hover:text-yellow-700 active:scale-95 dark:hover:bg-yellow-500/10 dark:hover:text-yellow-400"
                aria-label={`Dodaj notatkę do: ${config.label}`}
              >
                <StickyNoteIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Notatka</span>
              </button>
              <button
                onClick={() => openEditor({ _new: true, status: droppableId })}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white hover:text-navy-600 active:scale-90 dark:hover:bg-white/10 dark:hover:text-navy-300"
                aria-label={`Dodaj zadanie do: ${config.label}`}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </header>

          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={`min-h-[8rem] flex-1 overflow-y-auto rounded-2xl p-2 transition-colors relative md:min-h-[70vh] ${
              snapshot.isDraggingOver ? 'bg-navy-500/[.06] dark:bg-navy-500/[.1]' : ''
            }`}
          >
            {/* Empty state */}
            {allDraggables.length === 0 && !snapshot.isDraggingOver && (
              <div className="pointer-events-none flex h-28 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300/80 text-center text-slate-400 dark:border-white/15 dark:text-slate-500">
                <p className="text-xs font-medium">Pusto tutaj</p>
                <p className="text-[11px]">Przeciągnij zadanie lub dodaj notatkę</p>
              </div>
            )}

            {/* All draggables (sticky notes + tasks) in one list for dnd */}
            <div className="flex flex-col gap-2">
              {allDraggables.map((item) => {
                if (item.type === 'sticky') {
                  return <StickyNote key={item.id} note={item.data} index={item.renderIndex} typeIndex={item.typeIndex} />
                } else {
                  return <TaskCard key={item.id} task={item.data} index={item.renderIndex} typeIndex={item.typeIndex} />
                }
              })}
            </div>

            {provided.placeholder}
          </div>
        </section>
      )}
    </Droppable>
  )
}