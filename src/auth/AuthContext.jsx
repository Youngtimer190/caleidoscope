import React, { createContext, useContext, useEffect, useState, useMemo } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

// URL Edge Function do usuwania konta
const DELETE_ACCOUNT_FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/delete-account`

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Pobierz sesję startową
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      setLoading(false)
    })

    // Subskrybuj zmiany sesji (logowanie, wylogowanie, odświeżenie tokena)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setUser(session?.user ?? null)
      setLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  // iOS pauzuje liczniki JS (autoRefreshToken) gdy PWA jest w tle. Przy powrocie
  // do pierwszego planu / przywróceniu z BFCache proaktywnie odśwież sesję, gdy
  // access token jest bliski wygaśnięcia. refreshSession() uderza do serwera
  // i odpala TOKEN_REFRESHED przez istniejącą subskrypcję onAuthStateChange.
  useEffect(() => {
    let refreshing = false

    const rehydrateSession = async () => {
      if (refreshing) return
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      const expiresAt = session.expires_at ?? 0
      const now = Math.floor(Date.now() / 1000)
      if (expiresAt - now >= 60) return // token jeszcze ważny — nic nie robimy
      refreshing = true
      try {
        await supabase.auth.refreshSession()
      } catch {
        // Niepowodzenie odświeżania → onAuthStateChange odpala SIGNED_OUT,
        // istniejąca subskrypcja czyści stan (poprawne dla faktycznie wygasłej sesji).
      } finally {
        refreshing = false
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') rehydrateSession()
    }
    const onPageShow = (event) => {
      if (event.persisted) rehydrateSession() // przywrócenie z BFCache
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  const signUp = async (email, password) => {
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) throw error
    return data
  }

  const signIn = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  // Reset hasła - wysyła email z linkiem do zmiany hasła
  const resetPassword = async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
  }

  // Usuń konto użytkownika przez Edge Function (wymaga service role key)
  const deleteAccount = async () => {
    if (!user || !session) throw new Error('Brak zalogowanego użytkownika')

    const response = await fetch(DELETE_ACCOUNT_FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
    })

    const data = await response.json()

    if (!response.ok) {
      throw new Error(data.error || 'Nie udało się usunąć konta')
    }

    // Edge Function usuwa użytkownika z auth, więc sesja zostanie wyczyszczona automatycznie
    // przez onAuthStateChange listener
    return data
  }

  const value = useMemo(
    () => ({
      session,
      user,
      loading,
      signUp,
      signIn,
      signOut,
      deleteAccount,
      resetPassword,
    }),
    [session, user, loading]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}