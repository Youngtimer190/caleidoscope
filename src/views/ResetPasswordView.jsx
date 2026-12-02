import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useToast } from '../ui'
import { Loader2, Key, CheckCircle2 } from 'lucide-react'

export default function ResetPasswordView() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    // Supabase klient automatycznie wymienia kod/hash w URL na sesję (PKCE flow)
    // Jeśli URL zawiera access_token — użytkownik jest już zalogowany
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (password.length < 6) {
      toast('Hasło musi mieć min. 6 znaków', 'error')
      return
    }
    if (password !== confirm) {
      toast('Hasła nie są identyczne', 'error')
      return
    }
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setLoading(false)
      return toast(error.message, 'error')
    }
    toast('Hasło zaktualizowane!', 'success')
    setSuccess(true)
    setTimeout(() => navigate('/board'), 1000)
  }

  if (success) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[#eef0f8] dark:bg-[#0b0e16]">
        <div className="card w-full max-w-md animate-modal-in p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/30">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Hasło zmienione!</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Przekierowuję do tablicy…
          </p>
          <Loader2 className="mx-auto mt-4 h-6 w-6 animate-spin text-navy-500" />
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[#eef0f8] dark:bg-[#0b0e16]">
      <div className="card w-full max-w-md animate-modal-in p-6">
        <div className="text-center mb-6">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-navy-100 dark:bg-navy-900/30">
            <Key className="h-6 w-6 text-navy-600 dark:text-navy-400" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Ustaw nowe hasło</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Twój link resetujący jest ważny. Wpisz nowe hasło poniżej.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-sm font-semibold text-slate-600 dark:text-slate-300 block mb-1">
              Nowe hasło
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Min. 6 znaków"
              className="input"
              autoFocus
              disabled={loading}
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-slate-600 dark:text-slate-300 block mb-1">
              Potwierdź hasło
            </label>
            <input
              type="password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder="Powtórz hasło"
              className="input"
              disabled={loading}
            />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : 'Zapisz nowe hasło'}
          </button>
        </form>
      </div>
    </div>
  )
}