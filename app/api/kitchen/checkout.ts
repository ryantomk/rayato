import { env, currentUser, readKitchen, writeKitchen } from '../../runtime'

import { amountOf, GatewayError, settings, start, verify, check } from './razor'

const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
export async function checkout(req: Request, mode: 'create' | 'verify') {
  try {
    if (req.headers.get('x-rayato') !== 'preview' || req.headers.get('sec-fetch-site') === 'cross-site')
      return reply({ error: 'Invalid request.' }, 403)
    if (Number(req.headers.get('content-length')) > 2048)
      return reply({ error: 'Request too large.' }, 400)
    const body = await req.text()
    if (body.length > 2048) return reply({ error: 'Request too large.' }, 400)
    const data = JSON.parse(body)
    if (
      !data ||
      typeof data.ticket !== 'string' ||
      (mode === 'verify' &&
        (!data.razorpay_order_id || !data.razorpay_payment_id || !data.razorpay_signature))
    )
      return reply({ error: 'Missing checkout details.' }, 400)
    const user = (await currentUser(true))?.userId || ''
    const config = env as unknown as Parameters<typeof settings>[0]
    const owner = config.RAYATO_TEST_OWNER || ''
    const cfg = settings(config, owner)
    if (!owner || !user) return reply({ error: 'Open the original browser or sign in to pay.' }, 401)
    if (!cfg) return reply({ error: 'Online payments are paused.' }, 503)
    const k = await readKitchen()
    const t = k?.tickets.find((x) => x.id === data.ticket)
    if (
      !k ||
      !t ||
      (t.buyer || owner) !== user ||
      t.duplicate ||
      (t.merchantKey && t.merchantKey !== cfg.key)
    )
      return reply({ error: 'Unknown order.' }, 400)
    const amount = amountOf(t)
    const save = async () => {
      const previous = k.revision++
      return writeKitchen(k, previous)
    }
    const conflict = () => reply({ error: 'Order changed. Refresh and check status.' }, 409)
    if (mode === 'create') {
      if (config.RAYATO_MODE !== 'orders' && t.pay === 'UPI / QR')
        return reply({ error: 'UPI is unavailable in test mode. Choose Card or cash.' }, 409)
      if (data.amount !== undefined && data.amount !== amount)
        return reply({ error: 'Amount does not match the order.' }, 400)
      if (
        t.status !== 'Accepted' ||
        !['Ready', 'Prepared', 'Declined'].includes(t.payment || '') ||
        t.capture
      )
        return conflict()
      if (!t.gatewayOrder) {
        if (t.payment !== 'Ready') return conflict()
        t.payment = 'Creating'
        t.merchantKey = cfg.key
        if (!(await save())) return conflict()
        try {
          await start(cfg, t)
        } catch (e) {
          // Only a definitive authentication rejection is safe to unlock.
          if (e instanceof GatewayError && e.status === 401) {
            t.payment = 'Ready'
            delete t.merchantKey
            if (!(await save())) return conflict()
            throw e
          }
          return reply({ error: 'Order creation unconfirmed. Use Check status. Do not pay again.' }, 500)
        }
      } else {
        const changed = await check(cfg, t)
        if (t.capture || t.duplicate || !['Prepared', 'Declined'].includes(t.payment || '')) {
          if (changed) await save()
          return conflict()
        }
      }
      t.checkoutAt = Date.now()
      t.payment = 'Checking'
      if (!(await save())) return conflict()
    } else {
      if (!(await verify(cfg, t, data)))
        return reply({ error: 'Payment signature invalid. Check status.' }, 400)
      if ((await check(cfg, t)) && !(await save())) return conflict()
    }
    if (mode === 'create') return reply({ order_id: t.gatewayOrder, amount, currency: 'INR' })
    if (t.duplicate || t.capture !== data.razorpay_payment_id || t.payment !== 'Paid')
      return reply(
        { success: false, error: 'Payment awaiting confirmation. Check status before retrying.' },
        202,
      )
    return reply({ success: true })
  } catch (e) {
    if (e instanceof GatewayError) return reply({ error: e.message }, e.status)
    if (e instanceof SyntaxError || e instanceof RangeError)
      return reply({ error: 'Invalid request or amount below ₹1.' }, 400)
    return reply({ error: 'Gateway unavailable. Check payment status.' }, 500)
  }
}
