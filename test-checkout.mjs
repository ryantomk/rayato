import { registerHooks } from 'node:module'
import { createHmac } from 'node:crypto'
import assert from 'node:assert/strict'
const ticket = { id: 'one', status: 'Accepted', total: 276.15, payment: 'Ready' }
let state = JSON.stringify({ revision: 0, tickets: [ticket] })
globalThis.fixture = {
  RAYATO_TEST_OWNER: 'tester',
  RAZORPAY_KEY_ID: 'rzp_test_fake',
  RAZORPAY_KEY_SECRET: 'fixture',
  RAZORPAY_WEBHOOK_SECRET: 'webhook',
}
globalThis.readState = async () => JSON.parse(state)
let conflicts = 0
globalThis.writeState = async (k, revision) => {
  if (conflicts > 0) {
    conflicts--
    const concurrent = JSON.parse(state)
    concurrent.revision++
    concurrent.stock[0] = 7
    state = JSON.stringify(concurrent)
    return false
  }
  if (JSON.parse(state).revision !== revision) return false
  state = JSON.stringify(k)
  return true
}
registerHooks({
  resolve(name, ctx, next) {
    const mock = name.endsWith('/runtime')
      ? 'export const env=globalThis.fixture;export const currentUser=async()=>globalThis.currentUser;export const readKitchen=globalThis.readState; export const writeKitchen=globalThis.writeState'
      : null
    if (mock) return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(mock) }
    return next(/\/(checkout|razor|kitchen)$/.test(name) ? name + '.ts' : name, ctx)
  },
})
globalThis.currentUser = { userId: 'tester' }
const { POST: create } = await import('./app/api/create-order/route.ts')
const { POST: verify } = await import('./app/api/verify-payment/route.ts')
const call = (fn, data = {}) =>
  fn(
    new Request('https://example.org', {
      method: 'POST',
      headers: { 'X-Rayato': 'preview' },
      body: JSON.stringify({ ticket: 'one', ...data }),
    }),
  )
let captured = false
global.fetch = async (url, init) =>
  Response.json(
    init.body
      ? { id: 'order_one', ...JSON.parse(init.body) }
      : {
          items: [
            {
              id: 'pay_one',
              order_id: 'order_one',
              currency: 'INR',
              amount: 27615,
              captured,
              amount_refunded: 0,
              status: captured ? 'captured' : 'authorized',
            },
          ],
        },
  )
assert.equal((await call(create, { amount: 10 })).status, 400)
assert.deepEqual(await (await call(create)).json(), {
  order_id: 'order_one',
  currency: 'INR',
  amount: 27615,
})
assert.equal((await call(create)).status, 409)
assert.equal((await call(verify)).status, 400)
const callback = {
  razorpay_order_id: 'order_one',
  razorpay_payment_id: 'pay_one',
  razorpay_signature: createHmac('sha256', 'fixture').update('order_one|pay_one').digest('hex'),
}
assert.equal((await call(verify, { ...callback, razorpay_signature: '0'.repeat(64) })).status, 400)
assert.equal((await call(verify, callback)).status, 202)
assert.equal(JSON.parse(state).tickets[0].payment, 'Checking')
captured = true
for (let i = 0; i < 2; i++)
  assert.deepEqual(await (await call(verify, callback)).json(), { success: true })
