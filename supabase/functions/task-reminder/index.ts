// ============================================================
// task-reminder — Edge Function: subskrypcje + planowanie przypomnień.
//
// Wysyłką zajmuje się dispatcher w bazie:
//   pg_cron (co minutę) -> public.dispatch_due_push_schedules()
//   -> net.http_post -> Edge Function `send-reminders` -> web-push
//
// Ta funkcja NIE czeka na koniec przypomnienia (żadnego łańcucha
// `waitUntil` + hopów). Dzięki temu:
//   • działa dla przypomnień oddalonych o dowolną liczbę godzin/dni,
//   • nie zużywa invocationów na bezczynne spanie,
//   • przeżywa restart/redeploy funkcji.
//
// Akcje:
//   • subscribe — upsert subskrypcji push (idempotent)
//   • status    — diagnostyka dla UI
//   • schedule  — insert do push_schedules (dispatcher wyśle o czasie)
//   • cancel    — anulowanie po `id` lub po `taskId`
//
// Sekrety: używamy WBUDOWANYCH SUPABASE_URL / SUPABASE_ANON_KEY /
// SUPABASE_SERVICE_ROLE_KEY (nie własnych, które mogą być nieaktualne).
// ============================================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''

/**
 * Odczyt klucza z nowego słownika Supabase (SUPABASE_SECRET_KEYS /
 * SUPABASE_PUBLISHABLE_KEYS). W razie braku — fallback na legacy.
 * Dzięki temu funkcja działa zarówno przed, jak i po wyłączeniu
 * legacy anon/service_role keys.
 */
function readApiKey(jsonVar: string, legacyVar: string, fallbackVar: string): string {
  try {
    const raw = Deno.env.get(jsonVar)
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
  return Deno.env.get(legacyVar) ?? Deno.env.get(fallbackVar) ?? ''
}

const SERVICE_ROLE_KEY = readApiKey(
  'SUPABASE_SECRET_KEYS',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SERVICE_ROLE_KEY',
)
const ANON_KEY = readApiKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY', 'ANON_KEY')

/** Ile aktywnych harmonogramów trzymamy dla jednego użytkownika. */
const MAX_SCHEDULES_PER_USER = 20

/** Maksymalny horyzont planowania (1 rok). */
const MAX_SCHEDULE_AHEAD_MS = 366 * 24 * 60 * 60 * 1000

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

/** Klient z kluczem service_role — omija RLS (działa po stronie serwera). */
function adminClient() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return null
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } })
}

