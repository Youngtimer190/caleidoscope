// ============================================================
// send-reminders — Edge Function wysyłająca powiadomienia Push.
//
// Wołana przez bazę (public.run_reminders() -> net.http_post)
// co minutę przez pg_cron. Odbiera payload:
//   { title, body, subscriptions: [ PushSubscription, ... ] }
// Wysyła każde powiadomienie przez web-push (sygnatura VAPID).
// Dostęp anonymous (baza woła ją po HTTP bez autoryzacji).
//
// Uwaga: esm.sh/web-push@4.0.0 wystawia API 5.x:
//   setVapidDetails(subject, publicKey, privateKey)
//   sendNotification(sub, payload, options)
// ============================================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import * as webpush from 'https://esm.sh/web-push@4.0.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const publicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const privateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
const subject = 'mailto:admin@caleidoscope.local'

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
    const subscriptions = Array.isArray(body.subscriptions) ? body.subscriptions : []

    try {
      webpush.setVapidDetails(subject, publicKey, privateKey)
    } catch (err: any) {
      return resp({ error: 'setVapidDetails', detail: String(err?.message || err) }, 500)
    }

    if (subscriptions.length === 0) {
      return resp({ ok: true, sent: 0, failed: 0 })
    }

    const title = body.title ?? 'CaleidoScope'
    const pushPayload = JSON.stringify({ title, body: body.body ?? '' })

    let sent = 0
    let failed = 0
    let lastError = ''
    for (const sub of subscriptions) {
      try {
        await webpush.sendNotification(sub, pushPayload)
        sent++
      } catch (err: any) {
        lastError = `${err?.statusCode || ''} ${err?.message || err}`
        console.error('Push send failed (endpoint:', sub?.endpoint, '):', err.message)
        failed++
      }
    }

    return resp({ ok: true, sent, failed, lastError })
  } catch (err: any) {
    console.error('send-reminders error:', err)
    return resp({ error: 'uncaught', detail: String(err?.message || err) }, 500)
  }
})