assert.equal(JSON.parse(state).tickets[0].payment, 'Paid')
assert.equal(JSON.parse(state).revision, 3)
console.log('Both API routes passed with simulated storage, identity and Razorpay')
const kitchen = await import('./app/api/kitchen/route.ts')
const { initial } = await import('./app/kitchen.ts')
state = JSON.stringify(initial())
const get = () => kitchen.GET(new Request('https://example.org/api/kitchen'))
const before = state
globalThis.currentUser = null
assert.equal((await get()).status, 401)
globalThis.currentUser = { userId: 'visitor' }
assert.deepEqual(await (await get()).json(), { manager: false, tester: 'visitor' })
for (const action of ['status', 'payment', 'order', 'edit', 'moderate', 'post']) {
  const res = await call(kitchen.POST, {
    key: crypto.randomUUID(),
    revision: 0,
    change: { action, status: 'Accepted', id: crypto.randomUUID() },
  })
  assert.equal(res.status, 403)
}
assert.equal((await call(create)).status, 400)
assert.equal((await call(verify, callback)).status, 400)
assert.equal(state, before)
globalThis.currentUser = { userId: 'tester' }
assert.equal((await (await get()).json()).manager, true)
delete fixture.RAYATO_TEST_OWNER
assert.equal((await (await get()).json()).manager, false)
console.log('Anonymous, unlisted, designated and unconfigured access checks passed')
fixture.RAYATO_TEST_OWNER = 'tester'
const reset = () => {
  state = JSON.stringify({ ...initial(), tickets: [{ ...ticket }] })
}
reset()
let calls = 0
global.fetch = async (url, init) => Response.json({ ...JSON.parse(init.body), id: 'order_' + ++calls })
assert.deepEqual(
  (await Promise.all([call(create), call(create)])).map((r) => r.status).sort(),
  [200, 409],
)
assert.equal(calls, 1)
reset()
calls = 0
global.fetch = async () => {
  calls++
  throw Error()
}
assert.equal((await call(create)).status, 500)
assert.equal((await call(create)).status, 409)
assert.equal(calls, 1)
const { check, settings } = await import('./app/api/kitchen/razor.ts')
const cfg = settings(fixture, 'tester')
const t = JSON.parse(state).tickets[0]
let items = []
global.fetch = async (url) =>
  Response.json({
    items: url.includes('?receipt=one')
      ? [
          {
            receipt: 'one',
            id: 'order_one',
            currency: 'INR',
            amount: 27615,
            attempts: 0,
            status: 'created',
          },
        ]
      : items,
  })
