import assert from 'node:assert/strict'
import { tableFor, menu, dishes, chest, bill, initial, requestSchema, update } from './app/kitchen.ts'
const k = initial()
function send(change, key = crypto.randomUUID(), revision = k.revision) {
  return update(k, requestSchema.parse({ change, key, revision }))
}
const order = {
  action: 'order',
  details: 'Test',
  lines: dishes.map((_, i) => (i === 0 ? 1 : 0)),
  total: 276.15,
  kind: 'Delivery',
  pay: 'Cash on delivery',
}
const key = crypto.randomUUID()
assert.throws(() => send({ ...order, total: 0 }))
assert(send(order, key))
assert(!send(order, key, 0))
assert.throws(() => send(order, crypto.randomUUID(), 0))
assert.equal(k.stock[0], 20)
send({ action: 'status', id: key, status: 'Cancelled' })
assert.equal(k.stock[0], 20)
assert.throws(() => send({ action: 'status', id: key, status: 'Cancelled' }))
const book = { action: 'book', details: 'Test', seats: 2, slot: '2099-12-25T18:30' }
assert.throws(() => send({ ...book, slot: '2000-01-01T12:00' }))
{
  const tables = initial()
  tables.profile.small = 10
  tables.profile.large = 8
  const apply = (change) =>
    update(tables, requestSchema.parse({ key: crypto.randomUUID(), revision: tables.revision, change }))
  const reserve = (seats) => {
    apply({ ...book, seats })
    const id = tables.tickets[0].id
    apply({ action: 'status', status: 'Accepted', id })
    return id
  }
  for (let n = 0; n < 8; n++) reserve(6)
  assert.throws(() => apply({ ...book, seats: 6 }))
  for (let n = 0; n < 10; n++) reserve(2)
  assert.equal(tableFor(tables, book.slot, 1), 0)
  assert.equal(tableFor(tables, '2099-12-25T20:00', 6), 6)
  const complete = { action: 'status', id: tables.tickets.at(-1).id, status: 'Completed' }
  const now = Date.now
  try {
    Date.now = () => Date.parse(book.slot + '+05:30') - 1
    assert.throws(() => apply(complete), /scheduled start/)
    Date.now = () => Date.parse(book.slot + '+05:30')
    apply(complete)
    assert.equal(tableFor(tables, book.slot, 6), 0)
  } finally {
    Date.now = now
  }
  apply({ ...complete, id: tables.tickets.at(-2).id, status: 'Cancelled' })
  assert.equal(tableFor(tables, book.slot, 6), 6)
  console.log('Full capacity, IST completion boundary, completed slot hold and cancellation passed')
}
k.profile.small = 1
k.profile.large = 0
send(book)
send(book)
send({ action: 'status', id: k.tickets[0].id, status: 'Accepted' })
assert.throws(() => send({ action: 'status', id: k.tickets[1].id, status: 'Accepted' }))
send({ action: 'edit', index: 0, stock: 0, price: 263 })
assert.throws(() => send(order))
console.log('Kitchen checks passed')
assert.deepEqual(
  menu.map((g) => g.items.length),
  [11, 2, 4, 7, 4, 8, 10, 3, 4],
)
assert.equal(chest, 75)
assert.equal(new Set(dishes.map((d) => d[0])).size, 76)
const reference = [
  263,
  526,
  288,
  576,
  288,
  576,
  288,
  576,
  297,
  594,
  368,
  736,
  478,
  956,
  272,
  544,
  272,
  544,
  263,
  526,
  179,
  464,
  928,
  1856,
  265,
  530,
  370,
  740,
  225,
  450,
  395,
  770,
  185,
  370,
  185,
  370,
  185,
  370,
  175,
  349,
  175,
  349,
  165,
  330,
  165,
  330,
  40,
  50,
  50,
  50,
  90,
  90,
  90,
  90,
  90,
  90,
  90,
  110,
  ...Array(10).fill(100),
  85,
  90,
  225,
  25,
  25,
  25,
  15,
  40,
]
assert.deepEqual(initial().prices, reference)
for (let i = 0; i < chest; i++) {
  const state = initial(),
    lines = state.stock.map((_, j) => +(i === j))
  const change = { ...order, pay: 'UPI / QR', lines, total: (reference[i] * 105) / 100 }
  update(state, requestSchema.parse({ revision: 0, key: crypto.randomUUID(), change }))
  assert.equal(state.stock[i], 20)
  update(
    state,
    requestSchema.parse({
      revision: 1,
      key: crypto.randomUUID(),
      change: { action: 'status', status: 'Accepted', id: state.tickets[0].id },
    }),
  )
  assert.equal(state.stock[i], 19)
}
const lines = initial().stock.map((_, j) => +(j === chest || j === 31))
assert.throws(() => send({ ...order, lines, total: 850.5 }))
lines[31] = 0
lines[1] = 1
assert.deepEqual(bill(lines, k.prices), { subtotal: 566, gst: 28.3, total: 594.3 })
send({ ...order, lines, total: 594.3 })
console.log('All menu prices, portions, GST and surcharge checks passed')
import { cashRule } from './app/kitchen.ts'
import { settings, signed, start, check } from './app/api/kitchen/razor.ts'
import { createHmac } from 'node:crypto'
assert.deepEqual(
  [799.99, 800, 1500, 1500.01].map((n) => cashRule('Delivery', n)),
  ['COD', 'Call', 'Call', 'Call'],
)
const multi = (n) => ({ ...order, lines: order.lines.map((x) => x * n), total: (n * 263 * 105) / 100 })
send({ action: 'edit', index: 0, stock: 20, price: 263 })
{
  const bulkKitchen = initial()
  const apply = (change) =>
    update(
      bulkKitchen,
      requestSchema.parse({ change, revision: bulkKitchen.revision, key: crypto.randomUUID() }),
    )
  apply(multi(6))
  apply({ action: 'edit', index: 0, stock: 101, price: 263 })
  assert.throws(() => apply(multi(102)))
  assert.throws(() => apply({ ...multi(101), pay: 'Card' }))
  assert.throws(() => apply({ ...multi(101), kind: 'Pickup' }))
  apply(multi(101))
  const ticket = bulkKitchen.tickets[0]
  const confirm = { action: 'status', status: 'Accepted', id: ticket.id }
  assert.throws(() => apply(confirm))
  apply({ action: 'payment', event: 'call', id: ticket.id })
  apply(confirm)
  assert.equal(ticket.payment, 'Due')
  assert.equal(bulkKitchen.stock[0], 0)
  assert.throws(() => apply({ ...confirm, status: 'Completed' }))
  apply({ action: 'payment', event: 'collect', id: ticket.id })
  apply({ ...confirm, status: 'Completed' })
  assert.equal(ticket.payment, 'Collected')
  console.log('Bulk COD, stock, phone confirmation and collection checks passed')
}
send(multi(3))
let id = k.tickets[0].id
const status = (status) => send({ action: 'status', status, id })
const pay = (event) => send({ action: 'payment', id, event })
assert.throws(() => status('Accepted'))
pay('call')
status('Accepted')
assert.throws(() => status('Completed'))
pay('collect')
status('Completed')
send({ ...multi(6), pay: 'UPI / QR' })
id = k.tickets[0].id
assert.throws(() => pay('success'))
status('Accepted')
assert.throws(() => pay('pending'))
k.tickets[0].payment = 'Creating'
assert.throws(() => status('Cancelled'))
assert.throws(() => status('Completed'))
assert.throws(() => pay('decline'))
assert.throws(() => pay('success'))
k.tickets[0].payment = 'Paid'
status('Cancelled')
assert.equal(k.tickets[0].payment, 'Refund due')
assert.throws(() => pay('refund'))
const env = {
  RAYATO_TEST_OWNER: 'fixture',
  RAZORPAY_KEY_ID: 'rzp_test_fixture',
  RAZORPAY_KEY_SECRET: 'fixture',
  RAZORPAY_WEBHOOK_SECRET: 'webhook',
}
assert.equal(settings({ ...env, RAZORPAY_KEY_ID: 'rzp_live_example' }, 'fixture'), null)
assert.equal(settings(env, 'other'), null)
const sig = createHmac('sha256', 'fixture').update('test').digest('hex')
assert(await signed('test', sig, 'fixture'))
assert(!(await signed('changed', sig, 'fixture')))
const cfg = settings(env, 'fixture')
send({ ...order, pay: 'Card' })
id = k.tickets[0].id
status('Accepted')
const t = k.tickets[0]
let items = []
global.fetch = async (_, init) =>
  Response.json(init.body ? { ...JSON.parse(init.body), id: 'order_test' } : { items })
