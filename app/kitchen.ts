import { z } from 'zod'
type Row = [string, number, number?, boolean?]
export const sections: { title: string; rows: Row[] }[] = [
  {
    title: 'Kuzhi Mandi',
    rows: [
      ['Authentic Alfaham Mandi', 263, 526],
      ['Al Fazlouf Mandi', 288, 576, true],
      ['Dynamite Mandi', 288, 576, true],
      ['Jamaican Jinn Jerk Mandi', 288, 576, true],
      ['Beef Mandi', 297, 594, true],
      ['Beef Ribs Mandi', 368, 736, true],
      ['Mutton Mandi', 478, 956, true],
      ['Peri Peri Mandi', 272, 544],
      ['BBQ Mandi', 272, 544],
      ['Masala Shawaya Mandi', 263, 526],
      ['Extra Mandi Rice', 179],
    ],
  },
  {
    title: 'New Arrivals',
    rows: [
      ['Beef Brisket Mandi', 464, 928, true],
      ['Laham Mashwi', 1856, undefined, true],
    ],
  },
  {
    title: 'Meat Only',
    rows: [
      ['Beef Ribs', 265, 530],
      ['Beef Brisket', 370, 740],
      ['Beef', 225, 450],
      ['Mutton', 395, 770],
    ],
  },
  {
    title: 'BBQ & Grills',
    rows: [
      ['Al Fazlouf', 185, 370],
      ['Dynamite', 185, 370],
      ['Jamaican Jinn Jerk', 185, 370],
      ['Peri Peri Alfaham', 175, 349],
      ['BBQ Alfaham', 175, 349],
      ['Classic Alfaham', 165, 330],
      ['Saudy Masala Shawaya', 165, 330],
    ],
  },
  {
    title: 'Lime Juice',
    rows: [
      ['Fresh Lime', 40],
      ['Pineapple Lime', 50],
      ['Grape Lime', 50],
      ['Mint Lime', 50],
    ],
  },
  {
    title: 'Juices',
    rows: [
      ['Orange Juice', 90],
      ['Pineapple Juice', 90],
      ['Watermelon Juice', 90],
      ['Grape Juice', 90],
      ['Shamam Juice', 90],
      ['Mosambi Juice', 90],
      ['Papaya Juice', 90],
      ['Apple Juice', 110],
    ],
  },
  {
    title: 'Mojitos',
    rows: [
      'Virgin',
      'Mango',
      'Bubblegum',
      'Blueberry',
      'Green Apple',
      'Kacha Mango',
      'Blue Curacao',
      'Lichi',
      'Passion Fruit',
      'Mint',
    ].map((flavour) => [flavour + ' Mojito', 100] as Row),
  },
  {
    title: 'Desserts',
    rows: [
      ['Homemade Butter Pudding', 85],
      ['Homemade Raffaello Pudding', 90],
      ['Homemade Dream Cake', 225],
    ],
  },
  {
    title: 'Add-ons',
    rows: [
      ['Mayonnaise', 25],
      ['Puli Chutney', 25],
      ['Saltha', 25],
      ['Khubz', 15],
    ],
  },
]
export const dishes: [string, string, string, number][] = []
export const menu = sections.map(({ title, rows }, section) => ({
  title,
  section,
  items: rows.map(([name, price, half, signature]) => {
    const start = dishes.length
    const portions = half ? ['Quarter', 'Half'] : name === 'Laham Mashwi' ? ['Serves 4'] : ['']
    const ids = portions.map((label, i) => {
      dishes.push([name + (label ? ' · ' + label : ''), title, label, i ? half! : price])
      return start + i
    })
    return { name, signature, ids }
  }),
}))
export const chest = dishes.length
dishes.push(['Chest piece surcharge', 'Extras', '', 40])
export const eligible = (i: number) =>
  ['Kuzhi Mandi', 'BBQ & Grills'].includes(dishes[i][1]) && !/Beef|Mutton|Rice/.test(dishes[i][0])
