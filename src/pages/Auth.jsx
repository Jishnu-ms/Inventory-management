import { useState } from 'react'
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth'
import { ArrowRight, Eye, EyeOff, Mail, LockKeyhole, CirclePlay, Store } from 'lucide-react'
import { auth } from '../firebase'
import { Brand } from '../ui'

export default function Auth({ onDemo, api, logout }) {
  const [mode, setMode] = useState(api ? 'setup' : 'login')
  const [visible, show] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [sent, confirm] = useState(false)
  const signup = mode === 'signup',
    reset = mode === 'reset',
    setup = mode === 'setup'
  function change(next) {
    setMode(next)
    fail('')
    confirm(false)
    show(false)
  }
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.target)
    const email = form.get('email')?.trim()
    const password = form.get('password')
    wait(true)
    fail('')
    try {
      if (setup)
        await api.save('profile', { name: form.get('name').trim(), taxRate: 18, address: '', phone: '' })
      else if (reset) {
        await sendPasswordResetEmail(auth, email)
        confirm(true)
      } else
        await (signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(
          auth,
          email,
          password,
        )
    } catch (err) {
      fail(
        {
          'auth/invalid-credential': 'Check your email and password and try again.',
          'auth/email-already-in-use': 'This email is registered. Sign in or reset your password.',
          'auth/too-many-requests': 'Too many attempts. Try again later.',
          'auth/network-request-failed': 'Check your connection and try again.',
          'auth/operation-not-allowed': 'Email sign-in needs enabling in Firebase.',
        }[err.code] || 'Could not continue. Please try again. ' + (err.code || ''),
      )
    } finally {
      wait(false)
    }
  }
  return (
    <main className="auth">
      <section className="cover">
        <Brand />
        <div className="pitch">
          <div className="tag">Inventory &amp; billing</div>
          <h1>
            Stock in sync.
            <br />
            <span>Sales in sight.</span>
          </h1>
          <p>Track products, issue invoices and manage your suppliers in one workspace.</p>
        </div>
        <img className="art" src="/stock.svg" alt="" />
      </section>
      <section className="entry">
        <Brand />
        <form onSubmit={submit} key={mode}>
          <h1>
            {setup
              ? 'Name your workspace'
              : signup
                ? 'Create your account'
                : reset
                  ? 'Reset password'
                  : 'Welcome back'}
          </h1>
          <p>
            {setup
              ? 'This name will appear on your invoices.'
              : signup
                ? 'Start with a private workspace for your business.'
                : reset
                  ? 'We’ll send you a link to choose a new password.'
                  : 'Sign in to your InventoBill workspace.'}
          </p>
          {setup ? (
            <label>
              Business name
              <div className="control">
                <Store />
                <input
                  required
                  name="name"
                  autoComplete="organization"
                  maxLength="100"
                  pattern=".*\S.*"
                  placeholder="Your business"
                />
              </div>
            </label>
          ) : (
            <label>
              Email address
              <div className="control">
                <Mail />
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  required
                />
              </div>
            </label>
          )}
          {!setup && !reset && (
            <div>
              <div className="split">
                <label htmlFor="password">Password</label>
                {!signup && (
                  <button className="link" type="button" onClick={() => change('reset')}>
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="control">
                <LockKeyhole />
                <input
                  id="password"
                  name="password"
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  type={visible ? 'text' : 'password'}
                  minLength={signup ? 8 : undefined}
                  placeholder={signup ? 'At least 8 characters' : 'Enter your password'}
                  required
                />
                <button
                  className="icon"
                  type="button"
                  aria-label={visible ? 'Hide password' : 'Show password'}
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </div>
          )}
          {error && <div role="alert">{error}</div>}
          {sent && (
            <div role="status">If this email is registered, look for a reset link in your inbox.</div>
          )}
          <button className="primary" disabled={busy || sent}>
            {busy
              ? 'Please wait…'
              : setup
                ? 'Open workspace'
                : reset
                  ? 'Send reset link'
                  : signup
                    ? 'Create account'
                    : 'Sign in'}{' '}
            <ArrowRight />
          </button>
          <div className="center">
            {!setup && !reset && (signup ? 'Already have an account? ' : 'New to InventoBill? ')}
            <button
              disabled={busy}
              type="button"
              className="link"
              onClick={() => (setup ? logout() : change(mode === 'login' ? 'signup' : 'login'))}
            >
              {setup ? 'Sign out' : mode === 'login' ? 'Create account' : 'Back to sign in'}
            </button>
          </div>
          {mode === 'login' && (
            <>
              <div className="divider">or</div>
              <button className="demo" disabled={busy} type="button" onClick={onDemo}>
                <CirclePlay /> Explore demo workspace
              </button>
            </>
          )}
        </form>
      </section>
    </main>
  )
}