await start(cfg, t)
assert.equal(t.payment, 'Prepared')
assert.throws(() => pay('success'))
t.payment = 'Checking'
const capture = {
  id: 'pay_test',
  currency: 'INR',
  order_id: 'order_test',
  amount: 27615,
  status: 'captured',
  captured: true,
  amount_refunded: 0,
}
items = [{ ...capture, amount: 1 }]
await assert.rejects(check(cfg, t))
items = [{ ...capture, status: 'authorized' }]
await check(cfg, t)
assert.equal(t.payment, 'Checking')
items = [capture]
assert(await check(cfg, t))
assert.equal(t.payment, 'Paid')
assert(!(await check(cfg, t)))
items.push({ ...capture, id: 'pay_other' })
await check(cfg, t)
assert.equal(t.duplicate, 'pay_other')
console.log('Payment tests passed')
assert.throws(() => status('Completed'))
assert.throws(() => status('Cancelled'))
for (const kind of ['Pickup', 'Dine-in']) {
  send({ ...multi(6), kind, pay: 'Cash at restaurant' })
  id = k.tickets[0].id
  status('Accepted')
  pay('collect')
  status('Completed')
}
import { amountOf, verify, GatewayError } from './app/api/kitchen/razor.ts'
assert.throws(() => amountOf({ total: 0.99 }))
assert.equal(amountOf({ total: 1 }), 100)
const proof = {
  razorpay_order_id: 'order_test',
  razorpay_payment_id: 'pay_test',
  razorpay_signature: createHmac('sha256', cfg.secret).update('order_test|pay_test').digest('hex'),
}
assert(await verify(cfg, t, proof))
for (const field of Object.keys(proof)) {
  assert(!(await verify(cfg, t, { ...proof, [field]: undefined })))
  assert(!(await verify(cfg, t, { ...proof, [field]: proof[field] + '0' })))
}
for (const status of [401, 500]) {
  global.fetch = async () => new Response(null, { status })
  await assert.rejects(
    start(cfg, { status: 'Accepted', payment: 'Ready', total: 1 }),
    (e) => e instanceof GatewayError && e.status === status,
  )
}
console.log('Checkout HMAC, amount and gateway errors passed')