await check(cfg, t)
assert.equal(t.payment, 'Prepared')
t.payment = 'Checking'
await check(cfg, t)
assert.equal(t.payment, 'Checking')
state = JSON.stringify({ ...initial(), tickets: [t] })
const hook = (sig, id = 'first', event = 'payment.captured') => {
  const body = JSON.stringify({
    event,
    payload: { payment: { entity: { order_id: 'order_one' } } },
  })
  return kitchen.POST(
    new Request('https://example.org/api/kitchen?webhook=1', {
      method: 'POST',
      body,
      headers: {
        'x-razorpay-signature': sig || createHmac('sha256', 'webhook').update(body).digest('hex'),
        'x-razorpay-event-id': id,
      },
    }),
  )
}
assert.equal((await hook('bad')).status, 403)
assert.equal((await hook()).status, 503)
const payment = {
  id: 'pay_one',
  order_id: 'order_one',
  currency: 'INR',
  amount: 27615,
  captured: true,
  status: 'captured',
  amount_refunded: 0,
}
items = [payment]
assert.equal((await hook()).status, 200)
assert.equal(JSON.parse(state).tickets[0].payment, 'Paid')
const saved = state
assert.equal((await hook()).status, 200)
assert.equal(state, saved)
const deliveries = await Promise.all([
  hook(null, 'second'),
  hook(null, 'third', 'order.paid'),
  hook(null, 'second'),
])
assert.deepEqual(
  deliveries.map((r) => r.status),
  [200, 200, 200],
)
const reconciled = JSON.parse(state)
assert.deepEqual(reconciled.tickets[0].events.sort(), ['first', 'second', 'third'])
assert.equal(reconciled.revision, JSON.parse(saved).revision + 2)
assert.equal(reconciled.tickets[0].payment, 'Paid')
console.log('Concurrent signed webhooks and duplicate delivery passed')
conflicts = 1
assert.equal((await hook(null, 'contended')).status, 200)
assert.equal(JSON.parse(state).stock[0], 7)
assert.equal(JSON.parse(state).tickets[0].events.at(-1), 'contended')
conflicts = 3
assert.equal((await hook(null, 'deferred')).status, 503)
assert.equal(conflicts, 0)
assert.equal(JSON.parse(state).tickets[0].events.includes('deferred'), false)
assert.equal((await hook(null, 'deferred')).status, 200)
payment.amount_refunded = 100
await check(cfg, t)
assert.equal(t.payment, 'Partially refunded')
payment.amount_refunded = 0
await check(cfg, t)
assert.equal(t.payment, 'Partially refunded')
payment.amount_refunded = 27615
await check(cfg, t)
assert.equal(t.payment, 'Refunded')
console.log('Concurrency, timeout, receipt recovery, webhook replay and refund checks passed')
fixture.RAYATO_TEST_CUSTOMERS = 'buyer,buyer2'
globalThis.currentUser = { userId: 'buyer' }
state = JSON.stringify(initial())
const change = (change, revision = 0) =>
  call(kitchen.POST, { revision, key: crypto.randomUUID(), change })
{
  const { paymentGroup } = await import('./app/kitchen.ts')
  const savedState = state
  const id = crypto.randomUUID()
  const close = { action: 'closeRefund', id }
  const refunded = { ...t, id, buyer: 'buyer', status: 'Accepted', lines: [1], reserved: true }
  assert.equal(paymentGroup(refunded), 'Needs attention')
  assert.equal(paymentGroup({ ...refunded, payment: 'Due' }), 'Active payments')
  assert.equal(
    paymentGroup({ ...refunded, status: 'Completed', payment: 'Collected' }),
    'Payment history',
  )
  assert.equal(paymentGroup({ ...refunded, status: 'Completed', duplicate: 'other' }), 'Needs attention')
  const mock = (changes) => JSON.stringify({ ...initial(), tickets: [{ ...refunded, ...changes }] })
  state = mock({})
  assert.equal((await change(close)).status, 403)
  globalThis.currentUser = { userId: 'tester' }
  for (const patch of [
    { refunded: 1 },
    { payment: 'Paid' },
    { duplicate: 'other' },
    { capture: undefined },
    { payment: 'Partially refunded' },
  ]) {
    state = mock(patch)
    assert.equal((await change(close)).status, 409)
  }
  state = mock({})
  assert.equal((await change(close)).status, 200)
  const done = JSON.parse(state)
  assert.deepEqual(done.stock, initial().stock)
  assert.equal(done.tickets[0].payment, 'Refunded')
  assert.equal(done.tickets[0].status, 'Closed')
  assert.equal(paymentGroup(done.tickets[0]), 'Payment history')
  assert.equal((await change(close, 1)).status, 409)
  state = savedState
  globalThis.currentUser = { userId: 'buyer' }
  console.log('Owner-only refund closure, inventory and payment groups passed')
}
const order = {
  action: 'order',
  kind: 'Pickup',
  details: 'Test',
  lines: initial().stock.map((_, i) => +(i === 0)),
  total: 276.15,
  pay: 'Card',
}
delete fixture.RAZORPAY_WEBHOOK_SECRET
assert.equal((await change(order)).status, 409)
fixture.RAZORPAY_WEBHOOK_SECRET = 'webhook'
assert.equal((await change({ ...order, pay: 'UPI / QR' })).status, 409)
const result = await change(order)
assert.equal(result.status, 200)
const mine = await result.json()
assert.equal(mine.tickets.length, 1)
const accept = { action: 'status', id: mine.tickets[0].id, status: 'Accepted' }
assert.equal((await change(accept, 1)).status, 403)
globalThis.currentUser = { userId: 'tester' }
assert.equal((await change(accept, 1)).status, 200)
{
  const original = state,
    priorFetch = global.fetch
  const kitchenState = JSON.parse(state)
  const held = kitchenState.stock[0]
  globalThis.currentUser = { userId: 'buyer' }
  kitchenState.tickets[0].pay = 'UPI / QR'
  state = JSON.stringify(kitchenState)
  const denied = await call(create, { ticket: accept.id })
  assert.equal(denied.status, 409)
  assert.match((await denied.json()).error, /UPI is unavailable/)
  globalThis.currentUser = { userId: 'tester' }
  const old = Date.now() - 3600000
  Object.assign(kitchenState.tickets[0], {
    gatewayOrder: 'order_one',
    payment: 'Checking',
    created: new Date(old).toISOString(),
    pay: 'UPI / QR',
  })
  state = JSON.stringify(kitchenState)
  let attempts = []
  let gateway = {
    id: 'order_one',
    receipt: accept.id,
    currency: 'INR',
    amount: 27615,
    amount_paid: 0,
    amount_due: 27615,
    attempts: 0,
    status: 'created',
    created_at: Math.floor(old / 1000),
  }
  global.fetch = async (url) => Response.json(url.endsWith('/payments') ? { items: attempts } : gateway)
  const recheck = { action: 'payment', event: 'check', id: accept.id }
  const cancel = { ...accept, status: 'Cancelled' }
  const submit = async (action) => (await change(action, JSON.parse(state).revision)).status
  const current = () => JSON.parse(state).tickets[0]
  gateway.amount_paid = 100
  assert.equal(await submit(recheck), 200)
  assert.equal(current().payment, 'Checking')
  gateway.amount_paid = 0
  assert.equal(await submit(recheck), 200)
  assert.equal(current().payment, 'Expired')
  const expired = state
  assert.equal(JSON.parse(state).stock[0], held)
  globalThis.currentUser = { userId: 'buyer' }
  assert.equal(await submit(cancel), 403)
  assert.equal((await call(create, { ticket: accept.id })).status, 409)
  globalThis.currentUser = { userId: 'tester' }
  attempts = [{ ...payment, status: 'authorized', captured: false, amount_refunded: 0 }]
  assert.equal(await submit(cancel), 409)
  assert.equal(current().payment, 'Checking')
  assert.equal(JSON.parse(state).stock[0], held)
  state = expired
  attempts = [{ ...payment, amount_refunded: 0 }]
  assert.equal(await submit(cancel), 409)
  assert.equal(current().payment, 'Paid')
  assert.equal(JSON.parse(state).stock[0], held)
  state = expired
  attempts = []
  assert.equal(await submit(cancel), 200)
  assert.equal(current().status, 'Cancelled')
  assert.equal(await submit(cancel), 409)
  assert.equal(JSON.parse(state).stock[0], held + 1)
  attempts = [{ ...payment, amount_refunded: 0 }]
  assert.equal((await hook(null, 'late')).status, 200)
  assert.equal(current().payment, 'Refund due')
  assert.equal(JSON.parse(state).stock[0], held + 1)
  state = original
  global.fetch = priorFetch
  console.log(
    'Abandoned UPI, pending authorization, cancellation race, single restock and late capture passed',
  )
}
assert.equal((await call(create, { ticket: accept.id })).status, 400)
globalThis.currentUser = { userId: 'buyer2' }
assert.equal((await (await get()).json()).tickets.length, 0)
assert.equal((await call(create, { ticket: accept.id })).status, 400)
globalThis.currentUser = { userId: 'buyer' }
assert.equal((await (await get()).json()).tickets[0].payment, 'Ready')
console.log('Paused checkout, shared kitchen and buyer isolation checks passed')

