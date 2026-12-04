// ============================================================
// send-reminders — Edge Function wysyłająca powiadomienia Push.
//
// Wołana przez bazę:
//   pg_cron (co minutę) -> public.dispatch_due_push_schedules()
//   -> net.http_post -> ta funkcja
//
// Payload:
//   { schedules: [ { id, title, body, task_id, subscriptions: [PushSubscription] } ] }
//
// Po wysyłce oznacza `push_schedules.sent_at` (i zapisuje `timing`).
// Martwe subskrypcje (404/410) usuwa. `verify_jwt` musi być wyłączone
// (funkcja jest wołana przez bazę, bez JWT użytkownika).
//
// web-push przez esm.sh/web-push@4.0.0 (npm: spada w runtime Deno).
// ============================================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import * as webpush from 'https://esm.sh/web-push@4.0.0'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const publicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const privateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
const subject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@caleidoscope.local'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''

/**
 * Odczyt klucza z nowego słownika Supabase (SUPABASE_SECRET_KEYS).
 * W razie braku — fallback na legacy service_role.
 */
function readSecretKey(): string {
  try {
    const raw = Deno.env.get('SUPABASE_SECRET_KEYS')
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.default === 'string') return parsed.default
        const first = Object.values(parsed).find((v) => typeof v === 'string')
        if (typeof first === 'string') return first
      }
    }
  } catch {
    /* ignoruj — użyj fallbacku */
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SERVICE_ROLE_KEY') ?? ''
}

const SERVICE_ROLE_KEY = readSecretKey()

type PushSubscription = {
  endpoint?: string
  keys?: { p256dh?: string; auth?: string }
}

type SchedulePayload = {
  id?: string | null
  title?: string
  body?: string
  task_id?: string | null
  taskId?: string | null
  subscriptions?: PushSubscription[]
}

function adminClient() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return null
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const resp = (obj: unknown, status = 200) =>
    new Response(JSON.stringify(obj), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  try {
    const body = await req.json().catch(() => ({}))

    // Nowy format: { schedules: [...] }. Stary format (pojedyncze powiadomienie)
    // zostawiamy dla kompatybilności.
    const schedules: SchedulePayload[] = Array.isArray(body.schedules)
      ? body.schedules
      : Array.isArray(body.subscriptions)
        ? [
            {
              id: null,
              title: body.title ?? 'CaleidoScope',
              body: body.body ?? '',
              subscriptions: body.subscriptions,
            },
          ]
        : []

    try {
      webpush.setVapidDetails(subject, publicKey, privateKey)
    } catch (err) {
      return resp({ error: 'setVapidDetails', detail: String((err as Error)?.message || err) }, 500)
    }

    const db = adminClient()
    let totalSent = 0
    let totalFailed = 0
    const results: unknown[] = []

    for (const schedule of schedules) {
      const subs = Array.isArray(schedule?.subscriptions) ? schedule.subscriptions : []
      const taskId = schedule?.task_id ?? schedule?.taskId ?? null
      const payload = JSON.stringify({
        title: schedule?.title ?? 'CaleidoScope',
        body: schedule?.body ?? '',
        taskId,
      })

      let sent = 0
      let failed = 0
      const errors: string[] = []

      for (const sub of subs) {
        try {
          await webpush.sendNotification(sub as webpush.PushSubscription, payload, {
            TTL: 60,
            urgency: 'high',
          })
          sent++
        } catch (err) {
          const e = err as { statusCode?: number; body?: string; message?: string }
          failed++
          errors.push(`${e?.statusCode ?? '?'} ${e?.message ?? String(err)}`)

          // 404/410 = subskrypcja nieaktualna (apka odinstalowana / token wygasł).
          if ((e?.statusCode === 404 || e?.statusCode === 410) && sub?.endpoint && db) {
            await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
          }

          console.log(
            JSON.stringify({
              zdarzenie: 'wysylka_nieudana',
              harmonogram: schedule?.id ?? null,
              status: e?.statusCode ?? null,
              komunikat: e?.message ?? String(err),
              odpowiedz: e?.body ?? null,
            }),
          )
        }
      }

      totalSent += sent
      totalFailed += failed

      // Oznacz jako wysłane, gdy chociaż jedno poszło ALBO nie ma subskrypcji
      // (żeby dispatcher nie próbował w kółko). Gdy wszystkie próby zawiodły,
      // zostawiamy sent_at = null — dispatcher ponowi po 5 minutach.
      if (schedule?.id && db) {
        const shouldMarkSent = sent > 0 || subs.length === 0
        await db
          .from('push_schedules')
          .update({
            sent_at: shouldMarkSent ? new Date().toISOString() : null,
            timing: {
              wyslane: sent,
              nieudane: failed,
              subskrypcji: subs.length,
              bledy: errors.length ? errors : undefined,
              wykonano: new Date().toISOString(),
            },
          })
          .eq('id', schedule.id)
      }

      results.push({ id: schedule?.id ?? null, sent, failed })
    }

    return resp({ ok: true, sent: totalSent, failed: totalFailed, results })
  } catch (err) {
    console.error('send-reminders error:', err)
    return resp({ error: 'uncaught', detail: String((err as Error)?.message || err) }, 500)
  }
})
