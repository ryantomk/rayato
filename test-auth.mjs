// Exercise the installed Supabase SSR client against simulated Auth responses.
// No email leaves this process and no project credentials are read.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createHash } from 'node:crypto'

const site = 'http://127.0.0.1:3000'
const service = 'https://test-only.supabase.invalid'
Object.assign(process.env, {
  SUPABASE_URL: service,
  SUPABASE_PUBLISHABLE_KEY: 'test-public',
  SUPABASE_SECRET_KEY: 'test-server',
  SITE_URL: site,
  RAYATO_LOCAL_DEMO: '0',
  NODE_ENV: 'development',
})
let jar = new Map()
globalThis.testCookies = {
  getAll: () => [...jar.values()],
  get: (key) => jar.get(key),
  set(name, value, opts) {
    if (opts.maxAge === 0) jar.delete(name)
    else jar.set(name, { name, value, ...opts })
  },
}
registerHooks({
  resolve(name, ctx, next) {
    if (name === 'next/headers')
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export const cookies=async()=>globalThis.testCookies',
      }
    if (name === 'next/server') return next('next/server.js', ctx)
    return next(name.endsWith('/runtime') ? name + '.ts' : name, ctx)
  },
})
let challenge,
  redirect,
  tokenCalls = 0
globalThis.fetch = async (input, init) => {
  const url = new URL(input)
  assert.equal(url.origin, service)
  const body = JSON.parse(init.body)
  if (url.pathname === '/auth/v1/otp') {
    challenge = body.code_challenge
    redirect = url.searchParams.get('redirect_to')
    return Response.json({})
  }
  if (url.pathname === '/auth/v1/token') {
    tokenCalls++
    assert.equal(url.searchParams.get('grant_type'), 'pkce')
    assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'), challenge)
    if (body.auth_code !== 'valid') return Response.json({ message: 'expired' }, { status: 400 })
    return Response.json({
      access_token: 'test-access',
      refresh_token: 'test-refresh',
      token_type: 'bearer',
      expires_in: 3600,
      user: { id: 'test-user' },
    })
  }
  throw new Error('Unexpected Auth request')
}
const { POST } = await import('./app/api/session/route.ts')
const { GET } = await import('./app/auth/callback/route.ts')
async function send(destination, origin = site) {
  const response = await POST(
    new Request(site + '/api/session', {
      method: 'POST',
      headers: { 'x-rayato': 'session', origin },
      body: JSON.stringify({ action: 'send', email: 'example@example.invalid', destination }),
    }),
  )
  const cookie = response.cookies.get('rayato-return')
  if (cookie) jar.set(cookie.name, cookie)
  return response.status
}
async function follow(query, location) {
  const response = await GET(new Request(site + '/auth/callback?' + query))
  assert.equal(response.status, 303)
  assert.equal(response.headers.get('location'), location)
  assert.match(response.headers.get('cache-control'), /no-store/)
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
}
assert.equal(await send('manage', 'https://other.example'), 403)
assert.equal(redirect, undefined)
await follow('code=valid', '/signin?link=expired#menu')
assert.equal(tokenCalls, 0)
for (const intent of ['manage', 'bag', 'book', 'https://other.example']) {
  jar.clear()
  assert.equal(await send(intent), 200)
  assert.equal(redirect, site + '/auth/callback')
  assert.ok(challenge)
  assert.ok([...jar.values()].some((c) => c.name.includes('code-verifier') && c.httpOnly))
  if (intent.startsWith('https')) jar.get('rayato-return').value = '//other.example'
  const target = intent.startsWith('https') ? 'menu' : intent
  await follow(
    'code=valid&next=https://other.example',
    target === 'manage' ? '/dashboard' : '/#' + target,
  )
  assert.ok([...jar.values()].some((c) => c.name.endsWith('-auth-token') && c.httpOnly))
  assert(!jar.has('rayato-return'))
  await follow('code=valid', '/signin?link=expired#menu')
}
jar.clear()
assert.equal(await send('bag'), 200)
await follow('error=access_denied', '/signin?link=expired#bag')
await follow('code=a&code=b', '/signin?link=expired#bag')
await follow('code=expired', '/signin?link=expired#bag')
assert.equal(tokenCalls, 5)
assert(![...jar.values()].some((c) => c.name.endsWith('-auth-token')))
console.log('Simulated email sign-in, SSR cookies, local redirects, expired and reused links passed')
jar.clear()
const { guestSession, guestIdentity, currentUser } = await import('./app/runtime.ts')
await guestSession()
const guestCookie = jar.get('rayato-guest')
assert(guestCookie.httpOnly && guestCookie.sameSite === 'lax')
const guest = await guestIdentity()
assert.equal(await currentUser(), null)
assert.deepEqual(await currentUser(true), guest)
await guestSession()
assert.deepEqual(await guestIdentity(), guest)
const token = guestCookie.value
guestCookie.value = Date.now() - 1 + token.slice(13)
assert.equal(await guestIdentity(), null)
guestCookie.value = Date.now() + 60000 + token.slice(13)
assert.notDeepEqual(await guestIdentity(), guest)
await guestSession(true)
assert.equal(await guestIdentity(), null)
console.log('Guest cookie isolation, expiration, deadline binding and clearing passed')
