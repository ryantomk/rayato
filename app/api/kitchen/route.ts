import { env, currentUser, readKitchen, writeKitchen } from '../../runtime'
import { defaults, initial, requestSchema, update, type Kitchen } from '../../kitchen'
import { kitchenOwner, settings, check, signed } from './razor'

export const dynamic = 'force-dynamic'
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
async function handle(req: Request) {
  const config = env as unknown as Parameters<typeof settings>[0]
  const real = (config as { RAYATO_MODE?: string }).RAYATO_MODE === 'orders'
  const hook = req.method === 'POST' && new URL(req.url).searchParams.has('webhook')
  const user = hook ? null : await currentUser(true)
  const visitor = !!user?.guest
  const actor = hook ? config.RAYATO_TEST_OWNER : user?.userId || null
  const publicRead = req.method === 'GET' && new URL(req.url).searchParams.has('menu')
  if (!actor && !publicRead) return reply({ error: 'Sign in to continue.' }, 401)
  const owner = config.RAYATO_TEST_OWNER
  const invited = !visitor && !!actor && !!kitchenOwner(config, actor)
  const manager = !visitor && !!owner && owner === actor
  if (!owner)
    return req.method === 'GET'
      ? reply({
          ...initial(),
          real,
          guest: visitor || !actor,
          tester: visitor ? undefined : actor,
          manager: false,
        })
      : reply({ error: 'Kitchen not configured.' }, 403)
  const cfg = settings(config, owner)
  let eventType = '',
    orderId = '',
    paymentId = '',
    eventId = ''
  if (hook) {
    if (Number(req.headers.get('Content-Length') || 0) > 65536) return reply({}, 413)
    const raw = await req.arrayBuffer()
    if (
      !cfg?.hook ||
      raw.byteLength > 65536 ||
      !(await signed(raw, req.headers.get('x-razorpay-signature') || '', cfg.hook))
    )
      return reply({}, 403)
    eventId = req.headers.get('x-razorpay-event-id') || ''
    if (!eventId || eventId.length > 128) return reply({}, 400)
    const event = JSON.parse(new TextDecoder().decode(raw))
    eventType = event.event
    orderId = event.payload?.payment?.entity?.order_id
    paymentId = event.payload?.refund?.entity?.payment_id
    if (!['payment.captured', 'order.paid', 'payment.failed', 'refund.processed'].includes(eventType))
      return reply({})
    if (!orderId && !paymentId) return reply({}, 400)
  }
  if (hook && cfg) {
    const started = Date.now()
    const retry = (reason: string) => {
      console.warn('Rayato webhook deferred', eventType, reason)
      return reply({}, 503)
    }
    let stage = 'read'
    try {
      // Re-read on revision conflicts. Reuse verification only for an unchanged ticket.
      let before = ''
      let verified: Kitchen['tickets'][number] | undefined
      for (let attempt = 0; attempt < 3; attempt++) {
        stage = 'read'
        const latest = await readKitchen()
        if (!latest) return retry('missing kitchen')
        const index = latest.tickets.findIndex((x) =>
          orderId ? x.gatewayOrder === orderId : x.capture === paymentId,
        )
        const t = latest.tickets[index]
        if (!t) {
          if (attempt || latest.tickets.some((x) => x.payment === 'Creating'))
            return retry('order pending')
          console.warn('Rayato webhook unmatched', eventType)
          return reply({})
        }
        if (t.events?.includes(eventId)) return reply({})
        stage = 'verification'
        const snapshot = JSON.stringify(t)
        if (!verified || snapshot !== before) {
          if (attempt && Date.now() - started > 3000) return retry('verification budget')
          before = snapshot
          await check(cfg, t)
          verified = t
        }
        if (['payment.captured', 'order.paid'].includes(eventType) && !verified.capture)
          return retry('capture pending')
        if (eventType === 'refund.processed' && !verified.refunded) return retry('refund pending')
        latest.tickets[index] = { ...verified, events: [...(t.events || []).slice(-99), eventId] }
        stage = 'write'
        const old = latest.revision++
        if (await writeKitchen(latest, old)) {
          console.info('Rayato webhook saved', eventType, 'conflicts', attempt)
          return reply({})
        }
        if (Date.now() - started > 3500) break
      }
      return retry('revision conflict')
    } catch {
      return retry(stage)
    }
  }
  const existing = await readKitchen()
  const k = existing ?? initial()
  if (k.stock.length === 6) {
    const fresh = initial()
    k.stock = fresh.stock
    k.prices = fresh.prices
    k.tickets.forEach((t) => {
      if (t.lines.length) t.legacy = true
    })
  }
  k.profile = { ...defaults, ...k.profile }
  const ai = !!process.env.RAYATO_AI_MODEL
  const menuData = {
    ai,
    real,
    prices: k.prices,
    stock: k.stock,
    profile: k.profile,
    posts: k.posts,
    reviews: k.reviews
      .filter((r) => r.visible)
      .map(({ id, rating, body }) => ({ id, rating, body, visible: true })),
  }
  const returning = !!actor && k.tickets.some((t) => t.buyer === actor)
  if (!actor || (!invited && !k.profile.open && !returning)) {
    if (req.method !== 'GET') return reply({ error: 'Owner access required.' }, 403)
    return reply(
      publicRead
        ? {
            ...initial(),
            ...menuData,
            guest: visitor || !actor,
            manager: false,
            tester: visitor ? undefined : actor || undefined,
          }
        : { tester: visitor ? undefined : actor, manager: false },
    )
  }
  if (req.method === 'POST') {
    if (req.headers.get('x-rayato') !== 'preview' || req.headers.get('sec-fetch-site') === 'cross-site')
      return reply({ error: 'Invalid request' }, 403)
    if (Number(req.headers.get('content-length')) > 6000)
      return reply({ error: 'Request too long.' }, 413)
    const body = await req.text()
    if (body.length > 6000) return reply({ error: 'Please shorten your entry.' }, 413)
    let parsed
    try {
      parsed = JSON.parse(body)
    } catch {
      return reply({ error: 'Invalid request.' }, 400)
    }
    const input = requestSchema.safeParse(parsed)
    if (!input.success) return reply({ error: 'Check the fields and try again.' }, 400)
    let changed
    const a = input.data.change
    if (visitor) {
      if (a.action === 'review') return reply({ error: 'Sign in to review.' }, 403)
      if (a.action === 'order' || a.action === 'book') {
        if (!a.phone || (a.action === 'order' && !a.name))
          return reply({ error: 'Enter your name and mobile number.' }, 400)
        const recent = k.tickets.filter(
          (t) => t.buyer?.startsWith('guest:') && Date.parse(t.created) > Date.now() - 600000,
        )
        if (
          !k.keys.includes(input.data.key) &&
          (recent.length >= 30 || recent.filter((t) => t.buyer === actor).length >= 5)
        )
          return reply({ error: 'Too many guest requests. Please wait or call the kitchen.' }, 429)
      }
    }
    // For new requests, revalidate against the latest menu. Never rebase staff edits.
    if (['order', 'book', 'review'].includes(a.action)) input.data.revision = k.revision
    if (!manager) {
      const own = k.tickets.find((t) => t.id === ('id' in a ? a.id : '') && t.buyer === actor)
      const cancel = a.action === 'status' && a.status === 'Cancelled' && own?.status === 'Requested'
      if (!cancel && !(a.action === 'payment' && a.event === 'check')) {
        if (!['order', 'book', 'review'].includes(a.action) || (!invited && !k.profile.open))
          return reply({ error: 'This action is unavailable.' }, 403)
        if (
          a.action !== 'review' &&
          k.tickets.filter((t) => t.buyer === actor && t.status === 'Requested').length >= 3
        )
          return reply({ error: 'Wait for a kitchen decision or cancel a pending request.' }, 409)
        if (
          a.action === 'review' &&
          k.reviews.some((r) => (r as { buyer?: string }).buyer === actor && !r.visible)
        )
          return reply({ error: 'Your last review is still awaiting approval.' }, 409)
      }
    }
    if (
      (a.action === 'order' || a.action === 'book') &&
      k.tickets.some((t) => t.id === input.data.key) &&
      !k.keys.includes(input.data.key)
    )
      return reply({ error: 'Request already saved. Check My account.' }, 409)
    if (real && (a.action === 'order' || a.action === 'book') && (!a.phone || !k.profile.open))
      return reply({ error: 'Check your phone number and ordering availability.' }, 409)
    if (!real && a.action === 'order' && a.pay === 'UPI / QR')
      return reply({ error: 'UPI is unavailable in test mode. Choose Card or cash.' }, 409)
    if (a.action === 'order' && !cfg && ['Card', 'UPI / QR'].includes(a.pay))
      return reply({ error: 'Online payments are paused. Choose an available pay-later method.' }, 409)

    if (a.action === 'status' && a.status === 'Cancelled') {
      const t = k.tickets.find((x) => x.id === a.id)
      if (t?.payment === 'Expired') {
        if (
          !manager ||
          !cfg ||
          !t.gatewayOrder ||
          t.capture ||
          t.duplicate ||
          t.status !== 'Accepted' ||
          input.data.revision !== k.revision
        )
          return reply({ error: 'Refresh before cancelling.' }, 409)
        await check(cfg, t)
        if (t.payment !== 'Expired') {
          const previous = k.revision++
          if (!(await writeKitchen(k, previous)))
            return reply({ error: 'Refresh and check payment again.' }, 409)
          return reply({ error: 'Payment changed. Stock is still reserved. Review the order.' }, 409)
        }
      }
    }
    if (a.action === 'payment' && a.event === 'check') {
      if (!cfg || input.data.revision !== k.revision || k.keys.includes(input.data.key))
        return reply({ error: 'Refresh before checking this payment.' }, 409)
      const t = k.tickets.find((x) => x.id === a.id)
      if (!t || (!manager && t.buyer !== actor)) return reply({ error: 'Order missing.' }, 404)
      changed = await check(cfg, t)
      if (changed) {
        k.revision++
        k.keys = [...k.keys.slice(-499), input.data.key]
      }
    } else
      try {
        changed = update(k, input.data)
      } catch (e) {
        return reply({ error: (e as Error).message }, 409)
      }
    if (changed) {
      if (a.action === 'order' || a.action === 'book') k.tickets[0].buyer = actor
      if (a.action === 'review') Object.assign(k.reviews[0], { buyer: actor })
      if (!(await writeKitchen(k, input.data.revision, !existing)))
        return reply({ error: 'Updated on another screen. Reload to check the latest status.' }, 409)
    }
  }
  if (!manager) {
    const tickets = k.tickets
      .filter((t) => t.buyer === actor)
      .map((t) => ({
        ...t,
        buyer: undefined,
        events: undefined,
        capture: undefined,
        merchantKey: undefined,
        duplicate: t.duplicate ? 'Review' : undefined,
      }))
    return reply({
      ...initial(),
      ...menuData,
      revision: k.revision,
      tickets,
      testKey: cfg?.key,
      customer: true,
      guest: visitor,
      canOrder: invited || k.profile.open,
      manager: false,
    })
  }
  return reply({
    ...k,
    ai,
    real,
    reviews: k.reviews.map((r) => ({ ...r, buyer: undefined })),
    tickets: k.tickets.map((t) => ({
      ...t,
      buyer: t.buyer && t.buyer !== owner ? 'customer' : undefined,
      events: undefined,
    })),
    testKey: cfg?.key,
    manager: true,
  })
}
async function safe(req: Request) {
  try {
    return await handle(req)
  } catch {
    return reply({ error: 'Kitchen unavailable. Refresh to check your changes.' }, 503)
  }
}
export { safe as GET, safe as POST }
