// ---- Daty (bez zależności, natywny Date) ----

/** Dziś jako YYYY-MM-DD (lokalnie) */
export function todayISO() {
  return toISO(new Date())
}

export function toISO(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Dziś ± n dni jako YYYY-MM-DD */
export function addDays(n) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return toISO(d)
}

export function isToday(iso) {
  return iso === todayISO()
}

export function isOverdue(iso) {
  if (!iso) return false
  return iso < todayISO()
}

/** Polskie, ludzkie etykiety dat */
export function formatDate(iso, { withYear = false } = {}) {
  if (!iso) return ''
  const today = todayISO()
  if (iso === today) return 'dzisiaj'
  if (iso === addDays(-1)) return 'wczoraj'
  if (iso === addDays(1)) return 'jutro'
  const d = new Date(`${iso}T00:00:00`)
  const fullYear = withYear || d.getFullYear() !== new Date().getFullYear()
  return d.toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'short',
    ...(fullYear ? { year: 'numeric' } : {}),
  })
}

/** Formatowanie zakresu dat: "15–18 sie" lub "15 sie" jeśli start=end */
export function formatDateRange(start, end, { withYear = false } = {}) {
  if (!start) return ''
  if (!end || start === end) return formatDate(start, { withYear })
  const dStart = new Date(`${start}T00:00:00`)
  const dEnd = new Date(`${end}T00:00:00`)
  const sameMonth = dStart.getMonth() === dEnd.getMonth() && dStart.getFullYear() === dEnd.getFullYear()
  const fullYear = withYear || dEnd.getFullYear() !== new Date().getFullYear()
  const startStr = dStart.toLocaleDateString('pl-PL', { day: 'numeric', month: sameMonth ? 'short' : 'short', ...(fullYear ? { year: 'numeric' } : {}) })
  const endStr = dEnd.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', ...(fullYear ? { year: 'numeric' } : {}) })
  return `${startStr}–${endStr}`
}

/** Czy zakres dat zawiera dzisiaj (start <= today <= end) */
export function isTodayRange(start, end) {
  if (!start) return false
  const today = todayISO()
  return start <= today && (end ? today <= end : today === start)
}

/** Czy zakres dat jest przeterminowany (end < today) */
export function isOverdueRange(start, end) {
  if (!start) return false
  const today = todayISO()
  const checkEnd = end || start
  return checkEnd < today
}

export function fullDateLabel(iso) {
  if (!iso) return ''
  return new Date(`${iso}T00:00:00`).toLocaleDateString('pl-PL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

// ---- Inne ----

/** Bardzo proste inicjały z imienia i nazwiska */
export function initials(name) {
  if (!name) return '?'
  return name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

const AVATAR_COLORS = [
  'bg-navy-500',
  'bg-rose-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-sky-500',
  'bg-navy-600',
  'bg-teal-500',
  'bg-orange-500',
]

/** Prosta wyszukiwarka: tytuł, opis, tagi */
export function matchesSearch(task, query) {
  const q = (query || '').trim().toLowerCase()
  if (!q) return true
  const hay = `${task.title} ${task.description || ''} ${(task.assignee || '')} ${(task.tags || []).join(' ')}`.toLowerCase()
  return q.split(/\s+/).every((word) => hay.includes(word))
}

export function avatarColor(seed) {
  let n = 0
  for (let i = 0; i < String(seed).length; i++) n += String(seed).charCodeAt(i)
  return AVATAR_COLORS[n % AVATAR_COLORS.length]
}