export const limit = (lines: number[]) => lines.reduce((s, n, i) => s + (eligible(i) ? n : 0), 0)
export function bill(lines: number[], prices: number[]) {
  const subtotal = lines.reduce((s, n, i) => s + n * prices[i], 0)
  return { subtotal, gst: (subtotal * 5) / 100, total: (subtotal * 105) / 100 }
}
export const money = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(2))
export const online = (pay: string) => pay === 'UPI / QR' || pay === 'Card'
export const bulkQuantity = (lines: number[]) =>
  lines.some((n) => n > 20) || lines.reduce((sum, n) => sum + n, 0) > 100
export function cashRule(kind: string, total: number) {
  return kind !== 'Delivery' ? 'Counter' : total >= 800 ? 'Call' : 'COD'
}
export const profileSchema = z.object({
  address: z.string().trim().max(200),
  hours: z.string().trim().max(140),
  whatsapp: z
    .string()
    .trim()
    .regex(/^(?:[1-9]\d{7,14})?$/),
  area: z.string().trim().max(160),
  small: z.number().int().min(0).max(50),
  large: z.number().int().min(0).max(50),
  open: z.boolean(),
})
export const defaults = {
  address: 'Kochi, Kerala',
  hours: '8 AM – 11 PM',
  whatsapp: '917306880738',
  area: 'Free delivery within 15 km',
  small: 10,
  large: 8,
  open: false,
}
export const slots = [
  '08:00',
  '09:30',
  '11:00',
  '12:30',
  '14:00',
  '15:30',
  '17:00',
  '18:30',
  '20:00',
  '21:30',
]
export const mapUrl = 'https://share.google/uDIik8rHXXenzk2Qt'
export function tableFor(k: Kitchen, slot: string, seats: number, skip = '') {
  const others = k.tickets.filter(
    (b) =>
      b.id !== skip &&
      b.slot &&
      ['Accepted', 'Completed'].includes(b.status) &&
      Math.abs(Date.parse(b.slot + '+05:30') - Date.parse(slot + '+05:30')) < 90 * 60000,
  )
  const small = others.filter((b) => (b.tableSize || b.seats) <= 2).length
  if (seats <= 2 && small < k.profile.small) return 2
  if (seats <= 6 && others.length - small < k.profile.large) return 6
  return 0
}
export type Ticket = {
  name?: string
  phone?: string
  tableSize?: number
  reserved?: boolean
  unitPrices?: number[]
  buyer?: string
  merchantKey?: string
  events?: string[]
  refunded?: number
  payment?: string
  phoneConfirmed?: boolean
  checkoutAt?: number
  gatewayOrder?: string
  capture?: string
  duplicate?: string
  legacy?: boolean
  id: string
  kind: string
  details: string
  pay: string
  total: number
  lines: number[]
  status: string
  slot: string
  seats: number
  created: string
}
export function paymentGroup(t: Ticket) {
  if (!t.payment) return null
  if (
    t.duplicate ||
    ['Creating', 'Checking', 'Expired', 'Refund due', 'Declined', 'Partially refunded'].includes(
      t.payment,
    ) ||
    (t.payment === 'Refunded' && t.status === 'Accepted')
  )
    return 'Needs attention'
  return ['Requested', 'Accepted'].includes(t.status) ? 'Active payments' : 'Payment history'
}
export function initial() {
  return {
    profile: { ...defaults },
    requestsConfigured: false,
    revision: 0,
    prices: dishes.map((d) => Number(d[3])),
    stock: dishes.map(() => 20),
    tickets: [] as Ticket[],
    reviews: [] as { id: string; rating: number; body: string; visible: boolean }[],
    posts: [] as { title: string; body: string }[],
    keys: [] as string[],
  }
}
export type Kitchen = ReturnType<typeof initial>
const int = z.number().int(),
  id = z.string().uuid(),
  line = z.string().trim().min(1).max(160)
