// ============================================================
// push.js — subskrypcja Web Push + planowanie przypomnień.
//
// Scheduling: klient zapisuje harmonogram przez Edge Function
// `task-reminder` (action: 'schedule'), a wysyłką zajmuje się
// dispatcher w bazie (pg_cron -> dispatch_due_push_schedules ->
// Edge Function `send-reminders`). Dzięki temu przypomnienie
// dotrze nawet gdy aplikacja jest zamknięta, a klient nie musi
// trzymać długiego łańcucha wywołań.
//
// - subscribe()             : subskrybuje PushManager i zapisuje w bazie
// - unsubscribe()           : usuwa subskrypcję z bazy i przeglądarki
// - scheduleReminder()      : planuje powiadomienie na czas `endsAt`
// - cancelReminder()        : anuluje pojedynczy harmonogram
// - cancelRemindersForTask(): anuluje wszystkie harmonogramy zadania
// - registerSubscription()  : odświeża subskrypcję przed planowaniem
// ============================================================

import { supabase } from './supabase'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY

/** Konwertuje base64url VAPID do Uint8Array (wymagane przez pushManager.subscribe). */
function vapidToArray() {
  const b64url = VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/')
  const padded = b64url.padEnd(Math.ceil(b64url.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

const VAPID_KEY_ARRAY = VAPID_PUBLIC_KEY ? vapidToArray() : null

/** Najdłuższy czas, na który planujemy powiadomienie (1 rok). */
export const MAX_PUSH_DELAY_MS = 366 * 24 * 60 * 60_000

/** 'ios' | 'android' | 'web' */
export function detectPlatform() {
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return 'ios'
  }
  if (/Android/.test(ua)) return 'android'
  return 'web'
}

/**
 * Czy przeglądarka wspiera Web Push.
 *
 * UWAGA: nie ma czegoś takiego jak `navigator.pushManager` — PushManager
 * wisi na rejestracji Service Workera (`reg.pushManager`). Sprawdzamy
 * więc same interfejsy, a nie zmyśloną właściwość.
 */
export async function isPushSupported() {
  if (typeof window === 'undefined') return false
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** Czy aplikacja działa w trybie standalone (PWA z ikony)? */
export function isStandalone() {
  if (typeof window === 'undefined') return false
  const nav = /** @type {Navigator & { standalone?: boolean }} */ (navigator)
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  )
}

/** Rejestracja Service Workera (istniejąca albo nowa). */
async function getRegistration() {
  if (!('serviceWorker' in navigator)) return null
  // W dev vite zwraca dla /sw.js index.html (text/html) — rejestracja zawsze
  // się nie powiedzie i zaśmieja konsolę. Prawdziwy sw.js powstaje w buildzie.
  if (import.meta.env.DEV) return null
  try {
    const existing = await navigator.serviceWorker.getRegistration('/')
    if (existing) return existing
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  } catch {
    return null
  }
}

/** Aktywna subskrypcja w przeglądarce (null jeśli brak) */
export async function getActiveSubscription() {
  try {
    const reg = await getRegistration()
    if (!reg?.pushManager) return null
    return await reg.pushManager.getSubscription()
  } catch {
    return null
  }
}

/** Zapisana subskrypcja w bazie (lub null). Obsługuje wiele urządzeń. */
export async function getStoredSubscription() {
  const { data, error } = await supabase
    .from('push_subscriptions')
    .select('id, platform, endpoint')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) return null
  return data ?? null
}

export async function isSubscribed() {
  const [browserSub, stored] = await Promise.all([getActiveSubscription(), getStoredSubscription()])
  return !!(browserSub && stored)
}

/**
 * Opóźnia odrzucenie promise po czasie ms. Zapobiega „utknięciu".
 */
function withTimeout(promise, ms, message) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/** Zapisuje subskrypcję przez Edge Function (service_role po stronie serwera). */
async function saveSubscription(sub) {
  const json = typeof sub.toJSON === 'function' ? sub.toJSON() : JSON.parse(JSON.stringify(sub))
  if (!json?.endpoint || !json?.keys?.auth || !json?.keys?.p256dh) {
    throw new Error('Nieprawidłowa subskrypcja push.')
  }

  const { data, error } = await supabase.functions.invoke('task-reminder', {
    body: {
      action: 'subscribe',
      subscription: {
        endpoint: json.endpoint,
        keys: { auth: json.keys.auth, p256dh: json.keys.p256dh },
      },
      platform: detectPlatform(),
    },
  })

  if (error) {
    let message = 'Nie udało się zapisać subskrypcji push.'
    try {
      const ctx = await error.context?.json?.()
      if (ctx?.error) message = ctx.error
    } catch {
      /* ignoruj */
    }
    throw new Error(message)
  }
  if (data?.error) throw new Error(data.error)
  return json
}

/**
 * Prosi o zgodę na powiadomienia.
 *
 * Na iOS Safari natywny dialog pojawia się TYLKO w trybie standalone
 * (PWA dodana do ekranu głównego). Na desktopie/Androidzie push działa
 * również w zwykłej karcie, więc nie blokujemy tego bez potrzeby.
 */
export async function requestPushPermission() {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'

  if (detectPlatform() === 'ios' && !isStandalone()) return 'unsupported'

  try {
    return await Notification.requestPermission()
  } catch {
    return 'denied'
  }
}

export async function subscribe() {
  if (!isSecureContext) {
    throw new Error('Push wymaga HTTPS. Otwórz aplikację przez https:// (PWA z ikony).')
  }
  if (!VAPID_PUBLIC_KEY) throw new Error('Brak klucza VAPID (VITE_VAPID_PUBLIC_KEY)')
  if (!(await isPushSupported())) {
    throw new Error('Push nie jest wspierany w tej przeglądarce.')
  }

  const reg = await withTimeout(
    getRegistration(),
    15000,
    'Rejestracja Service Workera się nie udała. Odśwież stronę i spróbuj ponownie.',
  )
  if (!reg?.pushManager || !('subscribe' in reg.pushManager)) {
    throw new Error(
      'Push nie jest dostępny. Na iPhone dodaj aplikację do ekranu głównego i otwórz ją z ikony.',
    )
  }

  let existing = null
  try {
    existing = await reg.pushManager.getSubscription()
  } catch {
    /* brak subskrypcji */
  }

  // Subskrypcja utworzona ze starym kluczem VAPID nie zadziała z nowym
  // kluczem prywatnym (Apple/Google zwracają 403). Wymuś odnowienie.
  if (existing) {
    const usedKey = existing.options?.applicationServerKey
    const used = usedKey ? new Uint8Array(usedKey) : null
    const sameKey =
      !!used &&
      !!VAPID_KEY_ARRAY &&
      used.length === VAPID_KEY_ARRAY.length &&
      used.every((b, i) => b === VAPID_KEY_ARRAY[i])

    if (sameKey) return saveSubscription(existing)

    try {
      await existing.unsubscribe()
    } catch {
      /* i tak spróbujemy utworzyć nową */
    }
  }

  const sub = await withTimeout(
    reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID_KEY_ARRAY }),
    30000,
    'Nie otrzymałem zgody na powiadomienia. Zaakceptuj dialog z ikoną powiadomień i kliknij „Włącz” ponownie.',
  )
  if (!sub) throw new Error('Nie otrzymałem subskrypcji push. Zaakceptuj dialog i spróbuj ponownie.')

  return saveSubscription(sub)
}

