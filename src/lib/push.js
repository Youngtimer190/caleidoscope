// ============================================================
// push.js — subskrypcja Web Push + planowanie przypomnień.
//
// Model FitPlanner — brak pg_cron / triggera / net.http_post.
// Scheduling żyje w jednej funkcji: `task-reminder`.
//
// - subscribe()       : zasubscribuje do PushManager i zapisuje w bazie
// - unsubscribe()     : usuwa subskrypcję z bazy i z przeglądarki
// - scheduleReminder() : planuje powiadomienie (Edge Function → waitUntil)
// - cancelReminder()   : anuluje zaplanowane powiadomienie
// - registerSubscription(): odświeża subskrypcję przed każdym schedule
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

/** Najdłuższy czas, na który planujemy powiadomienie (16 min). */
export const MAX_PUSH_DELAY_MS = 16 * 60_000

/** 'ios' | 'android' | 'web' */
export function detectPlatform() {
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return 'ios'
  }
  if (/Android/.test(ua)) return 'android'
  return 'web'
}

export async function isPushSupported() {
  return !!(navigator.pushManager && 'subscribe' in navigator.pushManager)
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

/** Aktywna subskrypcja w przeglądarce (null jeśli brak) */
export async function getActiveSubscription() {
  try {
    return await navigator.pushManager.getSubscription()
  } catch {
    return null
  }
}

/** Zapisana subskrypcja w bazie (lub null) */
export async function getStoredSubscription() {
  const { data } = await supabase.from('push_subscriptions').select('id, platform').maybeSingle()
  return data ?? null
}

export async function isSubscribed() {
  return !!(await getStoredSubscription())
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

async function saveSubscription(sub) {
  const { data: session } = await supabase.auth.getSession()
  const userId = session?.session?.user?.id
  if (!userId) throw new Error('Brak zalogowanego użytkownika')
  const json = typeof sub.toJSON === 'function' ? sub.toJSON() : JSON.parse(JSON.stringify(sub))
  // user_id NIE podajemy — trigger bazy (set_push_sub_user_id) nadaje go z auth.uid().
  // To eliminuje błędy RLS „row violates row-level security".
  const { error } = await supabase.from('push_subscriptions').insert({
    subscription: json,
    platform: detectPlatform(),
  })
  if (error) throw error
  return json
}

/**
 * Prosi o zgodę na powiadomienia — wywołuje NATYWNY DIALOG iOS.
 *
 * Kluczowe: na iOS Safari ta funkcja MUSI zostać wywołana:
 * 1. Z gestu użytkownika (kliknięcie przycisku)
 * 2. Gdy aplikacja działa w trybie standalone (z ikony)
 *
 * FitPlanner model — oddzielna funkcja, wywoływana PRZED pm.subscribe().
 */
export async function requestPushPermission() {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'

  // Na iOS Safari dialog pojawi się TYLKO gdy aplikacja jest standalone.
  // Jeśli nie standalone — zwracamy 'unsupported' i informujemy użytkownika.
  if (!isStandalone()) return 'unsupported'

  try {
    return await Notification.requestPermission()
  } catch {
    return 'denied'
  }
}

export async function subscribe() {
  const dbg = (...a) => console.log('[push] ...', ...a)
  dbg('start; isSecureContext:', isSecureContext)

  if (!isSecureContext) {
    throw new Error('Push wymaga HTTPS. Otwórz aplikację przez https:// (PWA z ikony).')
  }

  if (!VAPID_PUBLIC_KEY) throw new Error('Brak klucza VAPID (VITE_VAPID_PUBLIC_KEY)')

  // Rejestracja SW — na iOS Safari pushManager pojawia się TYLKO po rejestracji SW.
  // KLUCZOWE: używamy `reg.pushManager` (z obiektu rejestracji), nie `navigator.pushManager`
  // (na iOS navigator.pushManager bywa niedostępny, ale reg.pushManager działa).
  let reg = null
  if (navigator.serviceWorker) {
    dbg('SW controller:', navigator.serviceWorker.controller ? 'kontroluje' : 'bez kontrolera')
    try {
      reg = await withTimeout(
        (async () => {
          const existing = await navigator.serviceWorker.getRegistration('/')
          return existing || await navigator.serviceWorker.register('/sw.js', { scope: '/' })
        })(),
        15000,
        'Rejestracja Service Workera się nie udała. Odśwież stronę i spróbuj ponownie.',
      )
      dbg('SW registered OK, scope:', reg?.scope)
    } catch {
      /* SW niedostępny — próbuj dalej */
    }
  }

  // Sprawdź reg.pushManager PO rejestracji SW (na iOS dostępny dopiero później)
  const pm = reg?.pushManager || navigator.pushManager
  if (!pm || !('subscribe' in pm)) {
    dbg('pushManager STILL unavailable after SW register')
    throw new Error('Push nie jest wspierany w tej przeglądarce. Upewnij się, że aplikacja jest zainstalowana z ikony (standalone).')
  }
  dbg('pushManager available from reg.pushManager')

  let existing = null
  try {
    existing = await pm.getSubscription()
  } catch (e) {
    dbg('getSubscription error:', e?.message || e)
  }
  dbg('getSubscription:', existing ? 'już jest sub' : 'brak')
  if (existing) return saveSubscription(existing)

  /* ── pm.subscribe() ────────────────────────────────────────────────────
     Zgoda na powiadomienia MUSI być uzyskana PRZED wywołaniem subscribe()
     (z gestu użytkownika, w trybie standalone). Wykonuje to caller
     (TaskModal / PushSettingsModal) przez requestPushPermission(). */
  const sub = await withTimeout(
    pm.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID_KEY_ARRAY }),
    30000,
    'Nie otrzymałem zgody na powiadomienia. Zaakceptuj dialog z ikoną powiadomień w przeglądarce, potem kliknij „Włącz" ponownie.',
  )
  if (!sub) throw new Error('Nie otrzymałem subskrypcji push. Zaakceptuj dialog i spróbuj ponownie.')
  dbg('subscribe OK')
  return saveSubscription(sub)
}

