import { useState } from 'react'
import { Mail, Lock, User, AlertCircle, CheckCircle2, Loader2, Key } from 'lucide-react'
import { useAuth } from './AuthContext'
import { useToast } from '../ui'

const FORM_STYLES = {
  wrapper: 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#eef0f8] dark:bg-[#0b0e16]',
  card: 'card w-full max-w-md animate-modal-in',
  header: 'text-center py-6 px-6 border-b border-slate-200/70 dark:border-white/10',
  title: 'text-2xl font-extrabold text-slate-900 dark:text-white',
  subtitle: 'mt-1 text-sm text-slate-500 dark:text-slate-400',
  tabs: 'flex border-b border-slate-200/70 dark:border-white/10',
  tab: 'flex-1 py-3 text-sm font-semibold text-center transition relative',
  tabActive: 'text-navy-600 dark:text-navy-300',
  tabInactive: 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300',
  tabIndicator: 'absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-navy-500 to-navy-600',
  form: 'p-6 space-y-4',
  field: 'space-y-1.5',
  label: 'text-[13px] font-semibold text-slate-600 dark:text-slate-300',
  inputWrapper: 'relative',
  icon: 'absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400',
  input: 'input pl-9',
  error: 'text-xs text-rose-500 flex items-center gap-1',
  submit: 'btn-primary w-full mt-2',
  loading: 'flex items-center justify-center gap-2',
  footer: 'text-center text-sm text-slate-500 dark:text-slate-400 mt-4',
  link: 'text-navy-600 hover:underline font-medium cursor-pointer',
}

export default function AuthScreen() {
  const { signIn, signUp, resetPassword } = useAuth()
  const { toast } = useToast()
  const [isLogin, setIsLogin] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showReset, setShowReset] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!email.trim() || !password.trim()) {
      setError('Wypełnij oba pola.')
      return
    }
    if (password.length < 6) {
      setError('Hasło musi mieć min. 6 znaków.')
      return
    }
    setLoading(true)
    try {
      if (isLogin) {
        await signIn(email.trim(), password)
        toast('Zalogowano 🎉', 'success')
      } else {
        await signUp(email.trim(), password)
        toast('Konto utworzone — sprawdź email (jeśli wymagane potwierdzenie)', 'success')
      }
    } catch (err) {
      const msg = err?.message ?? 'Wystąpił błąd'
      setError(msg)
      toast(msg, 'error')
    } finally {
      setLoading(false)
    }
  }

  const switchMode = () => {
    setIsLogin((prev) => !prev)
    setError('')
    setShowReset(false)
  }

  const handleResetPassword = async (e) => {
    e.preventDefault()
    if (!email.trim()) {
      setError('Wpisz email, na który chcesz otrzymać link resetujący.')
      return
    }
    setLoading(true)
    try {
      await resetPassword(email.trim())
      toast('Sprawdź skrzynkę email — wysłano link do resetowania hasła', 'success')
      setShowReset(false)
    } catch (err) {
      const msg = err?.message ?? 'Wystąpił błąd'
      setError(msg)
      toast(msg, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={FORM_STYLES.wrapper} role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <div className={FORM_STYLES.card}>
        {/* Dekoracyjna poświata */}
        <div className="pointer-events-none absolute -top-16 right-1/4 h-48 w-48 rounded-full bg-navy-500/10 blur-3xl dark:bg-navy-500/[.07]" />
        <div className="pointer-events-none absolute -bottom-16 left-1/4 h-40 w-40 rounded-full bg-navy-600/5 blur-3xl dark:bg-navy-600/[.05]" />

        <header className={FORM_STYLES.header}>
          <h1 id="auth-title" className={FORM_STYLES.title}>
            Caleido<span className="text-navy-500">Scope</span>
          </h1>
          <p className={FORM_STYLES.subtitle}>
            {isLogin ? 'Zaloguj się, by kontynuować' : 'Utwórz konto i zacznij zarządzać zadaniami'}
          </p>
        </header>

        {/* Przełącznik trybu */}
        <div className={FORM_STYLES.tabs}>
          <button
            type="button"
            onClick={switchMode}
            className={`${FORM_STYLES.tab} ${isLogin ? FORM_STYLES.tabActive : FORM_STYLES.tabInactive}`}
          >
            Logowanie
            {isLogin && <span className={FORM_STYLES.tabIndicator} />}
          </button>
          <button
            type="button"
            onClick={switchMode}
            className={`${FORM_STYLES.tab} ${!isLogin ? FORM_STYLES.tabActive : FORM_STYLES.tabInactive}`}
          >
            Rejestracja
            {!isLogin && <span className={FORM_STYLES.tabIndicator} />}
          </button>
        </div>

        <form onSubmit={handleSubmit} className={FORM_STYLES.form}>
          {error && (
            <div className={FORM_STYLES.error} role="alert">
              <AlertCircle className="h-3.5 w-3.5" />
              {error}
            </div>
          )}

          <div className={FORM_STYLES.field}>
            <label htmlFor="email" className={FORM_STYLES.label}>Email</label>
            <div className={FORM_STYLES.inputWrapper}>
              <Mail className={FORM_STYLES.icon} />
              <input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus={isLogin}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jan@kowalski.pl"
                className={FORM_STYLES.input}
                disabled={loading}
              />
            </div>
          </div>

          <div className={FORM_STYLES.field}>
            <label htmlFor="password" className={FORM_STYLES.label}>Hasło</label>
            <div className={FORM_STYLES.inputWrapper}>
              <Lock className={FORM_STYLES.icon} />
              <input
                id="password"
                type="password"
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                autoFocus={!isLogin}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isLogin ? '••••••••' : 'Min. 6 znaków'}
                className={FORM_STYLES.input}
                disabled={loading}
              />
            </div>
            {isLogin && (
              <button
                type="button"
                onClick={() => setShowReset(true)}
                className="mt-1 text-xs text-navy-600 hover:underline dark:text-navy-400 flex items-center gap-1"
              >
                <Key className="h-3.5 w-3.5" />
                Nie pamiętam hasła
              </button>
            )}
          </div>

          {showReset && (
            <div className="space-y-2 p-3 rounded-xl bg-amber-50 border border-amber-200 dark:bg-amber-900/20 dark:border-amber-800">
              <p className="text-sm text-amber-800 dark:text-amber-200">
                Wpisz email, a wyślemy link do ustawienia nowego hasła.
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jan@kowalski.pl"
                  className="flex-1 input pl-9"
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={handleResetPassword}
                  disabled={loading}
                  className="btn-primary whitespace-nowrap"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'Wyślij link'
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowReset(false)}
                className="text-xs text-amber-600 hover:underline dark:text-amber-400"
              >
                Anuluj
              </button>
            </div>
          )}

          <button type="submit" className={FORM_STYLES.submit} disabled={loading}>
            {loading ? (
              <span className={FORM_STYLES.loading}>
                <Loader2 className="h-4 w-4 animate-spin" />
                {isLogin ? 'Logowanie...' : 'Tworzenie konta...'}
              </span>
            ) : (
              isLogin ? 'Zaloguj się' : 'Utwórz konto'
            )}
          </button>
        </form>

        <footer className={FORM_STYLES.footer}>
          {isLogin ? (
            <>
              Nie masz konta?{' '}
              <span className={FORM_STYLES.link} onClick={switchMode}>Zarejestruj się</span>
            </>
          ) : (
            <>
              Masz już konto?{' '}
              <span className={FORM_STYLES.link} onClick={switchMode}>Zaloguj się</span>
            </>
          )}
        </footer>
      </div>
    </div>
  )
}