export async function unsubscribe() {
  const sub = await getActiveSubscription()
  let endpoint = null

  if (sub) {
    try {
      const json = sub.toJSON()
      endpoint = json?.endpoint ?? null
      await sub.unsubscribe()
    } catch {
      /* ignoruj */
    }
  }

  if (endpoint) {
    const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint)
    if (error) throw error
    return
  }

  const stored = await getStoredSubscription()
  if (stored) {
    const { error } = await supabase.from('push_subscriptions').delete().eq('id', stored.id)
    if (error) throw error
  }
}

/* ── Planowanie i anulowanie przypomnień ─────────────────────────────────── */

/**
 * Odświeża subskrypcję push w bazie.
 *
 * Wywołujemy to **przed każdym planowaniem**, bo subskrypcja może wygasnąć
 * (przeinstalowanie PWA, wyczyszczenie danych, wygasanie tokenów APNs/FCM).
 */
export async function registerSubscription(timeoutMs = 5000) {
  try {
    const wynik = await withTimeout(
      (async () => {
        // subscribe() ponownie użyje aktualnej subskrypcji, a jeśli powstała
        // ze starym kluczem VAPID — odnowi ją i zapisze w bazie.
        await subscribe()
        return true
      })(),
      timeoutMs,
    )
    return wynik === true
  } catch {
    return false
  }
}

