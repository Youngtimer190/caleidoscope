import { Calendar, X } from 'lucide-react'
import { memo, useState, useEffect, useMemo } from 'react'
import { useProject } from '../store'

/** Zwraca unikalne miesiące (YYYY-MM) z dat zadań, posortowane malejąco */
function getAvailableMonths(tasks) {
  const months = new Set()
  for (const t of tasks) {
    if (t.dueDate) {
      months.add(t.dueDate.slice(0, 7))
    }
  }
  return [...months].sort().reverse()
}

function monthLabel(val) {
  return new Date(`${val}-01T00:00:00`).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })
}

function dayLabel(val) {
  return new Date(`${val}T00:00:00`).toLocaleDateString('pl-PL', { day: 'numeric', weekday: 'short' })
}

export default memo(function CalendarFilter({ onChange, disabled }) {
  const { tasks } = useProject()
  const availableMonths = useMemo(() => getAvailableMonths(tasks), [tasks])

  const [month, setMonth] = useState('')
  const [day, setDay] = useState('')
  const [openMonth, setOpenMonth] = useState(false)
  const [openDay, setOpenDay] = useState(false)

  // Zamknij dropdowny po kliknięciu poza
  useEffect(() => {
    const onClick = (e) => {
      if (!e.target.closest('[data-cal-filter]')) {
        setOpenMonth(false)
        setOpenDay(false)
      }
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  // Reset dnia przy zmianie miesiąca
  useEffect(() => {
    setDay('')
    setOpenDay(false)
    if (month) setOpenDay(true)
  }, [month])

  // Powiadom rodzica o zmianie
  useEffect(() => {
    onChange(month || null, day || null)
  }, [month, day, onChange])

  // Dni dostępne w wybranym miesiącu
  const availableDays = useMemo(() => {
    if (!month) return []
    const days = new Set()
    for (const t of tasks) {
      if (t.dueDate && t.dueDate.startsWith(month)) {
        days.add(t.dueDate)
      }
    }
    return [...days].sort()
  }, [month, tasks])

  const hasFilter = month || day

  if (!availableMonths.length) return null

  return (
    <div data-cal-filter className="flex flex-wrap items-center gap-2.5 px-1">
      {/* Wybór miesiąca */}
      <div className="relative min-w-0 flex-1 sm:flex-none" data-cal-filter>
        <button
          type="button"
          onClick={() => disabled || setOpenMonth((o) => !o)}
          disabled={disabled}
          className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition active:scale-[.97] sm:min-w-[180px] cursor-pointer ${
            disabled
              ? 'border-slate-200 bg-slate-50 text-slate-400 dark:border-white/10 dark:bg-white/5 cursor-not-allowed'
              : month
                ? 'border-navy-300 bg-navy-50 text-navy-700 dark:border-navy-500/50 dark:bg-navy-500/15 dark:text-navy-300'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-200'
          }`}
          aria-haspopup="listbox"
          aria-expanded={openMonth}
          aria-label="Wybierz miesiąc"
        >
          <Calendar className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate text-left">{month ? monthLabel(month) : 'Miesiąc'}</span>
          {month && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setMonth('')
              }}
              className="rounded-md p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
              aria-label="Wyczyść miesiąc"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </button>
        {openMonth && !disabled && (
          <ul
            className="absolute z-10 mt-1.5 w-full max-h-48 overflow-auto rounded-xl border border-slate-200 bg-white shadow-xl py-1 dark:border-white/10 dark:bg-slate-800"
            role="listbox"
          >
            {availableMonths.map((m) => (
              <li key={m} role="option" aria-selected={month === m}>
                <button
                  type="button"
                  onClick={() => {
                    setMonth(m)
                    setOpenMonth(false)
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-sm font-medium transition cursor-pointer ${
                    month === m
                      ? 'bg-navy-50 text-navy-700 dark:bg-navy-500/15 dark:text-navy-300'
                      : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5'
                  }`}
                >
                  <Calendar className="h-4 w-4 shrink-0" />
                  {monthLabel(m)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Wybór dnia (tylko gdy wybrany miesiąc) */}
      {month && (
        <div className="relative min-w-0 flex-1 sm:flex-none" data-cal-filter>
          <button
            type="button"
            onClick={() => disabled || setOpenDay((o) => !o)}
            disabled={disabled || !availableDays.length}
            className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition active:scale-[.97] sm:min-w-[140px] cursor-pointer ${
              disabled || !availableDays.length
                ? 'border-slate-200 bg-slate-50 text-slate-400 dark:border-white/10 dark:bg-white/5 cursor-not-allowed'
                : day
                  ? 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-200'
            }`}
            aria-haspopup="listbox"
            aria-expanded={openDay}
            aria-label="Wybierz dzień"
          >
            <Calendar className="h-4 w-4 shrink-0" />
            <span className="flex-1 truncate text-left">{day ? dayLabel(day) : 'Dzień (opcjonalnie)'}</span>
            {day && !disabled && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setDay('')
                }}
                className="rounded-md p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                aria-label="Wyczyść dzień"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </button>
          {openDay && !disabled && availableDays.length && (
            <ul
              className="absolute z-10 mt-1.5 w-full max-h-48 overflow-auto rounded-xl border border-slate-200 bg-white shadow-xl py-1 dark:border-white/10 dark:bg-slate-800"
              role="listbox"
            >
              {availableDays.map((d) => (
                <li key={d} role="option" aria-selected={day === d}>
                  <button
                    type="button"
                    onClick={() => {
                      setDay(d)
                      setOpenDay(false)
                    }}
                    className={`flex w-full items-center gap-2 px-3 py-2 text-sm font-medium transition cursor-pointer ${
                      day === d
                        ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5'
                    }`}
                  >
                    <Calendar className="h-4 w-4 shrink-0" />
                    {dayLabel(d)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Podpowiedź / czyszczenie */}
      {hasFilter && !disabled && (
        <button
          type="button"
          onClick={() => {
            setMonth('')
            setDay('')
          }}
          className="btn-ghost px-3 py-2 text-sm text-rose-500 hover:bg-rose-50 active:scale-95 dark:hover:bg-rose-500/10"
        >
          Wyczyść filtr
        </button>
      )}
    </div>
  )
})