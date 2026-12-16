import { useState, useRef, useEffect } from 'react'
import { X, Plus, Check, Calendar, Flag, Bell, BellOff } from 'lucide-react'
import { useProject, STATUSES, STATUS_MAP, PRIORITIES, PRIORITY_KEYS, uid } from '../store'
import { useEditor, useToast, useEscape } from '../ui'
import { addDays, todayISO, isoToDatetimeLocal, datetimeLocalToISO } from '../utils'
import { scheduleReminder, cancelRemindersForTask, registerSubscription, PUSH_RESULT, isStandalone, requestPushPermission, subscribe, unsubscribe, isSubscribed } from '../lib/push'

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-[13px] font-semibold text-slate-600 dark:text-slate-300">
        {label}
        {hint && <span className="text-[11px] font-normal text-slate-400">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

function Segmented({ value, onChange, options }) {
  return (
    <div className="grid gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[13px] font-semibold transition-all ${
            value === opt.value
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {opt.dot && <span className={`h-2 w-2 rounded-full ${opt.dot}`} />}
          {opt.label}
        </button>
      ))}
    </div>
  )
}

export default function TaskModal() {
  const { editorTask, closeEditor } = useEditor()
  const { addTask, updateTask, deleteTask, resolveTaskId } = useProject()
  const { toast } = useToast()
  const isNew = editorTask._new === true

  const [title, setTitle] = useState(editorTask.title || '')
  const [description, setDescription] = useState(editorTask.description || '')
  const [status, setStatus] = useState(editorTask.status || 'todo')
  const [priority, setPriority] = useState(editorTask.priority || 'medium')
  const [dueDate, setDueDate] = useState(editorTask.dueDate || '')
  const [dueDateEnd, setDueDateEnd] = useState(editorTask.dueDateEnd || '')
  // Przypomnienie: datetime-local (czas lokalny). W modelu/bazie przechowane jako ISO (UTC).
  const [reminderAt, setReminderAt] = useState(isoToDatetimeLocal(editorTask.reminderAt || ''))
  const [reminderError, setReminderError] = useState('')
  const [pushEnabled, setPushEnabled] = useState(false)
  const [pushLoading, setPushLoading] = useState(false)
  const [tags, setTags] = useState(editorTask.tags || [])
  const [tagInput, setTagInput] = useState('')
  const [assignee, setAssignee] = useState(editorTask.assignee || '')
  const [subtasks, setSubtasks] = useState(editorTask.subtasks || [])
  const [subInput, setSubInput] = useState('')
  const [titleError, setTitleError] = useState('')
  const [dateStartError, setDateStartError] = useState('')
  const [dateEndError, setDateEndError] = useState('')
  const titleRef = useRef(null)
  const dueDateRef = useRef(null)
  const dueDateEndRef = useRef(null)

  useEscape(closeEditor)

  // Sprawdź czy push jest włączony przy otwarciu modala
  useEffect(() => {
    let cancelled = false
    isSubscribed().then((sub) => {
      if (!cancelled) setPushEnabled(sub)
    }).catch(() => {
      if (!cancelled) setPushEnabled(false)
    })
    return () => { cancelled = true }
  }, [])

  const addTag = () => {
    const t = tagInput.trim().replace(/^#/, '').replace(/[,#]/g, '')
    if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase())) setTags([...tags, t])
    setTagInput('')
  }

  const addSub = () => {
    const t = subInput.trim()
    if (t) setSubtasks([...subtasks, { id: uid('s'), title: t, done: false }])
    setSubInput('')
  }

  /** Zaplanuj powiadomienie push — best-effort, nie blokuje zamknięcia modala. */
  async function schedulePushReminder(taskId) {
    const reminderISO = datetimeLocalToISO(reminderAt)
    const endsAt = reminderISO ? new Date(reminderISO).getTime() : null
    if (!endsAt || endsAt <= Date.now()) return

    // Najpierw upewnij się, że subskrypcja jest w bazie (Edge Function sprawdza jej istnienie).
    await registerSubscription(5000).catch(() => {})

    const result = await scheduleReminder(endsAt, taskId, {
      title: title.trim(),
      body: description.trim() || `Termin: ${dueDate}`,
    })
    if (result.ok) {
      toast('Przypomnienie zaplanowane 🔔', 'success')
    } else if (result.powod !== PUSH_RESULT.tooLate) {
      toast(result.message || 'Nie udało się zaplanować powiadomienia', 'error')
    }
  }

  const save = async () => {
    let firstBadRef = null
    let firstMsg = ''

    const tErr = !title.trim() ? 'Podaj tytuł zadania.' : ''
    setTitleError(tErr)
    if (tErr && !firstBadRef) { firstBadRef = titleRef; firstMsg = tErr }

    const sErr = !dueDate.trim() ? 'Wybierz datę rozpoczęcia.' : ''
    setDateStartError(sErr)
    if (sErr && !firstBadRef) { firstBadRef = dueDateRef; firstMsg = sErr }

    let eErr = ''
    if (dueDateEnd && dueDateEnd < dueDate) {
      eErr = 'Data zakończenia jest wcześniejsza niż start.'
    }
    setDateEndError(eErr)
    if (eErr && !firstBadRef) { firstBadRef = dueDateEndRef; firstMsg = eErr }

    if (firstBadRef) {
      const el = firstBadRef.current
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        // Focus the input so the keyboard/field is ready; for date inputs
        // focus also surfaces the native picker affordance on mobile.
        requestAnimationFrame(() => {
          try { el.focus({ preventScroll: true }) } catch (_) { el.focus() }
        })
      }
      toast(firstMsg, 'error')
      return
    }
    const payload = {
      title: title.trim(),
      description: description.trim(),
      status,
      priority,
      dueDate,
      dueDateEnd: dueDateEnd || null,
      reminderAt: datetimeLocalToISO(reminderAt),
      tags,
      assignee: assignee.trim() || null,
      subtasks,
    }

    let taskId = editorTask.id
    if (isNew) {
      const saved = await addTask(payload)
      if (!saved) {
        toast('Nie udało się dodać zadania', 'error')
        return
      }
      taskId = saved.id
      toast('Zadanie dodane 🚀', 'success')
    } else {
      updateTask({ ...editorTask, ...payload })
      toast('Zapisano zmiany', 'success')
    }

    closeEditor()

    // Anuluj poprzednie harmonogramy tego zadania, potem zaplanuj nowy.
    // Robimy to po zamknięciu modala, żeby nie blokować UI.
    ;(async () => {
      if (!taskId) return
      // Optymistyczne id (`t-...`) nie zadziała z cancel/schedule push —
      // serwer zapisuje wtedy wiersz bez task_id, którego nie da się anulować.
      const realId = await resolveTaskId(taskId)
      if (!realId) {
        console.warn('[TaskModal] Brak prawdziwego id zadania — pomijam harmonogram push.', taskId)
        return
      }
      await cancelRemindersForTask(realId, 'zastapienie')
      if (reminderAt) await schedulePushReminder(realId)
    })()
  }

  const remove = async () => {
    // Anuluj harmonogramy push przed usunięciem zadania.
    await cancelRemindersForTask(editorTask.id, 'zakonczona')
    deleteTask(editorTask.id)
    toast('Usunięto zadanie', 'default')
    closeEditor()
  }

  const quickDates = [
    { label: 'Dziś', val: todayISO() },
    { label: 'Jutro', val: addDays(1) },
    { label: '+7 dni', val: addDays(7) },
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-slate-950/50 animate-fade-in" onClick={closeEditor} />
      <div
        role="dialog"
        aria-modal="true"
        className="card relative flex max-h-[100dvh] w-full max-w-xl animate-modal-in flex-col overflow-hidden rounded-b-none pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:max-h-[92vh] sm:rounded-2xl sm:pb-0"
      >
        {/* Głowa */}
        <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-4 dark:border-white/10">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {isNew ? 'Nowe zadanie' : 'Edytuj zadanie'}
            </h2>
            <p className="text-xs text-slate-400">{isNew ? 'Dodaj coś do swojej tablicy' : 'Wprowadź zmiany i zapisz'}</p>
          </div>
          <button onClick={closeEditor} className="rounded-xl p-2.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:hover:bg-white/10 dark:hover:text-white" aria-label="Zamknij">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <Field label="Tytuł">
            <input
              ref={titleRef}
              autoFocus
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                if (titleError) setTitleError('')
              }}
              onKeyDown={(e) => e.key === 'Enter' && !subInput && save()}
              placeholder="np. Przygotować raport miesięczny"
              className={`input ${titleError ? 'border-rose-400 ring-4 ring-rose-500/10' : ''}`}
            />
            {titleError && (
              <span role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-rose-500">
                {titleError}
              </span>
            )}
          </Field>

          <Field label="Opis" hint="opcjonalnie">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Kilka szczegółów…"
              className="input resize-none"
            />
          </Field>

          <Field label="Status">
            <Segmented
              value={status}
              onChange={setStatus}
              options={STATUSES.map((s) => ({ value: s.id, label: s.label, dot: s.dot }))}
            />
          </Field>

          <Field label="Priorytet">
            <Segmented
              value={priority}
              onChange={setPriority}
              options={PRIORITY_KEYS.map((k) => ({
                value: k,
                label: PRIORITIES[k].label,
                dot: PRIORITIES[k].dot,
              }))}
            />
          </Field>

          <Field label="Termin rozpoczęcia" hint="Wymagane">
            <div className="space-y-2">
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={dueDateRef}
                  type="date"
                  value={dueDate}
                  min={todayISO()}
                  onChange={(e) => {
                    setDueDate(e.target.value)
                    if (dateStartError) setDateStartError('')
                    // Po wyborze daty domyślnie ustaw przypomnienie na 09:00 tego dnia
                    if (e.target.value && !reminderAt) {
                      setReminderAt(`${e.target.value}T09:00`)
                    }
                  }}
                  className={`input w-full min-w-0 max-w-full pl-9 ${dateStartError ? 'border-rose-400 ring-4 ring-rose-500/10' : ''}`}
                  required
                  aria-label="Data rozpoczęcia zadania"
                  aria-invalid={!!dateStartError}
                  aria-describedby={dateStartError ? 'due-date-err' : undefined}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickDates.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => {
                      setDueDate(q.val)
                      if (dateStartError) setDateStartError('')
                    }}
                    className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                      dueDate === q.val
                        ? 'border-navy-300 bg-navy-50 text-navy-700 dark:border-navy-500/50 dark:bg-navy-500/15 dark:text-navy-300'
                        : 'border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:border-white/10 dark:text-slate-400'
                    }`}
                    aria-pressed={dueDate === q.val}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
              {dateStartError && (
                <span id="due-date-err" role="alert" className="flex items-center gap-1 text-xs font-medium text-rose-500">
                  {dateStartError}
                </span>
              )}
            </div>
          </Field>
          <Field label="Termin zakończenia" hint="Opcjonalne">
            <div className="space-y-2">
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={dueDateEndRef}
                  type="date"
                  value={dueDateEnd}
                  min={dueDate || todayISO()}
                  onChange={(e) => {
                    setDueDateEnd(e.target.value)
                    if (dateEndError) setDateEndError('')
                  }}
                  className={`input w-full min-w-0 max-w-full pl-9 ${dateEndError ? 'border-rose-400 ring-4 ring-rose-500/10' : ''}`}
                  aria-label="Data zakończenia zadania"
                  aria-invalid={!!dateEndError}
                  aria-describedby={dateEndError ? 'due-date-end-err' : undefined}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickDates.map((q) => {
                  const disabled = dueDate ? q.val < dueDate : false
                  return (
                    <button
                      key={q.label}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setDueDateEnd(q.val)
                        if (dateEndError) setDateEndError('')
                      }}
                      className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                        dueDateEnd === q.val
                          ? 'border-navy-300 bg-navy-50 text-navy-700 dark:border-navy-500/50 dark:bg-navy-500/15 dark:text-navy-300'
                          : disabled
                            ? 'cursor-not-allowed border-slate-200/60 text-slate-300 dark:border-white/5 dark:text-slate-600'
                            : 'border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:border-white/10 dark:text-slate-400'
                      }`}
                      aria-pressed={dueDateEnd === q.val}
                      aria-disabled={disabled}
                      title={disabled ? 'Wcześniejsza niż data rozpoczęcia' : undefined}
                    >
                      {q.label}
                    </button>
                  )
                })}
                {dueDateEnd && (
                  <button
                    type="button"
                    onClick={() => setDueDateEnd('')}
                    className="min-h-[36px] rounded-lg border border-transparent px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-50 active:scale-95 dark:hover:bg-rose-500/10"
                  >
                    Wyczyść
                  </button>
                )}
              </div>
              {dateEndError ? (
                <span id="due-date-end-err" role="alert" className="flex items-center gap-1 text-xs font-medium text-rose-500">
                  {dateEndError}
                </span>
              ) : (
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  Nie może być wcześniejsza niż rozpoczęcie.
                </p>
              )}
            </div>
          </Field>

          <Field label="Przypomnienie" hint="Opcjonalne — powiadomienie w telefonie">
            <div className="space-y-3">
              {/* Przełącznik push */}
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 dark:border-white/10 dark:bg-white/5">
                <div className="flex items-center gap-2">
                  {pushEnabled ? <Bell className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> : <BellOff className="h-4 w-4 text-slate-400" />}
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Powiadomienia push
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (pushEnabled) {
                      await unsubscribe()
                      setPushEnabled(false)
                      toast('Powiadomienia wyłączone', 'default')
                    } else {
                      setPushLoading(true)
                      try {
                        const perm = await requestPushPermission()
                        if (perm === 'denied') throw new Error("Odmowa w ustawieniach iPhone'a.")
                        if (perm === 'unsupported') {
                          throw new Error(
                            isStandalone()
                              ? 'Przeglądarka nie wspiera powiadomień push.'
                              : 'Na iPhone dodaj aplikację do ekranu głównego i otwórz ją z ikony, aby włączyć powiadomienia.',
                          )
                        }
                        if (perm !== 'granted') throw new Error('Nie przyznano zgody na powiadomienia.')
                        await subscribe()
                        setPushEnabled(true)
                        toast('Powiadomienia włączone ✅', 'success')
                      } catch (err) {
                        toast(err?.message || 'Nie udało się włączyć powiadomień', 'error')
                      } finally {
                        setPushLoading(false)
                      }
                    }
                  }}
                  disabled={pushLoading}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                    pushEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                  aria-label={pushEnabled ? 'Wyłącz powiadomienia' : 'Włącz powiadomienia'}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      pushEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <div className="relative">
                <Bell className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="datetime-local"
                  value={reminderAt}
                  min={`${todayISO()}T00:00`}
                  onChange={(e) => {
                    setReminderAt(e.target.value)
                    if (reminderError) setReminderError('')
                  }}
                  className={`input w-full min-w-0 max-w-full pl-9 ${reminderError ? 'border-rose-400 ring-4 ring-rose-500/10' : ''}`}
                  aria-label="Data i godzina przypomnienia zadania"
                  aria-invalid={!!reminderError}
                  aria-describedby={reminderError ? 'reminder-err' : undefined}
                />
                {/* iOS datetime-local nie ma własnego czyszczenia — systemowe „Wyzeruj" w pickera nie działa w PWA */}
                {reminderAt && (
                  <button
                    type="button"
                    onClick={() => setReminderAt('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-[12px] font-semibold text-rose-500 transition active:scale-95 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    aria-label="Wyczyść przypomnienie"
                  >
                    Wyczyść
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Gdy nadchodzi zadanie, telefon przypomni o nim o tej porze — działa nawet z zablokowanym ekranem.
              </p>
              {reminderError ? (
                <span id="reminder-err" role="alert" className="flex items-center gap-1 text-xs font-medium text-rose-500">{reminderError}</span>
              ) : null}
            </div>
          </Field>

          <Field label="Osoba odpowiedzialna" hint="Imię i nazwisko">
            <div className="relative">
              <Flag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                placeholder="np. Anna"
                className="input pl-9"
              />
            </div>
          </Field>

          <Field label="Etykiety" hint="Enter aby dodać">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2 dark:border-white/10 dark:bg-white/5">
              {tags.map((tag) => (
                <span key={tag} className="chip shrink-0 bg-navy-50 text-navy-600 ring-1 ring-inset ring-navy-200/70 dark:bg-navy-500/10 dark:text-navy-300 dark:ring-navy-500/30">
                  #{tag}
                  <button type="button" onClick={() => setTags(tags.filter((t) => t !== tag))} className="ml-0.5 -mr-0.5 rounded-full p-1 hover:bg-navy-500/20 active:scale-90" aria-label={`Usuń etykietę ${tag}`}>
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault()
                    addTag()
                  }
                }}
                onBlur={addTag}
                placeholder={tags.length ? '' : 'Dodaj etykietę…'}
                className="min-w-[110px] flex-1 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          </Field>

          <Field label={`Podzadania ${subtasks.length ? `(${subtasks.filter((s) => s.done).length}/${subtasks.length})` : ''}`}>
            <div className="space-y-1.5">
              {subtasks.map((s) => (
                <div key={s.id} className="group flex items-center gap-2 rounded-lg border border-slate-200/80 px-2 py-1.5 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setSubtasks(subtasks.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 ${
                      s.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {s.done && <Check className="h-3 w-3 animate-pop" strokeWidth={3} />}
                  </button>
                  <span className={`flex-1 text-sm ${s.done ? 'text-slate-400 line-through' : 'text-slate-700 dark:text-slate-200'}`}>{s.title}</span>
                  <button
                    type="button"
                    onClick={() => setSubtasks(subtasks.filter((x) => x.id !== s.id))}
                    className="rounded-md p-1.5 text-slate-300 opacity-0 transition hover:text-rose-500 active:scale-90 group-hover:opacity-100 dark:text-slate-600"
                    aria-label="Usuń podzadanie"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex gap-1.5">
                <input
                  value={subInput}
                  onChange={(e) => setSubInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addSub()}
                  placeholder="Dodaj podzadanie…"
                  className="input"
                />
                <button type="button" onClick={addSub} className="btn-ghost shrink-0 border border-slate-200 dark:border-white/10" aria-label="Dodaj podzadanie">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </Field>
        </div>

        {/* Stopka */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 px-5 py-4 dark:border-white/10">
          {isNew ? (
            <span className="hidden text-xs text-slate-400 sm:block">Esc aby anulować</span>
          ) : (
            <button onClick={remove} className="btn-ghost px-2 py-2 text-rose-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
              Usuń
            </button>
          )}
          <div className="flex items-center gap-2">
            <button onClick={closeEditor} className="btn-ghost">Anuluj</button>
            <button onClick={save} className="btn-primary">{isNew ? 'Dodaj zadanie' : 'Zapisz zmiany'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}