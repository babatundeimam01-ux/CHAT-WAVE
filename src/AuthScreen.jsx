import { useState } from 'react'

export default function AuthScreen({ busy, error, onSubmit }) {
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const isCreatingAccount = mode === 'signup'

  function handleSubmit(event) {
    event.preventDefault()
    onSubmit({ mode, name, email, password })
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand">
          <span className="brand-orb" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.5-.8L4 20l1.5-4.3a7.5 7.5 0 1 1 14.5-4.2Z" />
              <path d="M8 11.5h8M8 8.5h5" />
            </svg>
          </span>
          <span>Chatwave</span>
        </div>

        <p className="eyebrow">{isCreatingAccount ? 'GET STARTED' : 'WELCOME BACK'}</p>
        <h1 id="auth-title">{isCreatingAccount ? 'Create your account' : 'Sign in to Chatwave'}</h1>
        <p className="auth-description">
          {isCreatingAccount
            ? 'A calmer space for all your conversations.'
            : 'Sign in to continue to your conversations.'}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isCreatingAccount && (
            <label>
              <span>Name</span>
              <input
                autoComplete="name"
                maxLength={80}
                minLength={1}
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
              />
            </label>
          )}
          <label>
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
          </label>
          <label>
            <span>Password</span>
            <input
              type="password"
              autoComplete={isCreatingAccount ? 'new-password' : 'current-password'}
              minLength={6}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 6 characters"
            />
          </label>

          {error && <p className="auth-error" role="alert">{error}</p>}

          <button className="auth-submit" type="submit" disabled={busy}>
            {busy
              ? 'Please wait...'
              : isCreatingAccount
                ? 'Create account'
                : 'Sign in'}
          </button>
        </form>

        <p className="auth-switch">
          {isCreatingAccount ? 'Already have an account?' : 'New to Chatwave?'}{' '}
          <button
            type="button"
            onClick={() => setMode(isCreatingAccount ? 'login' : 'signup')}
            disabled={busy}
          >
            {isCreatingAccount ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </section>
    </main>
  )
}