globalThis.currentUser = { userId: 'tester' }
for (const status of [401, 429, 500]) {
  reset()
  global.fetch = async () => new Response(null, { status })
  assert.equal((await call(create)).status, status === 401 ? 401 : 500)
  const attempt = JSON.parse(state).tickets[0]
  assert.equal(attempt.payment, status === 401 ? 'Ready' : 'Creating')
  if (status === 401) assert.equal(attempt.merchantKey, undefined)
}
for (const total of [0, 0.99, 0.999, 1.001, '1', null]) {
  state = JSON.stringify({ ...initial(), tickets: [{ ...ticket, total }] })
  assert.equal((await call(create)).status, 400)
}
reset()
global.fetch = async () => new Response('invalid json')
assert.equal((await call(create)).status, 500)
assert.equal((await call(create)).status, 409)
console.log('Gateway HTTP status, malformed response and strict paise validation passed')
// Verified customers can use public menus, but cannot read private contact details or other people's requests.
globalThis.currentUser = { userId: 'tester' }
fixture.RAYATO_MODE = 'orders'
assert.equal(settings(fixture, 'tester'), null)
assert.equal(settings({ ...fixture, RAZORPAY_KEY_ID: 'rzp_live_example' }, 'tester'), null)
state = JSON.stringify(initial())
const profile = { ...initial().profile, open: true }
assert.equal((await change({ action: 'settings', profile })).status, 200)
globalThis.currentUser = { userId: 'outside' }
assert.equal((await change({ action: 'settings', profile })).status, 403)
const cod = { ...order, pay: 'Cash at restaurant' }
assert.equal((await change(cod)).status, 409)
const ownOrder = await (await change({ ...cod, phone: '9000000000' })).json()
assert.equal(ownOrder.tickets.length, 1)
assert.equal(ownOrder.tickets[0].buyer, undefined)
assert.equal((await change({ action: 'review', rating: 4, body: 'Sample review' })).status, 200)
globalThis.currentUser = null
const menu = async () =>
  await (await kitchen.GET(new Request('https://example.org/api/kitchen?menu=1'))).json()
