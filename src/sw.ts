/// <reference lib="webworker" />
// ============================================================
// CaleidoScope Service Worker  (v4)
// Precache + fallback SPA + Web Push (push / notificationclick).
// ============================================================

import { precacheAndRoute, createHandlerBoundToURL } from 'workbox-precaching'
import { registerRoute, NavigationRoute } from 'workbox-routing'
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
registerRoute(new NavigationRoute(fallbackHandler))

// 3) Publiczne obrazki z Supabase Storage — Cache First (stale, niezmienne).
registerRoute(
  ({ url }) =>
    url.origin === 'https://pcawveickeunombtjikm.supabase.co' &&
    (url.pathname.startsWith('/storage/v1/object/public/') ||
      url.pathname.startsWith('/storage/v1/render/image/public/')),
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

type PushPayload = {
  title?: string
  body?: string
  taskId?: string | null
  task_id?: string | null
}

function readPushPayload(event: PushEvent): PushPayload {
  if (!event.data) return {}
  try {
    const parsed = event.data.json()
    return parsed && typeof parsed === 'object' ? (parsed as PushPayload) : {}
  } catch {
    // Nie każdy push musi być JSON-em — pokaż przynajmniej surowy tekst.
    try {
      return { body: event.data.text() }
    } catch {
      return {}
    }
  }
}

self.addEventListener('push', (event) => {
  const data = readPushPayload(event)
  const title = data.title || 'CaleidoScope'
  const body = data.body || 'Masz nowe zadanie.'
  const taskId = data.taskId ?? data.task_id ?? null

  const actions: NotificationAction[] = []
  if (taskId) actions.push({ action: 'open', title: 'Otwórz' })
  actions.push({ action: 'close', title: 'Zamknij' })

  // showNotification jest metodą rejestracji SW, NIE zdarzenia push.
  // waitUntil jest wymagane, żeby SW nie został ubity przed wyświetleniem (iOS).
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      tag: taskId ? `task-${taskId}` : 'task-reminder',
      data: { taskId },
      actions,
    }),
  )
})

// Kliknięcie powiadomienia — otwórz zadanie (lub skup się na karcie).
self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  if (event.action === 'close') return

  const taskId = event.notification.data?.taskId || null
  const targetPath = taskId ? `/?task=${encodeURIComponent(taskId)}` : '/'

  event.waitUntil(
    (async () => {
      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })

      for (const client of clientsList) {
        let url: URL
        try {
          url = new URL(client.url)
        } catch {
          continue
        }
        if (url.origin !== self.location.origin) continue

        if (taskId) {
          if (url.searchParams.get('task') === taskId) {
            await client.focus()
            return
          }
        } else if (url.pathname === '/' || url.pathname === '/board') {
          await client.focus()
          return
        }
      }

      await self.clients.openWindow(targetPath)
    })(),
  )
})