export async function unsubscribe() {
  const sub = await getActiveSubscription()
  if (sub) {
    try {
      await sub.unsubscribe()
    } catch {
      /* ignorer */
    }
  }
  const stored = await getStoredSubscription()
  if (stored) {
    const { error } = await supabase.from('push_subscriptions').delete().eq('id', stored.id)
    if (error) throw error
  }
}

/* ── Planowanie i anulowanie przypomnień ─────────────────────────────────── */

/**
 * Odświeża subskrypcję push w bazie (upsert po endpoint).
 *
 * Wywołujemy to **przed każdym planowaniem**, bo subskrypcja może wygasnąć
 * (przeinstalowanie PWA, wyczyszczenie danych, wygasanie tokenów APNs/FCM).
 * Timeout chroni przed utknięciem planowania.
 */
export async function registerSubscription(timeoutMs = 3000) {
  const wynik = await withTimeout(
    (async () => {
      const sub = await getActiveSubscription()
      if (!sub) return false

      const json = sub.toJSON()
      if (!json.endpoint || !json.keys?.auth || !json.keys?.p256dh) return false

      const { error } = await supabase.functions.invoke('task-reminder', {
        body: {
          action: 'subscribe',
          subscription: {
            endpoint: json.endpoint,
            keys: { auth: json.keys.auth, p256dh: json.keys.p256dh },
          },
          platform: detectPlatform(),
        },
      })

      return !error
    })(),
    timeoutMs,
  )

  return wynik === true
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
 * @returns {Promise<{ ok: boolean; id?: string; powod?: string }>}
 */
export async function scheduleReminder(endsAt) {
  if (!endsAt || typeof endsAt !== 'number') {
    return { ok: false, powod: PUSH_RESULT.invalidTime }
  }

  const delay = endsAt - Date.now()
  if (delay <= 0) return { ok: false, powod: PUSH_RESULT.tooLate }
  if (delay > MAX_PUSH_DELAY_MS) return { ok: false, powod: PUSH_RESULT.tooLate }

  try {
    const { data, error } = await supabase.functions.invoke('task-reminder', {
      body: {
        action: 'schedule',
        endsAt,
        title: 'CaleidoScope',
        body: 'Nadszedł czas na zadanie!',
      },
    })

    if (error) return { ok: false, powod: PUSH_RESULT.serverError }

    const id = data?.id
    if (typeof id !== 'string') return { ok: false, powod: PUSH_RESULT.serverError }

    return { ok: true, id }
  } catch {
    return { ok: false, powod: PUSH_RESULT.serverError }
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
    /* anulowanie best-effort — jeśli się nie uda, powiadomienie i tak dotrze,
       ale to tylko dokładność, nie awaria */
  }
}
