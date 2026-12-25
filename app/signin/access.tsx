'use client'
import { useState } from 'react'

export default function Access({
  demo,
  configured,
  expired,
}: {
  demo: boolean
  configured: boolean
  expired: boolean
}) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [asked, setAsked] = useState(false)
  const [message, show] = useState(
    expired && !demo
      ? 'This link could not be used. Request a new email and open it in this browser.'
      : '',
  )
  const [busy, setBusy] = useState(false)
  async function run(action: string) {
    if (busy) return
    setBusy(true)
    show('')
    try {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Rayato': 'session' },
        body: JSON.stringify({ action, email: email.trim(), code, destination: location.hash.slice(1) }),
      })
      const result = await response.json()
      if (!response.ok) {
        show(result.message || 'Sign-in is unavailable. Please try again.')
        return
      }
      if (action === 'send') {
        setAsked(true)
        return
      }
      location.replace(
        action === 'owner' || (action !== 'buyer' && location.hash === '#manage')
          ? '/dashboard'
          : location.hash === '#book'
            ? '/#book'
            : location.hash === '#bag'
              ? '/#bag'
              : '/#menu',
      )
    } catch {
      show('Could not connect. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="signIn">
      <a className="brand" href="/">
        <img src="/favicon.svg" alt="" />
        rayato
      </a>
      <h2>{demo ? 'Local demo' : asked ? 'Check your email' : 'Sign in'}</h2>
      {demo ? (
        <div className="stack">
          <p>Use two separate browser profiles to try both roles.</p>
          <button className="solid" disabled={busy} onClick={() => run('buyer')}>
            Customer demo
          </button>
          <button className="outline" disabled={busy} onClick={() => run('owner')}>
            Kitchen demo
          </button>
        </div>
      ) : !configured ? (
        <p>Account access is being set up. Contact us on WhatsApp to check availability.</p>
      ) : (
        <div className="stack">
          {!asked ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                run('send')
              }}
            >
              <label>
                Email address
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  disabled={busy}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <button className="solid" disabled={busy}>
                {busy ? 'Sending…' : 'Email me a sign-in link'}
              </button>
            </form>
          ) : (
            <>
              <p>
                Open the link sent to{' '}
                <strong style={{ overflowWrap: 'anywhere' }}>{email.trim()}</strong> in this browser on
                this device.
              </p>
              <details>
                <summary>Got a numeric code instead?</summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    run('verify')
                  }}
                >
                  <label>
                    Email code
                    <input
                      type="text"
                      pattern="[0-9]{6,10}"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      required
                    />
                  </label>
                  <button className="solid" disabled={busy}>
                    {busy ? 'Checking…' : 'Verify code'}
                  </button>
                </form>
              </details>
              <button
                type="button"
                className="outline"
                disabled={busy}
                onClick={() => {
                  setAsked(false)
                  show('')
                  setCode('')
                }}
              >
                Change email or request another link
              </button>
            </>
          )}
        </div>
      )}
      <p role="status">{message}</p>
      <a href="/#menu">Back to menu</a>
    </main>
  )
}