/** Wynik planowania powiadomienia */
export const PUSH_RESULT = /** @type {const} */ ({
  ok: 'ok',
  noSub: 'brak-subskrypcji',
  serverError: 'blad-serwera',
  invalidTime: 'nieprawidlowy-czas',
  tooLate: 'zbyt-pozno',
})
export const PUSH_RESULT_KEYS = Object.values(PUSH_RESULT)

/**
 * Planuje powiadomienie systemowe na czas `endsAt`.
 *
 * @param {number} endsAt - timestamp (ms) gdy powiadomienie ma zostać wysłane
 * @param {string | null} [taskId] - id zadania (do kliknięcia w powiadomienie)
 * @param {{ title?: string, body?: string }} [message] - treść powiadomienia (tytuł/opis zadania)
 * @returns {Promise<{ ok: boolean; id?: string; powod?: string; message?: string }>}
 */
export async function scheduleReminder(endsAt, taskId = null, message = {}) {
  if (!endsAt || typeof endsAt !== 'number') {
    return { ok: false, powod: PUSH_RESULT.invalidTime }
  }

  const delay = endsAt - Date.now()
  if (delay <= 0) return { ok: false, powod: PUSH_RESULT.tooLate }
  if (delay > MAX_PUSH_DELAY_MS) {
    return {
      ok: false,
      powod: PUSH_RESULT.tooLate,
      message: 'Przypomnienie można ustawić maksymalnie rok wcześniej.',
    }
  }

  const title = String(message.title ?? '').trim().slice(0, 120) || 'CaleidoScope'
  const body =
    String(message.body ?? '').trim().slice(0, 240) || 'Przypomnienie o zadaniu'

  try {
    const { data, error } = await supabase.functions.invoke('task-reminder', {
      body: {
        action: 'schedule',
        endsAt,
        title,
        body,
        taskId: taskId || null,
      },
    })

    if (error) {
      let message = 'Nie udało się zaplanować powiadomienia.'
      try {
        const ctx = await error.context?.json?.()
        if (ctx?.error) message = ctx.error
      } catch {
        /* ignoruj */
      }
      return { ok: false, powod: PUSH_RESULT.serverError, message }
    }
    if (data?.error) {
      return { ok: false, powod: PUSH_RESULT.serverError, message: data.error }
    }

    const id = data?.id
    if (typeof id !== 'string') return { ok: false, powod: PUSH_RESULT.serverError }

    return { ok: true, id }
  } catch (e) {
    return { ok: false, powod: PUSH_RESULT.serverError, message: e?.message }
  }
}

/**
 * Anuluje zaplanowane powiadomienie.
 *
 * @param {string} id - identyfikator harmonogramu z `scheduleReminder`
 * @param {string} [powod='uzytkownik'] - powód: uzytkownik | zakonczona | zastapienie | nieaktualny
 */
export async function cancelReminder(id, powod = 'uzytkownik') {
  if (!id || typeof id !== 'string') return

  try {
    await supabase.functions.invoke('task-reminder', {
      body: { action: 'cancel', id, powod },
    })
  } catch {
    /* anulowanie best-effort */
  }
}

/**
 * Anuluje wszystkie aktywne harmonogramy danego zadania.
 * Działa również po przeładowaniu aplikacji (nie polega na `_scheduleId` w pamięci).
 */
export async function cancelRemindersForTask(taskId, powod = 'zakonczona') {
  if (!taskId || typeof taskId !== 'string') return

  // Nowe zadania noszą optymistyczne ID w formes "t-...", a kolumna task_id
  // w push_schedules jest typu UUID — zapytanie z takowym ID kończyło się
  // 500 na serwerze (invalid input syntax for type uuid). Świeżo utworzone
  // zadanie nie ma jeszcze żadnych harmonogramów, więc pomijamy wywołanie.
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!UUID_RE.test(taskId)) return

  try {
    await supabase.functions.invoke('task-reminder', {
      body: { action: 'cancel', taskId, powod },
    })
  } catch {
    /* anulowanie best-effort */
  }
}
