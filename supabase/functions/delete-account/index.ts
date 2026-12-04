import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/** Odczyt klucza z nowego słownika Supabase; fallback na legacy service_role. */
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

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Create admin client with secret key (new API key, legacy fallback)
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      readSecretKey(),
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    )

    // Get the JWT from Authorization header
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing Authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const token = authHeader.replace('Bearer ', '')

    // Verify the JWT and get the user
    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token)
    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: 'Invalid token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const userId = user.id

    // 1. Delete user's tasks (RLS policies should allow this, but admin client bypasses RLS)
    const { error: tasksError } = await supabaseAdmin
      .from('tasks')
      .delete()
      .eq('user_id', userId)
    if (tasksError) throw tasksError

    // 2. Delete user's sticky notes
    const { error: notesError } = await supabaseAdmin
      .from('sticky_notes')
      .delete()
      .eq('user_id', userId)
    if (notesError) throw notesError

    // 3. Delete the auth user (requires admin privileges)
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId)
    if (deleteError) throw deleteError

    return new Response(
      JSON.stringify({ success: true, message: 'Account and all data deleted' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error('Delete account error:', err)
    return new Response(
      JSON.stringify({ error: err.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})