const phone = z
  .string()
  .regex(/^[6-9]\d{9}$/)
  .optional()
const actions = z.discriminatedUnion('action', [
  z.object({ action: z.literal('closeRefund'), id }),
  z.object({
    action: z.literal('order'),
    name: z.string().trim().min(1).max(60).optional(),
    phone,
    kind: z.enum(['Delivery', 'Pickup', 'Dine-in']),
    details: line,
    lines: z.array(int.min(0)).length(dishes.length),
    total: z.number(),
    pay: z.enum(['Cash on delivery', 'Cash at restaurant', 'UPI / QR', 'Card']),
  }),
  z.object({ action: z.literal('payment'), id, event: z.enum(['call', 'collect', 'refund', 'check']) }),
  z.object({
    action: z.literal('book'),
    phone,
    details: line,
    slot: z
      .string()
      .regex(/^\d{4}-\d\d-\d\dT(08:00|09:30|11:00|12:30|14:00|15:30|17:00|18:30|20:00|21:30)$/),
    seats: int.min(1).max(6),
  }),
  z.object({ action: z.literal('settings'), profile: profileSchema }),
  z.object({
    action: z.literal('edit'),
    index: int.min(0).max(dishes.length - 1),
    price: int.min(1).max(10000),
    stock: int.min(0).max(9999),
  }),
  z.object({ action: z.literal('status'), id, status: z.enum(['Accepted', 'Cancelled', 'Completed']) }),
  z.object({
    action: z.literal('review'),
    rating: int.min(1).max(5),
    body: z.string().trim().min(2).max(400),
  }),
  z.object({ action: z.literal('moderate'), id }),
  z.object({ action: z.literal('post'), title: line, body: z.string().trim().min(5).max(2000) }),
])
export const requestSchema = z.object({ revision: int.nonnegative(), key: id, change: actions })
export function update(k: Kitchen, input: z.infer<typeof requestSchema>) {
  const { key, change: a } = input
  if (k.keys.includes(key)) return false
  if (k.revision !== input.revision) throw Error('The kitchen changed. Refresh before retrying.')
  const ticket = {
    id: key,
    created: new Date().toISOString(),
    status: 'Requested',
    total: 0,
    lines: [],
    pay: '',
    slot: '',
    seats: 0,
  }
  switch (a.action) {
    case 'order': {
      const { total } = bill(a.lines, k.prices)
      if (a.lines[chest] > limit(a.lines)) throw Error('Check chest piece quantity.')
      if (
        !total ||
        (a.pay !== 'Cash on delivery' && bulkQuantity(a.lines)) ||
        total !== a.total ||
        a.lines.some((n, i) => n > k.stock[i]) ||
        (!online(a.pay) && (a.kind === 'Delivery') !== (a.pay === 'Cash on delivery'))
      )
        throw Error('Check quantities, prices and payment method.')

      k.tickets.unshift({
        ...ticket,
        ...a,
        reserved: false,
        unitPrices: [...k.prices],
        total,
        payment: online(a.pay) ? 'Awaiting acceptance' : 'Due',
      })
      break
    }
    case 'payment': {
      const t = k.tickets.find((t) => t.id === a.id)
      if (!t || !t.lines.length || t.gatewayOrder) throw Error('Check payment status first.')
      if (
        a.event === 'call' &&
        t.status === 'Requested' &&
        t.pay === 'Cash on delivery' &&
        cashRule(t.kind, t.total) === 'Call' &&
        !t.phoneConfirmed
      )
        t.phoneConfirmed = true
      else if (
        a.event === 'refund' &&
        !online(t.pay) &&
        t.status === 'Cancelled' &&
        t.payment === 'Refund due'
      )
        t.payment = 'Refunded'
      else if (t.status === 'Accepted' && !online(t.pay) && a.event === 'collect' && t.payment === 'Due')
        t.payment = 'Collected'
      else throw Error('Payment action unavailable.')

      break
    }
    case 'book': {
      const date = new Date(a.slot + '+05:30')
      if (
        !(date.getTime() > Date.now()) ||
        new Date(+date + 19800000).toISOString().slice(0, 16) !== a.slot
      )
        throw Error('Choose a future date and time in Kochi.')
      if (!tableFor(k, a.slot, a.seats)) throw Error('This time is booked. Please choose another.')
      k.tickets.unshift({ ...ticket, ...a, kind: 'Table' })
      break
    }
    case 'closeRefund': {
      const t = k.tickets.find((t) => t.id === a.id)
      if (
        !t ||
        t.status !== 'Accepted' ||
        t.payment !== 'Refunded' ||
        t.duplicate ||
        !t.capture ||
        !t.gatewayOrder ||
        t.total <= 0 ||
        t.refunded !== Math.round(t.total * 100)
      )
        throw Error('A verified full refund is required to close this order.')
      // Refunds do not establish whether food was prepared. Keep stock unchanged.
      t.status = 'Closed'
      break
    }
    case 'status': {
      const t = k.tickets.find((t) => t.id === a.id)
      if (
        !t ||
        !(
          t.status === 'Requested'
            ? ['Accepted', 'Cancelled']
            : t.status === 'Accepted'
              ? ['Completed', 'Cancelled']
              : []
        ).includes(a.status)
      )
        throw Error('That status is unavailable.')
      if (t.payment) {
        if (t.duplicate) throw Error('Resolve the duplicate charge first.')
        if (a.status === 'Accepted') {
          if (t.pay === 'Cash on delivery' && cashRule(t.kind, t.total) === 'Call' && !t.phoneConfirmed)
            throw Error('Confirm the call first.')
          if (t.reserved === false) {
            if (t.lines.some((n, i) => n > k.stock[i]))
              throw Error('Insufficient stock. Restock or decline this request.')
            k.stock = k.stock.map((n, i) => n - t.lines[i])
            t.reserved = true
          }
          if (online(t.pay)) t.payment = 'Ready'
        }
        if (a.status === 'Completed' && !['Paid', 'Collected'].includes(t.payment))
          throw Error('Payment is outstanding.')
        if (a.status === 'Cancelled') {
          if (
            t.payment === 'Creating' ||
            t.payment === 'Checking' ||
            (t.gatewayOrder && !['Paid', 'Expired'].includes(t.payment))
          )
            throw Error('Resolve the payment first.')
          t.payment = ['Collected', 'Paid'].includes(t.payment) ? 'Refund due' : 'Voided'
        }
      }
      if (t.slot && a.status === 'Completed' && !(Date.parse(t.slot + '+05:30') <= Date.now()))
        throw Error('Complete this reservation only after the scheduled start in Kochi.')
      if (t.slot && a.status === 'Accepted') {
        const table = tableFor(k, t.slot, t.seats, t.id)
        if (!table || new Date(t.slot + '+05:30').getTime() <= Date.now())
          throw Error('Slot unavailable. Review the time and accepted requests.')
        t.tableSize = table
      }
      if (a.status === 'Cancelled' && !t.legacy && t.reserved !== false)
        t.lines.forEach((n, i) => (k.stock[i] += n))
      t.status = a.status
      break
    }
    case 'settings':
      k.profile = a.profile
      k.requestsConfigured = true
      break
    case 'edit':
      k.prices[a.index] = a.price
      k.stock[a.index] = a.stock
      break
    case 'review':
      k.reviews.unshift({ id: key, rating: a.rating, body: a.body, visible: false })
      break
    case 'moderate': {
      const r = k.reviews.find((r) => r.id === a.id)
      if (r) r.visible = !r.visible
      break
    }
    case 'post':
      k.posts.unshift({ title: a.title, body: a.body })
      break
  }
  if (k.keys.length >= 500) k.keys = k.keys.slice(-400)
  k.keys.push(key)
  k.revision++
  return true
}
