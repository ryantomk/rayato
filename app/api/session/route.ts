import { NextResponse } from 'next/server'
import { authClient, localDemo } from '../../runtime'
const respond = (msg: string, status = 200) =>
  NextResponse.json({ message: msg }, { status, headers: { 'cache-control': 'no-store' } })
export async function POST(req: Request) {
  if (req.headers.get('x-rayato') !== 'session' || req.headers.get('sec-fetch-site') === 'cross-site')
    return respond('Invalid origin.', 403)
  try {
    const input = await req.text()
    if (input.length > 650) return respond('Check the fields.', 400)
    const { action, email, code } = JSON.parse(input)
    if (localDemo) {
      if (!['buyer', 'owner', 'logout'].includes(action)) return respond('Choose a demo account.', 400)
      const r = respond('OK')
      r.cookies.set('demo', action, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: action === 'logout' ? 0 : 3600,
      })
      return r
    }
    const client = await authClient()
    if (action === 'logout') {
      const { error } = await client.auth.signOut({ scope: 'local' })
      return error ? respond('Could not sign out. Try again.', 503) : respond('OK')
    }
    if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email) || email.length > 254)
      return respond('Check your email address.', 400)
    if (action === 'send') {
      const { error } = await client.auth.signInWithOtp({ email })
      return error
        ? respond('Could not send a code. Wait a minute and try again.', 429)
        : respond('Check your inbox for a code.')
    }
    if (action !== 'verify' || typeof code !== 'string' || !/^\d{6,10}$/.test(code))
      return respond('Check your code.', 400)
    const { error } = await client.auth.verifyOtp({ email, token: code, type: 'email' })
    return error ? respond('The code is invalid or expired. Request a new one.', 400) : respond('OK')
  } catch {
    return respond('Sign-in is unavailable. Please try again later.', 503)
  }
}