const guest = await menu()
assert.equal(guest.guest, true)
assert.deepEqual(guest.tickets, [])
assert.deepEqual(guest.reviews, [])
assert.equal(JSON.stringify(guest).includes('9000000000'), false)
globalThis.currentUser = { userId: 'tester' }
const all = await (await get()).json()
assert.equal(all.reviews.length, 1)
assert.equal((await change({ action: 'moderate', id: all.reviews[0].id }, all.revision)).status, 200)
globalThis.currentUser = null
assert.equal((await menu()).reviews[0].body, 'Sample review')
console.log('Cash launch guard, owner-only settings, public privacy and review moderation passed')

fixture.RAYATO_MODE = 'test'
state = JSON.stringify({ ...initial(), profile })
const firstGuest = { userId: 'guest:one', guest: true }
const secondGuest = { userId: 'guest:two', guest: true }
const guestOrder = { ...order, name: 'Sample', phone: '9000000000' }
globalThis.currentUser = firstGuest
assert.equal((await change(order)).status, 400)
const placed = await (await change(guestOrder)).json()
assert(placed.guest && placed.customer && !placed.manager)
assert(!JSON.stringify(placed).includes(firstGuest.userId))
const guestId = placed.tickets[0].id
const guestStatus = (status) => ({ action: 'status', status, id: guestId })
assert.equal((await change(guestStatus('Accepted'), 1)).status, 403)
assert.equal((await change({ action: 'settings', profile }, 1)).status, 403)
assert.equal((await change({ action: 'review', rating: 5, body: 'Test' }, 1)).status, 403)
globalThis.currentUser = secondGuest
assert.deepEqual((await menu()).tickets, [])
assert.equal((await change(guestStatus('Cancelled'), 1)).status, 403)
globalThis.currentUser = { userId: 'tester' }
assert.equal((await change(guestStatus('Accepted'), 1)).status, 200)
globalThis.currentUser = secondGuest
assert.equal((await call(create, { ticket: guestId })).status, 400)
assert.equal((await call(verify, { ...callback, ticket: guestId })).status, 400)
globalThis.currentUser = firstGuest
global.fetch = async (_, init) =>
  Response.json(
    init.body
      ? { ...JSON.parse(init.body), id: 'order_one' }
      : { items: [{ ...payment, amount_refunded: 0 }] },
  )
assert.equal((await call(create, { ticket: guestId })).status, 200)
assert.equal((await call(verify, { ...callback, ticket: guestId })).status, 200)
assert.equal((await menu()).tickets[0].payment, 'Paid')
globalThis.currentUser = { userId: 'tester' }
assert.equal(
  (
    await change(
      { action: 'settings', profile: { ...profile, open: false } },
      JSON.parse(state).revision,
    )
  ).status,
  200,
)
globalThis.currentUser = firstGuest
assert.equal((await menu()).tickets.length, 1)
assert.equal((await change(guestOrder)).status, 403)
console.log('Guest order isolation, owner restrictions, checkout verification and pause passed')
