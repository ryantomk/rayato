'use client'
import { useState } from 'react'

export default function Access({ demo, configured }: { demo: boolean; configured: boolean }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [asked, setAsked] = useState(false)
  const [message, show] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(action: string) {
    setBusy(true)
    try {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Rayato': 'session' },
        body: JSON.stringify({ action, email: email.trim(), code }),
      })
      const result = await response.json()
      if (!response.ok) {
        show(result.message)
        return
      }
      if (action === 'send') {
        setAsked(true)
        show(result.message)
        return
      }
      location.replace(
        action === 'owner' || (action !== 'buyer' && location.hash === '#manage')
          ? '/#manage'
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
      <h2>{demo ? 'Local demo' : 'Sign in'}</h2>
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
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run(asked ? 'verify' : 'send')
          }}
        >
          <label>
            Email address
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              readOnly={asked}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {asked && (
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
          )}
          <button className="solid" disabled={busy}>
            {busy ? 'Please wait…' : asked ? 'Verify code' : 'Email me a code'}
          </button>
          {asked && (
            <button
              type="button"
              onClick={() => {
                setAsked(false)
                show('')
                setCode('')
              }}
            >
              Change email or resend
            </button>
          )}
        </form>
      )}
      <p role="status">{message}</p>
      <a href="/#menu">Back to menu</a>
    </main>
  )
}
