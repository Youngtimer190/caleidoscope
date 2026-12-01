/// <reference lib="webworker" />
// ============================================================
// CaleidoScope Service Worker  (v4)
// Precache + fallback SPA + Web Push (push / notificationclick).
// ============================================================

import { precacheAndRoute, createHandlerBoundToURL } from 'workbox-precaching'
import { registerRoute, NavigationRoute, setDefaultHandler } from 'workbox-routing'
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies'
import { skipWaiting, clientsClaim } from 'workbox-core'

skipWaiting()
clientsClaim()

// 1) Precache assets emitowane przez Vite (precache-manifest wstrzyknięty przez vite-plugin-pwa).
precacheAndRoute(self.__WB_MANIFEST)

// 2) SPA fallback — każde nieznane GET zwraca index.html (React Router history).
// UWAGA: używamy '/index.html', nie '/': createHandlerBoundToURL szuka URL w precache,
// a w manifestzie jest wpis 'index.html' (nie root '/'), więc '/' rzuca non-precached-url
// już przy ewaluacji skryptu SW -> cała rejestracja SW spada.
const fallbackHandler = createHandlerBoundToURL('/index.html')
registerRoute(new NavigationRoute(fallbackHandler, { allowlist: [/^\/$/] }))

// 3) Obrazki z Supabase — Cache First (stale, niezmienne).
registerRoute(
  ({ url }) => url.origin === 'https://pcawveickeunombtjikm.supabase.co' && url.pathname.startsWith('/storage/v1/image'),
  new CacheFirst({ cacheName: 'images', plugins: [] }),
)

// 4) API Supabase — Stale While Revalidate (dane zawsze świeże, offline = ostatni cache).
registerRoute(
  ({ url }) => url.origin === 'https://pcawveickeunombtjikm.supabase.co' && url.pathname.startsWith('/v1/'),
  new StaleWhileRevalidate({ cacheName: 'supabase-api' }),
)

// ============================================================
// 5) Web Push — powiadomienia push (działają z zablokowanym ekranem)
// ============================================================

// Type guards (SW nie jest TS-compiled przez tsc; czysta walidacja w czasie run-time).
function isPushEvent(event: PushEvent): event is PushEvent {
  return typeof event.showNotification === 'function'
}

self.addEventListener('push', (event) => {
  if (!isPushEvent(event)) return

  let data: { title?: string; body?: string; taskId?: string } = {}
  try {
    data = event.json() ?? {}
  } catch {
    data = {}
  }

  const title = data.title || 'CaleidoScope'
  const body = data.body || 'Masz nowe zadanie.'
  const taskId = data.taskId

  const actions: NotificationAction[] = []
  if (taskId) {
    actions.push({ action: 'open', title: 'Otwórz' })
  }
  actions.push({ action: 'close', title: 'Zamknij' })

  event.showNotification(title, {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-64x64.png',
    tag: `task-${taskId ?? 'reminder'}`,
    actions,
  })
})

// Kliknięcie powiadomienia — otwórz zadanie (lub skup się na karcie).
self.addEventListener('notificationclick', (event) => {
  const action = event.action
  const tag = event.notification.tag || ''
  const taskId = tag.startsWith('task-') ? tag.slice('task-'.length) : null

  if (action === 'close') {
    event.notification.close()
    return
  }

  if (taskId) {
    // Otwórz konkretne zadanie (lub skup się na nim, jeśli już otwarte).
    event.waitUntil(
      (async () => {
        const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        for (const client of clientsList) {
          if (client.url.includes(`/task/${taskId}`)) {
            void client.focus()
            return
          }
        }
        const url = new URL(`/task/${taskId}`, self.location.origin)
        void self.clients.openWindow(url.toString())
      })(),
    )
  } else {
    // Powiadomienie bez zadania — skup się na głównej karcie.
    event.waitUntil(
      (async () => {
        const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        for (const client of clientsList) {
          if (client.url === self.location.href) {
            void client.focus()
            return
          }
        }
        void self.clients.openWindow('/')
      })(),
    )
  }
})
