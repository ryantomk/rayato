// This file is imported only by server routes. Never import it in a browser component.
import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import type { Kitchen } from './kitchen'

const vars = process.env
export const localDemo =
  vars.NODE_ENV === 'development' && !vars.VERCEL && !vars.NETLIFY && vars.RAYATO_LOCAL_DEMO === '1'
export const configured = !!(
  vars.SUPABASE_URL &&
  vars.SUPABASE_PUBLISHABLE_KEY &&
  vars.SUPABASE_SECRET_KEY
)
const mode = !localDemo && vars.RAYATO_MODE === 'orders' ? 'orders' : 'test'
export const env = {
  RAYATO_MODE: mode,
  RAYATO_TEST_OWNER: localDemo ? 'local-owner' : configured ? vars.RAYATO_OWNER_ID : undefined,
  RAYATO_TEST_CUSTOMERS: localDemo
    ? 'local-buyer'
    : mode === 'test'
      ? vars.RAYATO_TEST_CUSTOMERS
      : undefined,
  RAYATO_LIVE_APPROVED: vars.RAYATO_LIVE_APPROVED,
  RAZORPAY_KEY_ID: vars.RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET: vars.RAZORPAY_KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET: vars.RAZORPAY_WEBHOOK_SECRET,
}

export async function authClient() {
  if (!configured) throw Error('Configure restaurant authentication first.')
  const jar = await cookies()
  return createServerClient(vars.SUPABASE_URL!, vars.SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: vars.NODE_ENV === 'production',
      path: '/',
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (changes) => {
        for (const { name, value, options } of changes) jar.set(name, value, options)
      },
    },
  })
}
// A browser holds the capability. Persist only its digest in the existing buyer field.
// The deadline is part of the digest, so modifying it cannot extend access to old tickets.
const lifetime = 7 * 86400
const production = vars.NODE_ENV === 'production'
const guestCookie = production ? '__Host-rayato-guest' : 'rayato-guest'
export async function guestIdentity() {
  const token = (await cookies()).get(guestCookie)?.value
  if (!token || !/^[0-9]{13}\.[a-f0-9]{64}$/.test(token)) return null
  const expires = Number(token.slice(0, 13))
  if (expires <= Date.now() || expires > Date.now() + lifetime * 1000) return null
  const digest = createHash('sha256')
    .update(mode + ':' + token)
    .digest('hex')
  return { userId: 'guest:' + digest, guest: true }
}
export async function guestSession(end = false) {
  if (!end && (await guestIdentity())) return
  const token = end ? '' : Date.now() + lifetime * 1000 + '.' + randomBytes(32).toString('hex')
  const jar = await cookies()
  jar.set(guestCookie, token, {
    httpOnly: true,
    secure: production,
    sameSite: 'lax',
    path: '/',
    maxAge: end ? 0 : lifetime,
  })
}
export async function currentUser(
  allowGuest = false,
): Promise<{ userId: string; guest?: boolean } | null> {
  if (localDemo) {
    const role = (await cookies()).get('demo')?.value
    return role === 'owner' || role === 'buyer'
      ? { userId: 'local-' + role }
      : allowGuest
        ? guestIdentity()
        : null
  }
  if (!configured) return null
  const supabase = await authClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (!error && user?.email_confirmed_at) return { userId: user.id }
  if (allowGuest && !user && (!error || error.name === 'AuthSessionMissingError')) return guestIdentity()
  return null
}
export function database() {
  if (!configured || localDemo) throw Error('Database is not connected.')
  return createClient(vars.SUPABASE_URL!, vars.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (url, init) => fetch(url, { ...init, cache: 'no-store' }) },
  })
}

// The local demo uses SQLite on loopback. Deployed builds only use Postgres.
async function localDb() {
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync('demo.sqlite')
  db.exec('CREATE TABLE IF NOT EXISTS demo(id INTEGER PRIMARY KEY,revision INTEGER,state TEXT)')
  return db
}
export async function readKitchen(): Promise<Kitchen | null> {
  if (localDemo) {
    const db = await localDb()
    try {
      const row = db.prepare('SELECT state FROM demo WHERE id=1').get()
      return row ? JSON.parse(String(row.state)) : null
    } finally {
      db.close()
    }
  }
  const { data, error } = await database()
    .from('rayato_kitchens')
    .select('state')
    .eq('id', mode)
    .maybeSingle()
  if (error) throw Error('Kitchen read failed')
  const state = data?.state as Kitchen | undefined
  // Only apply the deployment's test default until the owner saves a decision.
  if (
    state?.profile &&
    mode === 'test' &&
    vars.RAYATO_PUBLIC_TEST === 'yes' &&
    !state.requestsConfigured
  )
    state.profile.open = true
  return state ?? null
}
export async function writeKitchen(k: Kitchen, previous: number, insert = false) {
  if (localDemo) {
    const db = await localDb()
    try {
      return !!(
        insert
          ? db
              .prepare('INSERT OR IGNORE INTO demo(id,revision,state) VALUES(1,?,?)')
              .run(k.revision, JSON.stringify(k))
          : db
              .prepare('UPDATE demo SET revision=?,state=? WHERE id=1 AND revision=?')
              .run(k.revision, JSON.stringify(k), previous)
      ).changes
    } finally {
      db.close()
    }
  }
  const table = database().from('rayato_kitchens')
  const values = { id: mode, state: k, revision: k.revision, updated_at: new Date().toISOString() }
  const query = insert
    ? table.insert(values)
    : table.update(values).eq('id', mode).eq('revision', previous)
  const { data, error } = await query.select('revision').maybeSingle()
  if (error && error.code !== '23505') throw Error('Kitchen write failed')
  return !!data
}
