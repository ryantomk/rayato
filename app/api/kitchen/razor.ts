import type { Ticket } from '../../kitchen'
import { validatePaymentVerification } from 'razorpay/dist/utils/razorpay-utils.js'
export function kitchenOwner(config: Config, user: string) {
  const owner = config.RAYATO_TEST_OWNER
  return user &&
    owner &&
    (owner === user ||
      config.RAYATO_TEST_CUSTOMERS?.split(',')
        .map((x) => x.trim())
        .includes(user))
    ? owner
    : ''
}
type Config = {
  RAYATO_MODE?: string
  RAYATO_LIVE_APPROVED?: string
  RAYATO_TEST_CUSTOMERS?: string
  RAYATO_TEST_OWNER?: string
  RAZORPAY_KEY_ID?: string
  RAZORPAY_KEY_SECRET?: string
  RAZORPAY_WEBHOOK_SECRET?: string
}
export function settings(env: Config, owner: string) {
  const real = env.RAYATO_MODE === 'orders'
  if (real && env.RAYATO_LIVE_APPROVED !== 'yes') return null
  if (
    !owner ||
    owner !== env.RAYATO_TEST_OWNER ||
    !env.RAZORPAY_KEY_ID?.startsWith(real ? 'rzp_live_' : 'rzp_test_') ||
    !env.RAZORPAY_KEY_SECRET ||
    !env.RAZORPAY_WEBHOOK_SECRET ||
    env.RAZORPAY_KEY_SECRET === env.RAZORPAY_WEBHOOK_SECRET
  )
    return null
  return { key: env.RAZORPAY_KEY_ID, secret: env.RAZORPAY_KEY_SECRET, hook: env.RAZORPAY_WEBHOOK_SECRET }
}
export type Settings = NonNullable<ReturnType<typeof settings>>
export async function signed(raw: string | ArrayBuffer, sig: string, secret: string) {
  if (!/^[0-9a-f]{64}$/i.test(sig)) return false
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  return crypto.subtle.verify(
    'HMAC',
    key,
    Uint8Array.from(sig.match(/../g)!, (h) => parseInt(h, 16)),
    typeof raw === 'string' ? enc.encode(raw) : raw,
  )
}
export class GatewayError extends Error {
  status: number
  constructor(status: number) {
    super(
      status === 401
        ? 'Razorpay authentication failed.'
        : 'Razorpay is unavailable. Check status before retrying.',
    )
    this.status = status
  }
}
export function amountOf(t: Ticket) {
  const amount = Math.round(t.total * 100)
  if (!Number.isSafeInteger(amount) || amount < 100 || amount / 100 !== t.total)
    throw new RangeError('Minimum order is ₹1.')
  return amount
}
export async function verify(cfg: Settings, t: Ticket, data: Record<string, unknown>) {
  const { razorpay_order_id: order, razorpay_payment_id: id, razorpay_signature: sig } = data
  return (
    !!t.gatewayOrder &&
    order === t.gatewayOrder &&
    typeof id === 'string' &&
    /^pay_[A-Za-z0-9]+$/.test(id) &&
    typeof sig === 'string' &&
    (await signed(t.gatewayOrder + '|' + id, sig, cfg.secret)) &&
    validatePaymentVerification({ order_id: t.gatewayOrder, payment_id: id }, sig, cfg.secret)
  )
}
// Workers use native fetch to avoid Node-only HTTP transports.
async function api(cfg: Settings, path: string, data?: object) {
  const r = await fetch('https://api.razorpay.com/v1/orders' + path, {
    method: data ? 'POST' : 'GET',
    redirect: 'error',
    headers: {
      Authorization: 'Basic ' + btoa(cfg.key + ':' + cfg.secret),
      'Content-Type': 'application/json',
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(8000),
  })
  if (!r.ok) throw new GatewayError(r.status === 401 ? 401 : 500)
  try {
    return (await r.json()) as any
  } catch {
    throw new GatewayError(500)
  }
}
export async function start(cfg: Settings, t: Ticket) {
  if (t.status !== 'Accepted' || !['Creating', 'Ready'].includes(t.payment || '') || t.gatewayOrder)
    throw Error()
  const amount = amountOf(t)
  const o = await api(cfg, '', { amount, currency: 'INR', receipt: t.id, partial_payment: false })
  if (
    o.amount !== amount ||
    o.currency !== 'INR' ||
    o.receipt !== t.id ||
    !/^order_[a-zA-Z0-9]+$/.test(o.id)
  )
    throw Error()
  t.merchantKey = cfg.key
  t.gatewayOrder = o.id
  t.payment = 'Prepared'
}
// Resolve lost create responses by receipt. Never repeat POST on an uncertain attempt.
export async function check(cfg: Settings, t: Ticket) {
  if (t.merchantKey && t.merchantKey !== cfg.key) throw Error('Wrong merchant')
  const before = JSON.stringify(t)
  const amount = amountOf(t)
  if (!t.gatewayOrder && t.payment === 'Creating') {
    const result = await api(cfg, '?receipt=' + encodeURIComponent(t.id))
    const matches = result.items.filter((o: { receipt: string }) => o.receipt === t.id)
    if (matches.length !== 1 || matches[0].amount !== amount || matches[0].currency !== 'INR')
      throw Error('Receipt unresolved')
    t.gatewayOrder = matches[0].id
    // No checkout payload was released while creation was locked.
    t.payment = matches[0].attempts === 0 && matches[0].status === 'created' ? 'Prepared' : 'Checking'
  }
  if (!t.gatewayOrder || !/^order_[a-zA-Z0-9]+$/.test(t.gatewayOrder)) throw Error()
  const { items } = await api(cfg, '/' + t.gatewayOrder + '/payments')
  if (!Array.isArray(items)) throw Error()
  for (const p of items) {
    if (
      p.order_id !== t.gatewayOrder ||
      p.amount !== amount ||
      p.currency !== 'INR' ||
      !/^pay_[a-zA-Z0-9]+$/.test(p.id)
    )
      throw Error()
    if (!['captured', 'refunded'].includes(p.status) || p.captured !== true) continue
    if (!Number.isSafeInteger(p.amount_refunded) || p.amount_refunded < 0 || p.amount_refunded > amount)
      throw Error()
    if (t.capture && t.capture !== p.id) {
      t.duplicate = p.id
      continue
    }
    t.capture = p.id
    t.refunded = Math.max(t.refunded || 0, p.amount_refunded)
    if (t.refunded === amount) t.payment = 'Refunded'
    else if (t.refunded > 0) t.payment = 'Partially refunded'
    else if (['Checking', 'Declined', 'Prepared', 'Expired', 'Voided'].includes(t.payment || ''))
      t.payment = t.status === 'Accepted' ? 'Paid' : 'Refund due'
  }
  if (!t.capture && t.status === 'Accepted') {
    const failedOnly = items.every(
      (p: { status: string; captured: boolean }) => p.status === 'failed' && p.captured === false,
    )
    if (items.length) t.payment = failedOnly ? 'Declined' : 'Checking'
    else if (t.payment === 'Expired') t.payment = 'Checking'
    // This is a local checkout deadline. A later capture must still be reconciled.
    const cutoff = Date.now() - 30 * 60_000
    if (failedOnly && (t.checkoutAt ?? Date.parse(t.created)) <= cutoff) {
      const order = await api(cfg, '/' + t.gatewayOrder)
      if (
        order.id !== t.gatewayOrder ||
        order.receipt !== t.id ||
        order.amount !== amount ||
        order.currency !== 'INR' ||
        !Number.isSafeInteger(order.created_at) ||
        order.created_at <= 0
      )
        throw Error('Order mismatch')
      const last = Math.max(
        order.created_at * 1000,
        ...items.map((p: { created_at: number }) =>
          Number.isSafeInteger(p.created_at) && p.created_at > 0 ? p.created_at * 1000 : Infinity,
        ),
      )
      if (
        order.amount_paid !== 0 ||
        order.amount_due !== amount ||
        order.attempts !== items.length ||
        order.status !== (items.length ? 'attempted' : 'created')
      )
        t.payment = 'Checking'
      else if (last <= cutoff) t.payment = 'Expired'
    }
  }
  return before !== JSON.stringify(t)
}