/** Sprawdza JWT z nagłówka Authorization i zwraca id użytkownika. */
async function resolveUser(req: Request): Promise<string | null> {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return null
  if (!SUPABASE_URL || !ANON_KEY) return null

  const client = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } })
  const { data, error } = await client.auth.getUser(authHeader.replace('Bearer ', ''))
  if (error || !data.user) return null
  return data.user.id
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return json(
      { error: 'Brak kluczy VAPID — ustaw VAPID_PUBLIC_KEY i VAPID_PRIVATE_KEY jako sekrety.' },
      500,
    )
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Nieprawidłowe dane.' }, 400)
  }

  const action = String(body.action ?? '')

  const admin = adminClient()
  if (!admin) return json({ error: 'Brak konfiguracji Supabase.' }, 500)

  const userId = await resolveUser(req)
  if (!userId) return json({ error: 'Brak autoryzacji.' }, 401)

  /* ── 1. Zapisanie subskrypcji ──────────────────────────────────────────── */
  if (action === 'subscribe') {
    const sub = body.subscription as
      | { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
      | undefined

    if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      return json({ error: 'Nieprawidłowa subskrypcja.' }, 400)
    }

    const { error } = await admin.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint: sub.endpoint,
        subscription: sub,
        platform: body.platform ?? null,
        last_used_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' },
    )

    if (error) return json({ error: error.message }, 500)
    return json({ ok: true })
  }

  /* ── 2. Status subskrypcji (diagnostyka dla aplikacji) ─────────────────── */
  if (action === 'status') {
    const { data: subs, count, error } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, last_used_at', { count: 'exact' })
      .eq('user_id', userId)

    if (error) return json({ error: error.message }, 500)

    const { count: upcoming } = await admin
      .from('push_schedules')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('cancelled', false)
      .is('sent_at', null)

    const lista = (subs ?? []) as Array<{ id: string; endpoint: string; last_used_at: string }>
    return json({
      ok: true,
      subskrypcji: count ?? lista.length,
      ostatnia: lista[0]?.last_used_at ?? null,
      zaplanowanych: upcoming ?? 0,
    })
  }

  /* ── 3. Anulowanie harmonogramu (po id lub po taskId) ──────────────────── */
  if (action === 'cancel') {
    const id = body.id ? String(body.id) : ''
    const taskId = body.taskId ? String(body.taskId) : ''
    const powod = String(body.powod ?? 'nieokreslony')

    if (!id && !taskId) return json({ error: 'Brak identyfikatora.' }, 400)

    let query = admin
      .from('push_schedules')
      .update({ cancelled: true }, { count: 'exact' })
      .eq('user_id', userId)
      .eq('cancelled', false)

    query = id ? query.eq('id', id) : query.eq('task_id', taskId)

    const { error, count } = await query
    if (error) return json({ error: error.message }, 500)

    console.log(
      JSON.stringify({
        zdarzenie: 'anulowanie',
        powod,
        id: id || null,
        task_id: taskId || null,
        ile: count ?? null,
      }),
    )

    return json({ ok: true, anulowane: count ?? 0 })
  }

  /* ── 4. Planowanie powiadomienia ───────────────────────────────────────── */
  if (action === 'schedule') {
    const endsAt = Number(body.endsAt)
    const delay = endsAt - Date.now()

    if (!Number.isFinite(endsAt) || delay <= 0) {
      return json({ error: 'Nieprawidłowy czas zakończenia.' }, 400)
    }
    if (delay > MAX_SCHEDULE_AHEAD_MS) {
      return json({ error: 'Przypomnienie można ustawić maksymalnie rok wcześniej.' }, 400)
    }

    const title = String(body.title ?? 'CaleidoScope')
    const text = String(body.body ?? '')
    const rawTaskId = typeof body.taskId === 'string' ? body.taskId : ''
    const taskId = UUID_RE.test(rawTaskId) ? rawTaskId : null

    // Bez subskrypcji nie ma do czego wysłać — lepiej powiedzieć to od razu.
    const { count: subCount } = await admin
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)

    if (!subCount) {
      return json({ error: 'Najpierw włącz powiadomienia push w formularzu zadania.' }, 400)
    }

    // Limit porządkujący: żaden użytkownik nie powinien mieć nieskończenie wielu.
    const { count } = await admin
      .from('push_schedules')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('cancelled', false)
      .is('sent_at', null)

    if (count !== null && count >= MAX_SCHEDULES_PER_USER) {
      return json({ error: `Przekroczono limit aktywnych przypomnień (${MAX_SCHEDULES_PER_USER}).` }, 400)
    }

    // Usuń stare, już rozliczone harmonogramy (wysłane albo anulowane).
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    await admin
      .from('push_schedules')
      .delete()
      .eq('user_id', userId)
      .lt('created_at', oneHourAgo)
      .or('cancelled.is.true,sent_at.is.not.null')

    // Deduplikacja: jeśli dla tego zadania jest już aktywny harmonogram,
    // anuluj go (np. podwójny zapis z klienta). Bez tego dwa wiersze
    // wystrzelą dwa powiadomienia o tej samej godzinie.
    if (taskId) {
      await admin
        .from('push_schedules')
        .update({ cancelled: true })
        .eq('user_id', userId)
        .eq('task_id', taskId)
        .eq('cancelled', false)
    }

    const { data: inserted, error } = await admin
      .from('push_schedules')
      .insert({
        user_id: userId,
        ends_at: new Date(endsAt).toISOString(),
        title,
        body: text,
        task_id: taskId,
      })
      .select('id')
      .maybeSingle()

    if (error || !inserted) {
      return json({ error: error?.message ?? 'Nie udało się zaplanować.' }, 500)
    }

    return json({ id: String((inserted as { id: string }).id) }, 202)
  }

  return json({ error: 'Nieznana akcja.' }, 400)
})
