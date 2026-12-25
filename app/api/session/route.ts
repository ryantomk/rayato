import { NextResponse } from 'next/server'
import { authClient, localDemo, guestSession, currentUser, readKitchen, env } from '../../runtime'
const respond = (msg: string, status = 200) =>
  NextResponse.json({ message: msg }, { status, headers: { 'cache-control': 'no-store' } })
export async function POST(req: Request) {
  if (req.headers.get('x-rayato') !== 'session' || req.headers.get('sec-fetch-site') === 'cross-site')
    return respond('Invalid origin.', 403)
  try {
    const input = await req.text()
    if (input.length > 650) return respond('Check the fields.', 400)
    const { action, email, code, destination } = JSON.parse(input)
    if (action === 'guest' || action === 'endGuest') {
      const origin = localDemo
        ? 'http://127.0.0.1:' + new URL(req.url).port
        : new URL(process.env.SITE_URL || '').origin
      if (
        req.headers.get('origin') !== origin &&
        !(localDemo && req.headers.get('origin') === new URL(req.url).origin)
      )
        return respond('Invalid origin.', 403)
      if (action === 'guest') {
        if (await currentUser()) return respond('Already signed in. Refresh this page.', 409)
        if (!env.RAYATO_TEST_OWNER || !(await readKitchen())?.profile.open)
          return respond('New requests are paused.', 409)
      }
      await guestSession(action === 'endGuest')
      return respond('OK')
    }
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
      // Use the configured site, never a host header or a client-supplied URL.
      const site = new URL(process.env.SITE_URL || '')
      const loopback =
        process.env.NODE_ENV === 'development' &&
        site.protocol === 'http:' &&
        ['127.0.0.1', 'localhost'].includes(site.hostname)
      if ((!loopback && site.protocol !== 'https:') || site.username || site.password)
        return respond('Email sign-in is not configured for this site.', 503)
      if (req.headers.get('origin') !== site.origin)
        return respond('Open the configured website address before signing in.', 403)
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: site.origin + '/auth/callback' },
      })
      if (error) {
        return error.status === 429
          ? respond('Too many requests. Wait before requesting another email.', 429)
          : respond('Email sign-in is unavailable. Please contact the restaurant.', 503)
      }
      const result = respond('Check your inbox for a sign-in link.')
      result.cookies.set(
        'rayato-return',
        destination === 'manage' || destination === 'book' || destination === 'bag'
          ? destination
          : 'menu',
        {
          httpOnly: true,
          sameSite: 'lax',
          path: '/auth/callback',
          secure: site.protocol === 'https:',
          maxAge: 3600,
        },
      )
      return result
    }
    if (action !== 'verify' || typeof code !== 'string' || !/^\d{6,10}$/.test(code))
      return respond('Check your code.', 400)
    const { error } = await client.auth.verifyOtp({ email, token: code, type: 'email' })
    return error ? respond('The code is invalid or expired. Request a new one.', 400) : respond('OK')
  } catch {
    return respond('Sign-in is unavailable. Please try again later.', 503)
  }
}