// Test both seating pools at the owner's declared capacity.
const seating = initial()
const changeSeat = (change) =>
  update(seating, requestSchema.parse({ revision: seating.revision, key: crypto.randomUUID(), change }))
for (let i = 0; i < 18; i++) {
  const seats = i < 10 ? 2 : 6
  changeSeat({ ...book, seats })
  changeSeat({ action: 'status', id: seating.tickets[0].id, status: 'Accepted' })
  assert.equal(seating.tickets[0].tableSize, seats)
}
assert.throws(() => changeSeat(book))
assert.throws(() => changeSeat({ ...book, seats: 6 }))
changeSeat({ action: 'status', id: seating.tickets[0].id, status: 'Cancelled' })
changeSeat({ ...book, seats: 2 })
changeSeat({ action: 'status', id: seating.tickets[0].id, status: 'Accepted' })
assert.equal(seating.tickets[0].tableSize, 6)
assert.throws(() => changeSeat({ ...book, seats: 7 }))
// Two simultaneous requests can never both reserve the last portion.
const last = initial()
last.stock[0] = 1
const adjust = (change) =>
  update(last, requestSchema.parse({ revision: last.revision, key: crypto.randomUUID(), change }))
adjust(order)
adjust(order)
const acceptLast = (i) => adjust({ action: 'status', status: 'Accepted', id: last.tickets[i].id })
acceptLast(0)
assert.throws(() => acceptLast(1))
assert.equal(last.stock[0], 0)
adjust({ action: 'status', id: last.tickets[0].id, status: 'Cancelled' })
assert.equal(last.stock[0], 1)
acceptLast(1)
assert.equal(last.stock[0], 0)
console.log('18-table capacity, waitlist, cancellation and last portion checks passed')
