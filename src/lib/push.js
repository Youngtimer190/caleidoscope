// ============================================================
// push.js — subskrypcja Web Push (PushManager) + zapis w bazie.
//
// - subscribe()   : zasubscribuje do pushManager i zapisuje obiekt
//                   PushSubscription w public.push_subscriptions.
// - unsubscribe() : usuwa subskrypcję z bazy i z przeglądarce.
// - isSubscribed() : czy użytkownik ma zapisaną subskrypcję.
//
// Klucz VAPID (publiczny, bezpieczny do udostępnienia) jest ten sam,
// którego używa Edge Function send-reminders do sygnatury pushi.
// ============================================================

import { supabase } from './supabase'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY

/** 'ios' | 'android' | 'web' — przydatne do statystyk / specyficznego UX */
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
 * Opóźnia odrzucenie promise po czasie ms. Zapobiega „utknięciu” (np. gdy użytkownik
 * nie odpowie na native’owy dialog ze zgodą na powiadomienia).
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
  const { error } = await supabase.from('push_subscriptions').insert({
    user_id: userId,
    subscription: json,
    platform: detectPlatform(),
  })
  if (error) throw error
  return json
}

export async function subscribe() {
  const pm = navigator.pushManager
  const dbg = (...a) => console.log('[push] ...', ...a)
  dbg('start; pushManager present:', !!pm, 'isSecureContext:', isSecureContext)
  if (!pm || !('subscribe' in pm)) throw new Error('Push nie jest wspierany w tej przeglądarce')
  if (!VAPID_PUBLIC_KEY) throw new Error('Brak klucza VAPID (VITE_VAPID_PUBLIC_KEY)')

  const existing = await pm.getSubscription()
  dbg('getSubscription:', existing ? 'już jest sub (id=' + existing.subscriptionId.slice(0, 8) + ')' : 'brak')
  if (existing) return saveSubscription(existing)

  // pushManager.subscribe() wymaga zarejestrowanego SW z nasłuchiwaczem „push”.
  // Rejestracja (registerType: 'autoUpdate') jest asynchroniczna — poczekaj,
  // aż SW dokończy rejestrację, aby uniknąć wyścigu na pierwszej wizyte.
  if (navigator.serviceWorker) {
    dbg('SW controller:', navigator.serviceWorker.controller ? 'kontroluje' : 'bez kontrolera', 'ready...')
    try {
      await withTimeout(
        navigator.serviceWorker.ready,
        15000,
        'Rejestracja Service Workera się nie udała. Odśwież stronę i spróbuj ponownie.',
      )
      dbg('SW ready OK')
    } catch {
      /* SW niedostępny — próbuj dalej */
    }
  }

  // subscribe() wywołuje native’owy dialog ze zgodą na powiadomienia — jeśli użytkownik
  // nie odpowie, przeglądarka go nie zamyka. Timeout + jasny komunikat zamiast utknięcia.
  dbg('wywołuję pm.subscribe() — powinien pojawi się dialog zgody')
  const sub = await withTimeout(
    pm.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID_PUBLIC_KEY }),
    30000,
    'Nie otrzymałem zgody na powiadomienia. Zaakceptuj dialog z ikoną powiadomień w przeglądarce, potem kliknij „Włącz” ponownie.',
  )
  dbg('subscribe OK, subscriptionId:', sub.subscriptionId.slice(0, 8))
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
