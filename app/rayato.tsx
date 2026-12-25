'use client'
import { useEffect, useRef, useState, FormEvent } from 'react'
import {
  Settings2,
  ShoppingBag,
  UserRound,
  MapPin,
  CalendarDays,
  Search,
  Plus,
  Minus,
  X,
  Menu,
  MessageCircle,
  ChevronDown,
  Bike,
  Utensils,
  Store,
  Heart,
  Check,
  Info,
  Star,
  LayoutGrid,
  RefreshCw,
  ClipboardList,
  CircleDollarSign,
  PackageSearch,
  MessageSquareText,
  Newspaper,
  AlertTriangle,
  Clock3,
} from 'lucide-react'
import Alerts from './dashboard/alerts'
import { Methods, Payment, Totals } from './payments'
import { Contact, Enquiry, Settings } from './restaurant'
import {
  slots,
  mapUrl,
  cashRule,
  bulkQuantity,
  paymentGroup,
  online,
  dishes,
  menu,
  initial,
  Ticket,
  Kitchen,
  bill,
  money,
  chest,
  limit,
  update,
  requestSchema,
} from './kitchen'
const categories = ['All dishes', ...menu.map((g) => g.title)]
const modes = ['Delivery', 'Pickup', 'Dine-in']
const blank = () => dishes.map(() => 0)
const brand = (
  <a href="#" className="brand">
    <img alt="" src="/favicon.svg" />
    rayato
  </a>
)

export default function Rayato({ dashboard = false }: { dashboard?: boolean }) {
  const [k, setK] = useState(initial),
    [cat, category] = useState(categories[0]),
    [query, search] = useState(''),
    [guest, Guest] = useState(false),
    [mode, Mode] = useState(modes[0]),
    [cart, Cart] = useState(blank),
    [panel, P] = useState(dashboard ? 'Kitchen dashboard' : ''),
    [error, E] = useState(''),
    [busy, B] = useState(false),
    [tab, T] = useState('Requests'),
    [answer, A] = useState(''),
    [ready, R] = useState(false),
    [fav, F] = useState<number[]>([]),
    [filter, H] = useState(false)
  const [thinking, think] = useState(false)
  const [useAI, optIn] = useState(false)
  async function assist(q: string) {
    if (thinking) return
    if (
      !useAI ||
      !connected ||
      /allerg|gluten|veg|safe|nut |dairy|book|pay|upi|cash|hours|open|deliver/i.test(q)
    )
      return ask(q)
    think(true)
    try {
      const r = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'X-Rayato': 'assistant', 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      })
      if (r.ok) {
        const data = await r.json()
        if (data.answer) {
          A('AI suggestions · prices before GST\n' + data.answer)
          return
        }
      }
      ask(q)
    } catch {
      ask(q)
    } finally {
      think(false)
    }
  }
  const [method, chooseMethod] = useState('UPI / QR')
  const [access, setAccess] = useState('')
  const manager = !!(k as Kitchen & { manager?: boolean; customer?: boolean }).manager
  const requestRef = useRef<{ body: string; key: string } | null>(null)
  const [clock, setClock] = useState(Date.now)
  useEffect(() => {
    if (panel !== 'Kitchen dashboard') return
    setClock(Date.now())
    const timer = window.setInterval(() => setClock(Date.now()), 15000)
    return () => window.clearInterval(timer)
  }, [panel])
  const [queue, setQueue] = useState('Active')
  const active = k.tickets.filter((t) => ['Requested', 'Accepted'].includes(t.status))
  const attention = k.tickets.filter((t) => paymentGroup(t) === 'Needs attention').length
  const revenue = k.tickets
    .filter((t) => !t.duplicate && ['Paid', 'Collected'].includes(t.payment || ''))
    .reduce((sum, t) => sum + t.total, 0)
  const lowStock = k.stock.filter((n, i) => i !== chest && n <= 5).length
  const pendingReviews = k.reviews.filter((r) => !r.visible).length
  const dashboardTabs = [
    { name: 'Requests', icon: <ClipboardList />, count: active.length },
    { name: 'Payments', icon: <CircleDollarSign />, count: attention },
    { name: 'Inventory', icon: <PackageSearch />, count: lowStock },
    { name: 'Reviews', icon: <MessageSquareText />, count: pendingReviews },
    { name: 'Blog', icon: <Newspaper /> },
    { name: 'Settings', icon: <Settings2 /> },
  ]
  const testKey = (k as Kitchen & { testKey?: string }).testKey
  const connected = manager || !!(k as Kitchen & { customer?: boolean }).customer
  const real = !!(k as Kitchen & { real?: boolean }).real
  const closed = real ? !k.profile.open : (k as Kitchen & { canOrder?: boolean }).canOrder === false
  const paused = (connected || real) && !testKey
  const guestActive = guest && connected
  const chooseAccess = guest && !connected && k.profile.open
  async function guestAccess(end = false) {
    if (lock.current) return
    if (
      end &&
      !confirm(
        'Remove guest access on this browser? Your requests will stay with the kitchen, but you will lose access to them.',
      )
    )
      return
    lock.current = true
    B(true)
    E('')
    try {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'X-Rayato': 'session', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: end ? 'endGuest' : 'guest' }),
      })
      if (!response.ok) throw Error((await response.json()).message)
      if (end) {
        location.replace('/')
        return
      }
      const menu = await fetch('/api/kitchen?menu=1', { cache: 'no-store' })
      const data = await menu.json()
      if (!menu.ok || !data.customer || !data.guest)
        throw Error('Enable cookies or sign in to continue.')
      setK(data)
      dialog.current?.scrollTo(0, 0)
    } catch (err) {
      E(err instanceof Error ? err.message : 'Could not start guest checkout. Try again.')
    } finally {
      B(false)
      lock.current = false
    }
  }
  const accessChoices = (
    <section className="guestChoice">
      <h3>{panel === 'Checkout' ? 'Order without an account' : 'Book without an account'}</h3>
      <p>
        {real ? '' : 'Test only. Use sample details. '}Track requests in this browser for up to 7 days.
        Use a private device.
      </p>
      <button className="solid" disabled={busy} onClick={() => guestAccess()}>
        {busy ? 'Getting ready…' : 'Continue as guest'}
      </button>
      <a className="outline" href={panel === 'Checkout' ? '/signin#bag' : '/signin#book'}>
        Sign in instead
      </a>
    </section>
  )
  const customerInfo =
    real || guestActive ? (
      <label>
        {real ? 'Indian mobile number' : 'Sample mobile number'}
        <input
          required
          name="phone"
          type="tel"
          autoComplete="tel-national"
          inputMode="numeric"
          pattern="[6-9][0-9]{9}"
          maxLength={10}
          placeholder="10 digits"
        />
      </label>
    ) : null
  const signIn = (
    <a className="solid" target="_top" href={panel === 'Checkout' ? '/signin#bag' : '/signin'}>
      Sign in to continue
    </a>
  )
  const bulk = bulkQuantity(cart)
  const pay =
    !(bulk && mode === 'Delivery') && !paused && online(method)
      ? !real && method === 'UPI / QR'
        ? 'Card'
        : method
      : mode === 'Delivery'
        ? 'Cash on delivery'
        : 'Pay at restaurant'
  async function refresh(message: string, stay = false) {
    if (!stay) open('My account')
    try {
      const r = await fetch('/api/kitchen', { cache: 'no-store' })
      if (!r.ok) throw Error()
      const data = (await r.json()) as Kitchen & { manager?: boolean; customer?: boolean }
      if (!data.manager && !data.customer) {
        setK(initial())
        open('My account')
        throw Error()
      }
      setK(data)
      E(message)
    } catch {
      E('Check your payment status before retrying.')
    }
  }
  const [inventory, inventorySearch] = useState('')
  const dialog = useRef<HTMLDialogElement>(null),
    lock = useRef(false)
  const notice = (
    <>
      {real ? (
        <p className="note">
          {closed
            ? 'New requests are paused. Call or WhatsApp the kitchen for help.'
            : 'The kitchen confirms each request before payment.'}
        </p>
      ) : (
        <p className="note">
          {connected
            ? 'Test kitchen · Use sample details only.'
            : 'Preview only · Nothing will be sent to the kitchen.'}{' '}
          No money will be taken.
        </p>
      )}
      {guestActive && (
        <small>
          Guest access · Track requests here for up to 7 days. Signing in shows separate account orders.
        </small>
      )}
      {guest && !connected && panel === 'My account' && (
        <a className="outline" href="/signin">
          Sign in
        </a>
      )}
    </>
  )
  useEffect(() => {
    if (!connected || busy || !(panel === 'My account' || panel === 'Kitchen dashboard')) return
    const abort = new AbortController()
    let pending = false
    const timer = window.setInterval(async () => {
      if ((!dashboard && document.hidden) || pending || lock.current) return
      pending = true
      try {
        const response = await fetch('/api/kitchen', { cache: 'no-store', signal: abort.signal })
        if (response.status === 401 || response.status === 403) {
          location.reload()
          return
        }
        if (!response.ok) throw Error()
        const next = (await response.json()) as Kitchen & { manager?: boolean; customer?: boolean }
        if (dashboard ? !next.manager : !next.manager && !next.customer) {
          location.reload()
          return
        }
        if (!lock.current && !abort.signal.aborted)
          setK((old) => (next.revision > old.revision ? next : old))
      } catch {
        if (!abort.signal.aborted) E('Could not refresh. Check your connection before trying again.')
      } finally {
        pending = false
      }
    }, 12000)
    return () => {
      abort.abort()
      clearInterval(timer)
    }
  }, [connected, busy, panel, dashboard])
  const checkedAt = useRef(new Map<string, number>())
  useEffect(() => {
    if (
      !connected ||
      !testKey ||
      busy ||
      !(
        panel === 'My account' ||
        (panel === 'Kitchen dashboard' && ['Requests', 'Payments'].includes(tab))
      )
    )
      return
    const timer = window.setInterval(async () => {
      if (document.hidden || lock.current) return
      const now = Date.now()
      const ticket = k.tickets.find(
        (t) =>
          t.status === 'Accepted' &&
          !t.duplicate &&
          (t.gatewayOrder || t.payment === 'Creating') &&
          ['Checking', 'Declined', 'Creating', 'Prepared'].includes(t.payment || '') &&
          now - (t.checkoutAt ?? Date.parse(t.created)) > 60000 &&
          now - (checkedAt.current.get(t.id) || 0) > 120000,
      )
      if (!ticket) return
      checkedAt.current.set(ticket.id, now)
      try {
        const res = await fetch('/api/kitchen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Rayato': 'preview' },
          body: JSON.stringify({
            revision: k.revision,
            key: crypto.randomUUID(),
            change: { action: 'payment', event: 'check', id: ticket.id },
          }),
        })
        if (res.status === 409) return
        if (!res.ok) throw Error()
        const next = await res.json()
        if (!lock.current && (next.manager || next.customer))
          setK((old) => (next.revision > old.revision ? next : old))
      } catch {
        if (!lock.current) E('Could not confirm payment. Check status before retrying.')
      }
    }, 8000)
    return () => window.clearInterval(timer)
  }, [connected, testKey, busy, panel, tab, k])
  const [restored, restore] = useState(false)
  useEffect(() => {
    if (!restored) return
    try {
      localStorage.setItem('rayato-bag-v1', JSON.stringify({ cart, mode }))
    } catch {}
  }, [cart, mode, restored])
  useEffect(() => {
    if (!dashboard && location.hash === '#manage') {
      location.replace('/dashboard')
      return
    }
    if (dashboard) {
      fetch('/api/kitchen', { cache: 'no-store' })
        .then(async (response) => {
          if (response.status === 401) {
            location.replace('/signin#manage')
            return
          }
          if (!response.ok) throw Error()
          const data = await response.json()
          if (data.manager) setK(data)
          else setAccess(data.tester || '')
          R(true)
        })
        .catch(() => {
          E('Kitchen unavailable. Reload to try again.')
          R(true)
        })
      return
    }
    fetch('/api/kitchen?menu=1', { cache: 'no-store' })
      .then(async (r) => {
        if (r.status === 401) Guest(true)
        else {
          if (!r.ok) throw Error()
          const data = (await r.json()) as Kitchen & {
            manager?: boolean
            customer?: boolean
            tester?: string
            guest?: boolean
          }
          Guest(!!data.guest)
          if (data.stock) setK(data)
          setAccess(data.tester || '')
        }
        R(true)
        if (location.hash === '#book') open('Book a table')
        else if (location.hash === '#account') open('My account')
        else if (location.hash === '#bag') open('Your bag')
      })
      .catch(() => {
        E('Kitchen unavailable. Reload to try again.')
      })
    try {
      const saved = JSON.parse(localStorage.getItem('rayato-bag-v1') || '{}')
      if (
        Array.isArray(saved.cart) &&
        saved.cart.length === dishes.length &&
        saved.cart.every((n: number) => Number.isSafeInteger(n) && n >= 0)
      )
        Cart(saved.cart)
      if (modes.includes(saved.mode)) Mode(saved.mode)
    } catch {}
    restore(true)
    try {
      const list = JSON.parse(localStorage.getItem('rayato-mandi-fav') || '[]')
      if (Array.isArray(list)) F(list.filter((i) => Number.isInteger(i) && dishes[i]))
    } catch {}
  }, [])
  function open(s: string) {
    if (s === 'Kitchen dashboard') {
      location.assign('/dashboard')
      return
    }
    if (dashboard) {
      location.assign(s === 'My account' ? '/#account' : '/')
      return
    }
    E('')
    P(s)
    if (!s) dialog.current?.close()
    else {
      dialog.current?.showModal()
      dialog.current?.scrollTo(0, 0)
    }
  }
  async function send(change: object, next = '') {
    if (lock.current || !ready) return
    lock.current = true
    B(true)
    E('')
    try {
      if (!connected) {
        if (real) {
          E('Sign in to send a request.')
          return
        }
        const nextState = structuredClone(k)
        const input = requestSchema.parse({ revision: k.revision, key: crypto.randomUUID(), change })
        if (!['order', 'book', 'review'].includes(input.change.action)) return
        try {
          update(nextState, input)
        } catch {
          E('Check the sample details and try again.')
          return
        }
        nextState.stock = k.stock
        nextState.tickets = nextState.tickets.slice(0, 10)
        if (nextState.tickets[0]) nextState.tickets[0].status = 'Preview'
        setK(nextState)
        if (next)
          open(
            next === 'Order requested'
              ? 'Order preview'
              : next === 'Table requested'
                ? 'Table preview'
                : next,
          )
        return true
      }
      const fingerprint = JSON.stringify(change)
      if (requestRef.current?.body !== fingerprint)
        requestRef.current = { body: fingerprint, key: crypto.randomUUID() }
      const res = await fetch('/api/kitchen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Rayato': 'preview' },
        body: JSON.stringify({ revision: k.revision, key: requestRef.current.key, change }),
      })
      const data = (await res.json()) as Kitchen & { error: string }
      if (!res.ok) {
        if (res.status === 401) {
          location.reload()
          return
        }
        if (res.status === 409) await refresh(data.error, true)
        else E(data.error || 'Unable to save. Check your connection.')
        return
      }
      requestRef.current = null
      setK(data)
      if (next === 'Order requested') Cart(blank())
      if (next) open(next)
      return true
    } catch {
      E('Connection interrupted. Reload and check your account before retrying.')
    } finally {
      B(false)
      lock.current = false
    }
  }
  const count = cart.slice(0, chest).reduce((s, n) => s + n, 0),
    { subtotal, gst, total } = bill(cart, k.prices)
  const enquiry =
    'Hi Rayato! Is this available for ' +
    mode +
    '? ' +
    cart
      .map((n, i) => (n ? n + ' × ' + dishes[i][0] : ''))
      .filter(Boolean)
      .join(', ') +
    ' · ₹' +
    money(total) +
    ' including 5% GST'
  const stockError = cart.some((n, i) => n > k.stock[i]) || cart[chest] > limit(cart)
  const summary = (
    <div className="receipt">
      <div className="row">
        Subtotal <b>₹{subtotal}</b>
      </div>
      <div className="row">
        GST (5%) <b>₹{money(gst)}</b>
      </div>
      {mode === 'Delivery' && (
        <div className="row">
          {k.profile.area}
          <b>₹0</b>
        </div>
      )}
      <div className="row">
        Total <b>₹{money(total)}</b>
      </div>
    </div>
  )
  const clean = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, '')
  const visible = menu
    .filter((g) => cat === categories[0] || g.title === cat)
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (item) =>
          (!filter || fav.includes(item.ids[0])) &&
          clean(item.name + ' ' + g.title + (item.signature ? ' signature' : '')).includes(clean(query)),
      ),
    }))
    .filter((g) => g.items.length)
  const [selected, selectDish] = useState<number[]>([])
  function inspect(ids: number[]) {
    selectDish(ids)
    open('Dish details')
  }
  function choose(c: string) {
    category(c)
    search('')
    H(false)
    if (panel === 'Categories') open('')
    document.getElementById('menu')?.scrollIntoView({ behavior: 'instant' })
  }
  const choices = (
    <div className="choices">
      {categories.map((c, j) => (
        <button key={c} aria-pressed={!filter && cat === c} onClick={() => choose(c)}>
          {j ? <img src={'/section' + (j - 1) + '.webp'} alt="" /> : <LayoutGrid size={21} />} {c}
          <span>{j ? menu[j - 1].items.length : menu.reduce((n, g) => n + g.items.length, 0)}</span>
        </button>
      ))}
    </div>
  )
  const current = menu.flatMap((g) => g.items).find((item) => item.ids[0] === selected[0])
  function favourite(i: number) {
    const next = fav.includes(i) ? fav.filter((j) => j !== i) : [...fav, i]
    F(next)
    try {
      localStorage.setItem('rayato-mandi-fav', JSON.stringify(next))
    } catch {}
  }
  const links = (
    <>
      <a href="#menu" onClick={() => open('')}>
        Menu
      </a>
      <button onClick={() => open('Book a table')}>Book a table</button>
      <button onClick={() => open('Kitchen journal')}>Journal</button>
      <button onClick={() => open('Visit us')}>Visit us</button>
    </>
  )
  const service = (
    <div className="service">
      {mode === 'Delivery' ? <Bike /> : mode === 'Pickup' ? <Store /> : <Utensils />}
      <select aria-label="Order type" value={mode} onChange={(e) => Mode(e.target.value)}>
        {modes.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
      <ChevronDown size={17} />
    </div>
  )
  function adjust(i: number, n: number) {
    Cart((old) => {
      const next = old.map((v, j) => (i === j ? Math.max(0, Math.min(v + n, k.stock[i])) : v))
      next[chest] = Math.min(next[chest], limit(next))
      return next
    })
  }
  function qty(i: number) {
    const set = (n: number) => adjust(i, n)
    return cart[i] ? (
      <div className="step">
        <button aria-label={'Remove ' + dishes[i][0]} onClick={() => set(-1)}>
          <Minus />
        </button>
        <span key={cart[i]}>{cart[i]}</span>
        <button
          aria-label={'More ' + dishes[i][0]}
          disabled={(i === chest && cart[i] >= limit(cart)) || cart[i] >= k.stock[i]}
          onClick={() => set(1)}
        >
          <Plus />
        </button>
      </div>
    ) : (
      <button
        className="add"
        disabled={!k.stock[i]}
        onClick={() => set(1)}
        aria-label={'Add ' + dishes[i][0]}
      >
        {k.stock[i] ? (
          <>
            Add <Plus size={18} />
          </>
        ) : (
          'Sold out'
        )}
      </button>
    )
  }
  function ticket(t: Ticket, admin = false) {
    return (
      <article key={t.id}>
        <div className="row">
          <b>
            {t.kind} · {t.id.slice(0, 6)}
          </b>
          <strong>{t.status}</strong>
        </div>
        <small>
          {t.slot && 'Requested on '}
          {new Intl.DateTimeFormat('en-IN', {
            timeZone: 'Asia/Kolkata',
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(new Date(t.created))}{' '}
          IST
        </small>
        {t.slot ? (
          <p>
            Booking · {t.slot.replace('T', ' · ')} IST · {t.seats} {t.seats === 1 ? 'guest' : 'guests'}
          </p>
        ) : (
          <p>
            {t.lines
              .map((n, i) =>
                n
                  ? n +
                    ' × ' +
                    (t.legacy
                      ? [
                          'Prawn Roast',
                          'Malabar Chicken Biryani',
                          'Kerala Fish Curry',
                          'Appam & Vegetable Stew',
                          'Pazham Pori',
                          'Mint Lime Soda',
                        ][i]
                      : dishes[i][0])
                  : null,
              )
              .filter(Boolean)
              .join(', ')}{' '}
            · ₹{money(t.total)}
            {!t.payment && ' · ' + t.pay}
          </p>
        )}
        {t.name && (
          <div>
            <b>{t.name}</b>
          </div>
        )}
        <small>{t.details}</small>
        {t.phone && (
          <a className="contactNumber" href={'tel:+91' + t.phone}>
            +91 {t.phone}
          </a>
        )}
        {admin && t.kind === 'Delivery' && t.status === 'Requested' && (
          <small>Confirm the delivery address is within 15 km before accepting.</small>
        )}
        {admin && t.tableSize && (
          <div>
            <small>{t.tableSize} seats allocated</small>
          </div>
        )}
        {admin && t.status === 'Accepted' && t.slot && Date.parse(t.slot + '+05:30') > clock && (
          <div>
            <small>Complete becomes available at the booked time.</small>
          </div>
        )}
        {!admin && connected && t.status === 'Requested' && (
          <button
            className="outline"
            disabled={busy}
            onClick={() =>
              confirm('Cancel this request?') &&
              send({ action: 'status', id: t.id, status: 'Cancelled' })
            }
          >
            Cancel request
          </button>
        )}
        {connected ? (
          <Payment
            real={real}
            t={t}
            admin={admin}
            busy={busy}
            testKey={testKey}
            send={send}
            close={() => open('')}
            refresh={refresh}
          />
        ) : (
          <small>{t.pay} · Nothing submitted</small>
        )}
        {admin && t.status === 'Accepted' && t.payment === 'Refunded' && !t.duplicate && (
          <div className="payState">
            <small>
              Fully refunded. Closing keeps stock unchanged. Adjust reusable stock in Inventory.
            </small>
            <button
              className="outline"
              disabled={busy}
              onClick={() => {
                if (confirm('Close this refunded order? Stock stays unchanged and no money will move.'))
                  send({ action: 'closeRefund', id: t.id })
              }}
            >
              Close refunded order
            </button>
          </div>
        )}
        {admin && t.payment !== 'Refunded' && ['Requested', 'Accepted'].includes(t.status) && (
          <div className="group">
            {[t.status === 'Requested' ? 'Accepted' : 'Completed', 'Cancelled'].map((status, i) => (
              <button
                className="outline"
                key={status}
                disabled={
                  busy ||
                  (status === 'Completed' && !!t.slot && Date.parse(t.slot + '+05:30') > clock) ||
                  !!t.duplicate ||
                  (status === 'Completed' &&
                    !!t.payment &&
                    !['Paid', 'Collected'].includes(t.payment)) ||
                  (status === 'Accepted' &&
                    t.pay === 'Cash on delivery' &&
                    cashRule(t.kind, t.total) === 'Call' &&
                    !t.phoneConfirmed) ||
                  (status === 'Cancelled' &&
                    (t.payment === 'Creating' ||
                      t.payment === 'Checking' ||
                      (!!t.gatewayOrder && !['Paid', 'Expired'].includes(t.payment || ''))))
                }
                onClick={() => {
                  if (
                    i
                      ? confirm(
                          t.slot
                            ? 'Cancel this table booking?'
                            : 'Cancel this request? Any reserved items will return to stock.',
                        )
                      : !real ||
                        status !== 'Accepted' ||
                        t.kind !== 'Delivery' ||
                        confirm('Have you confirmed this address is within 15 km?')
                  )
                    send({ action: 'status', id: t.id, status })
                }}
              >
                {i ? 'Cancel' : status === 'Accepted' ? 'Accept' : 'Complete'}
              </button>
            ))}
          </div>
        )}
      </article>
    )
  }
  function form(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    return Object.fromEntries(new FormData(e.currentTarget))
  }
  function ask(q: string) {
    const s = q.toLowerCase()
    if (/allerg|gluten|nut |dairy|safe/.test(s))
      return A('Please check ingredients and cross-contact directly with the kitchen before ordering.')
    if (/book|table|reserv/.test(s))
      return A('Choose Book a table. Select a time in Kochi and check the request in My account.')
    if (/open|hours|timing/.test(s)) return A(k.profile.hours + ' IST · ' + k.profile.address)
    if (/delivery|deliver/.test(s))
      return A(k.profile.area + '. The kitchen confirms your address before acceptance.')
    if (/pay|upi|cash/.test(s))
      return A(
        real
          ? 'Pay at pickup or at the restaurant. Check checkout for online availability. Cash on delivery is available for any total. We call to confirm orders of ₹800 or more.'
          : 'Online payment is in test mode only. Cash on delivery is available for any total. We call to confirm orders of ₹800 or more. You can also pay at the restaurant.',
      )
    if (/veg/.test(s))
      return A('Vegetarian labels are unconfirmed. Please check with the kitchen before ordering.')
    const matches = dishes
      .map((d, i) => ({ d, i }))
      .filter(
        ({ d, i }) =>
          i !== chest &&
          k.stock[i] &&
          (/menu|recommend|popular/.test(s) ||
            d[0]
              .toLowerCase()
              .split(' · ')[0]
              .split(' ')
              .some((w) => w.length > 2 && s.includes(w))),
      )
      .slice(0, 8)
    A(
      matches.map(({ d, i }) => d[0] + ' · ₹' + k.prices[i]).join(' / ') ||
        'Try “vegetarian”, “mandi”, “menu”, “payment” or “book a table”.',
    )
  }
  if (dashboard)
    return (
      <main className="kitchenPage">
        <div className="kHeading">
          <div>
            <a href="/" className="brand">
              <img alt="" src="/favicon.svg" />
              rayato
            </a>
            <h1>Kitchen dashboard</h1>
          </div>
          <a className="outline" href="/">
            View menu
          </a>
        </div>
        {error && (
          <div role="alert" className="note">
            {error}
          </div>
        )}
        {!ready ? (
          <p role="status">Checking owner access…</p>
        ) : !manager ? (
          <section className="dashboardBody">
            <h2>{error ? 'Unable to load dashboard' : 'Owner access required'}</h2>
            {access && (
              <details>
                <summary>Account details</summary>
                <code>{access}</code>
              </details>
            )}
            <a className="outline" href="/signin#manage">
              Sign in as owner
            </a>
          </section>
        ) : (
          <div className="dashboardShell">
            <div className="ownerHead">
              <div>
                <span className="liveDot" />
                <div>
                  <b>{real ? 'Rayato kitchen' : 'Private test kitchen'}</b>
                  <small>
                    {real
                      ? closed
                        ? 'Requests paused'
                        : 'Accepting requests'
                      : (testKey ? 'Razorpay test mode' : 'Online payments paused') +
                        ' · No real orders'}
                  </small>
                </div>
              </div>
              <div className="ownerActions">
                <button className="outline" onClick={() => open('My account')}>
                  {real ? 'My account' : 'Test checkout'}
                </button>
                <button
                  className="outline refreshButton"
                  disabled={busy}
                  onClick={() => refresh('', true)}
                >
                  <RefreshCw className={busy ? 'spin' : ''} />
                  Refresh
                </button>
              </div>
            </div>
            <Alerts
              tickets={k.tickets}
              show={() => {
                T('Requests')
                setQueue('Active')
                requestAnimationFrame(() =>
                  document.querySelector('.dashboardNav')?.scrollIntoView({ block: 'start' }),
                )
              }}
            />
            <section className="metricGrid" aria-label="Kitchen overview">
              <button
                onClick={() => {
                  T('Requests')
                  setQueue('Active')
                }}
              >
                <span>
                  <ClipboardList />
                </span>
                <small>Active requests</small>
                <b>{active.length}</b>
                <em>{k.tickets.length} total requests</em>
              </button>
              <button onClick={() => T('Payments')}>
                <span>
                  <CircleDollarSign />
                </span>
                <small>{real ? 'Collections' : 'Test revenue'}</small>
                <b>₹{money(revenue)}</b>
                <em>{attention ? attention + ' need attention' : 'Payments clear'}</em>
              </button>
              <button onClick={() => T('Inventory')}>
                <span>
                  <PackageSearch />
                </span>
                <small>Low stock</small>
                <b>{lowStock}</b>
                <em>{lowStock ? '5 portions or fewer' : 'Stock looks healthy'}</em>
              </button>
              <button onClick={() => T('Reviews')}>
                <span>
                  <MessageSquareText />
                </span>
                <small>Pending reviews</small>
                <b>{pendingReviews}</b>
                <em>{k.reviews.length} total reviews</em>
              </button>
            </section>
            {(attention > 0 || lowStock > 0) && (
              <div className="attentionBar">
                <AlertTriangle />
                <div>
                  <b>Needs attention</b>
                  <small>
                    {[
                      attention && attention + ' payment ' + (attention === 1 ? 'issue' : 'issues'),
                      lowStock && lowStock + ' low-stock ' + (lowStock === 1 ? 'item' : 'items'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </div>
              </div>
            )}
            <div className="dashboardNav" role="group" aria-label="Dashboard sections">
              {dashboardTabs.map(({ name, icon, count }) => (
                <button
                  aria-pressed={tab === name}
                  key={name}
                  onClick={() => {
                    T(name)
                    E('')
                  }}
                >
                  {icon}
                  <span>{name}</span>
                  {count !== undefined && count > 0 ? <b>{count}</b> : null}
                </button>
              ))}
            </div>
            <div className="dashboardBody">
              {tab === 'Settings' && (
                <Settings
                  real={real}
                  profile={k.profile}
                  busy={busy}
                  save={(profile) =>
                    send({ action: 'settings', profile }).then(
                      (ok) => ok && E('Restaurant settings saved.'),
                    )
                  }
                />
              )}
              {tab === 'Payments' && (
                <>
                  <div className="sectionIntro">
                    <div>
                      <h3>Payments</h3>
                      <small>
                        {real
                          ? testKey
                            ? 'Online and in person'
                            : 'Pay on collection'
                          : testKey
                            ? 'Razorpay test enabled'
                            : 'Online payments paused · Cash tests available'}
                      </small>
                    </div>
                    {attention > 0 && (
                      <span className="attentionPill">
                        <AlertTriangle /> {attention} to review
                      </span>
                    )}
                  </div>
                  <Totals tickets={k.tickets} />
                  {(['Needs attention', 'Active payments', 'Payment history'] as const).map((group) => {
                    const records = k.tickets.filter((t) => paymentGroup(t) === group)
                    if (!records.length && group !== 'Payment history') return null
                    return (
                      <section key={group} className="paymentGroup">
                        <h3>
                          {group} · {records.length}
                        </h3>
                        {records.length ? (
                          <div className="orderList">{records.map((t) => ticket(t, true))}</div>
                        ) : (
                          <small>No closed orders yet.</small>
                        )}
                      </section>
                    )
                  })}
                </>
              )}
              {tab === 'Requests' && (
                <>
                  <div className="sectionIntro">
                    <div>
                      <h3>Requests</h3>
                      <small>Review orders and table bookings</small>
                    </div>
                    <span className="updated">
                      <Clock3 /> Updates every 12 s
                    </span>
                  </div>
                  <div className="queue">
                    {['Active', 'All'].map((q) => (
                      <button key={q} aria-pressed={queue === q} onClick={() => setQueue(q)}>
                        {q}
                        <b>{q === 'Active' ? active.length : k.tickets.length}</b>
                      </button>
                    ))}
                  </div>
                  <section className="orderList">
                    {(queue === 'Active' ? active : k.tickets).map((t) => ticket(t, true))}
                  </section>
                  {!(queue === 'Active' ? active : k.tickets).length && (
                    <div className="emptyState">
                      <ClipboardList />
                      <b>All caught up</b>
                      <p>
                        No {queue === 'Active' ? 'active ' : ''}requests. Add a dish from the menu to try
                        checkout.
                      </p>
                    </div>
                  )}
                </>
              )}
              {tab === 'Inventory' && (
                <>
                  <div className="sectionIntro">
                    <div>
                      <h3>Inventory</h3>
                      <small>Update menu prices and availability</small>
                    </div>
                    {lowStock > 0 && (
                      <span className="attentionPill">
                        <AlertTriangle /> {lowStock} low
                      </span>
                    )}
                  </div>
                  <label className="inventorySearch">
                    <Search />{' '}
                    <input
                      aria-label="Find an inventory item"
                      placeholder="Find an item"
                      type="search"
                      onChange={(e) => inventorySearch(e.target.value)}
                      value={inventory}
                    />
                  </label>
                  <div className="inventoryList">
                    {dishes.map(
                      (d, i) =>
                        clean(d[0]).includes(clean(inventory)) && (
                          <article
                            key={i + '-' + k.prices[i] + '-' + k.stock[i]}
                            className={k.stock[i] <= 5 ? 'lowStock' : ''}
                          >
                            <div className="inventoryTitle">
                              <b>{d[0]}</b>
                              {k.stock[i] <= 5 && <span>Low stock</span>}
                            </div>
                            <form
                              className="row"
                              onSubmit={(e) => {
                                const f = form(e)
                                send({
                                  action: 'edit',
                                  index: i,
                                  stock: Number(f.stock),
                                  price: Number(f.price),
                                }).then((ok) => ok && E('Saved ' + d[0]))
                              }}
                            >
                              <label>
                                Price ₹
                                <input
                                  type="number"
                                  min={1}
                                  max={10000}
                                  defaultValue={k.prices[i]}
                                  name="price"
                                  required
                                />
                              </label>
                              <label>
                                Stock
                                <input
                                  type="number"
                                  min={0}
                                  max={9999}
                                  defaultValue={k.stock[i]}
                                  name="stock"
                                  required
                                />
                              </label>
                              <button className="solid" disabled={busy}>
                                Save
                              </button>
                            </form>
                          </article>
                        ),
                    )}
                  </div>
                </>
              )}
              {tab === 'Reviews' && (
                <>
                  <div className="sectionIntro">
                    <div>
                      <h3>Reviews</h3>
                      <small>Approve what guests can see</small>
                    </div>
                  </div>
                  {k.reviews.length ? (
                    k.reviews.map((r) => (
                      <article className="reviewCard" key={r.id}>
                        <div>
                          <b>{r.rating}/5</b>
                          <p>{r.body}</p>
                        </div>
                        <button
                          className="outline"
                          disabled={busy}
                          onClick={() => send({ action: 'moderate', id: r.id })}
                        >
                          {r.visible ? 'Hide' : 'Approve'}
                        </button>
                      </article>
                    ))
                  ) : (
                    <div className="emptyState">
                      <MessageSquareText />
                      <b>No reviews yet</b>
                      <p>Submitted reviews will appear here.</p>
                    </div>
                  )}
                </>
              )}
              {tab === 'Blog' && (
                <>
                  <div className="sectionIntro">
                    <div>
                      <h3>Kitchen journal</h3>
                      <small>Publish a short update to the journal</small>
                    </div>
                  </div>
                  <form
                    className="blogForm"
                    onSubmit={(e) => send({ action: 'post', ...form(e) }, 'Kitchen journal')}
                  >
                    <label>
                      Post title
                      <input
                        required
                        name="title"
                        maxLength={160}
                        placeholder="What is new in the kitchen?"
                      />
                    </label>
                    <label>
                      Story
                      <textarea
                        required
                        name="body"
                        minLength={5}
                        maxLength={2000}
                        placeholder="Share the story…"
                      />
                    </label>
                    <button className="solid" disabled={busy}>
                      Publish story
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </main>
    )
  return (
    <>
      <header>
        <div className="wrap row">
          {brand}
          <nav>{links}</nav>
          <div className="tools">
            <button aria-label="My account" onClick={() => open('My account')}>
              <UserRound />
            </button>
            <button aria-label={'Bag ' + count} className="bag" onClick={() => open('Your bag')}>
              <ShoppingBag size={20} />
              <span>Bag</span>
              <b aria-live="polite">{count}</b>
            </button>
            <button className="mobile" aria-label="Navigation" onClick={() => open('Explore')}>
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="wrap">
            <div className="kicker">
              <MapPin size={17} /> KOCHI, KERALA
            </div>
            <h1>
              A taste of
              <br />
              Kochi.
              <svg viewBox="0 0 65 65" aria-hidden="true">
                <path
                  d="M8 34L19 5M22 43L53 16M30 57L59 51"
                  stroke="currentColor"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              </svg>
            </h1>
            <p>
              Kuzhi mandi, smoky grills and fresh juices
              <br className="wide" /> from our kitchen in Kochi.
            </p>
            <div className="group">
              <a href="#menu" className="solid">
                <Utensils size={19} />
                Order now
              </a>
              <button className="outline" onClick={() => open('Book a table')}>
                <CalendarDays size={20} />
                Book a table
              </button>
            </div>
          </div>
        </section>
        <section id="menu" className="wrap">
          <div className="menuHead">
            <h2>Our menu</h2>
            <div className="menuActions">
              <button
                className="round inlineChat"
                aria-label="Menu assistant"
                onClick={() => open('Menu assistant')}
              >
                <MessageCircle size={20} />
              </button>
              <label className="search">
                <Search size={20} />
                <input
                  type="search"
                  placeholder="Search dishes"
                  aria-label="Search menu"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value)
                    category(categories[0])
                    H(false)
                  }}
                />
              </label>
              <button
                aria-label="Favourites"
                title="Favourites"
                className="round"
                aria-pressed={filter}
                onClick={() => {
                  category(categories[0])
                  search('')
                  H(!filter)
                }}
              >
                <Heart size={20} fill={filter ? 'currentColor' : 'none'} />
              </button>
            </div>
            {service}
          </div>
          <div className="phonePick">
            <button onClick={() => open('Categories')}>
              <Menu size={20} />
              {filter ? 'Favourites' : cat === 'All dishes' ? 'All categories' : cat}
              <ChevronDown size={18} />
            </button>
            <small>5% GST extra</small>
          </div>
          <div className="menuBody">
            <nav className="categoryBar" aria-label="Menu categories">
              {categories.map((name, i) => (
                <button key={name} aria-pressed={!filter && cat === name} onClick={() => choose(name)}>
                  <img src={i ? '/section' + (i - 1) + '.webp' : '/mandi.webp'} alt="" />
                  <span>{name}</span>
                </button>
              ))}
              <div
                className="categoryMarker"
                aria-hidden="true"
                style={{
                  transform: 'translateX(' + categories.indexOf(cat) * 100 + '%)',
                  opacity: filter ? 0 : 1,
                }}
              />
            </nav>
            <small className="desktopNote">{!real && 'Preview menu · '}5% GST extra</small>
            <div className="results">
              {visible.map(({ title, section, items }) => {
                const split = items.some((item) => item.ids.length === 2)
                const paired = items.length > 1
                const portionLabels = (side: number) =>
                  items.some((item, index) => index % 2 === side && item.ids.length === 2)
                const heading = (portions: boolean) => (
                  <div className="priceRow labels">
                    <span>Dish</span>
                    {portions ? (
                      <>
                        <span>Quarter</span>
                        <span>Half</span>
                      </>
                    ) : (
                      <span className="onePrice">Price</span>
                    )}
                  </div>
                )
                return (
                  <section className="chapter" key={title + cat + filter}>
                    <div className="chapterHead">
                      <img alt="" src={'/section' + section + '.webp'} />
                      <div>
                        <h3>{title}</h3>
                        {split && <span>Quarter serves 1 · Half serves 2</span>}
                      </div>
                      {(section === 0 || section === 3) && (
                        <button
                          aria-label={title + ' information'}
                          onClick={() => open(title + ' information')}
                        >
                          <Info size={21} />
                        </button>
                      )}
                    </div>
                    <div className={'sheet' + (paired ? ' paired' : '')}>
                      {split && (
                        <div className="columnNames">
                          {heading(true)}
                          {paired && heading(portionLabels(1))}
                        </div>
                      )}
                      {items.map(({ name, signature, ids }, row) => (
                        <article
                          className="priceRow"
                          key={name}
                          style={{ animationDelay: Math.min(Math.floor(row / 2), 4) * 30 + 'ms' }}
                        >
                          <button className="dishTitle" onClick={() => inspect(ids)}>
                            <h4>
                              {name}
                              {signature && '\u00a0'}
                              {signature && (
                                <Star size={14} fill="currentColor" aria-label="Signature" />
                              )}
                              {fav.includes(ids[0]) && (
                                <Heart size={15} fill="currentColor" aria-label="Favourite" />
                              )}
                            </h4>
                            {name === 'Extra Mandi Rice' && (
                              <small>With puli chutney, saltha and mayo</small>
                            )}
                            {name === 'Laham Mashwi' && <small>Serves 4</small>}
                          </button>
                          {ids.map((i) => (
                            <button
                              key={i}
                              className={'pick' + (ids.length === 1 ? ' single' : '')}
                              disabled={!k.stock[i] && !cart[i]}
                              aria-label={
                                (cart[i] ? 'Edit ' : 'Add ') + dishes[i][0] + ' ₹' + k.prices[i]
                              }
                              onClick={() => (cart[i] ? inspect(ids) : adjust(i, 1))}
                            >
                              {k.stock[i] || cart[i] ? (
                                <>
                                  ₹{k.prices[i]}
                                  {cart[i] ? <b key={cart[i]}>{cart[i]}</b> : <Plus size={16} />}
                                </>
                              ) : (
                                'Sold out'
                              )}
                            </button>
                          ))}
                        </article>
                      ))}
                    </div>
                    {items.some((d) => d.signature) && (
                      <small className="legend">
                        <Star size={13} fill="currentColor" /> Signature dish
                      </small>
                    )}
                  </section>
                )
              })}
              {!visible.length && (
                <div className="empty">
                  <p>
                    {filter
                      ? 'No favourites yet. Tap a dish name to save it.'
                      : 'No dishes match your search.'}
                  </p>
                  <button className="outline" onClick={() => choose(categories[0])}>
                    Show all dishes
                  </button>
                </div>
              )}
              <small className="disclaimer">
                {!real && 'Preview menu · '}5% GST extra · Images illustrate each category.
              </small>
            </div>
          </div>
        </section>
      </main>
      <section className="visitBand wrap">
        <div>
          <span className="kicker">
            <MapPin size={17} />
            {k.profile.address}
          </span>
          <h2>Join us at the table.</h2>
          <p>
            {k.profile.hours} IST · {k.profile.area}
          </p>
        </div>
        <div className="group">
          <a className="outline" href={mapUrl} target="_blank" rel="noopener noreferrer">
            Directions
          </a>
          <a
            className="solid"
            href={'https://wa.me/' + k.profile.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle size={19} />
            WhatsApp
          </a>
        </div>
      </section>
      <footer>
        <div className="wrap row">
          {brand}
          <button onClick={() => open('Reviews')}>Reviews</button>
          <button onClick={() => open('Visit us')}>Maps & WhatsApp</button>
          <button onClick={() => open('Ordering & privacy')}>Ordering & privacy</button>
          <button onClick={() => open('Kitchen journal')}>Journal</button>
          <button onClick={() => open('Kitchen dashboard')}>Kitchen dashboard</button>
        </div>
      </footer>
      {count > 0 && (
        <button className="floating" onClick={() => open('Your bag')}>
          <ShoppingBag size={20} />
          View bag ({count}) · <span key={total}>₹{money(total)}</span>
        </button>
      )}
      <button className="chat" aria-label="Menu assistant" onClick={() => open('Menu assistant')}>
        <MessageCircle />
      </button>
      <dialog ref={dialog} aria-labelledby="title" onCancel={() => P('')}>
        <div className="row top">
          <h2 id="title">{panel}</h2>
          <button aria-label="Close" onClick={() => open('')}>
            <X />
          </button>
        </div>
        {error && (
          <div className="note" role="status">
            {error}
          </div>
        )}
        {panel === 'Ordering & privacy' && (
          <>
            <h3>Orders & reservations</h3>
            <p>
              Prices exclude 5% GST, shown before checkout. Delivery is free within 15 km, subject to
              address confirmation by the kitchen. A request becomes a confirmed order or booking only
              after acceptance. You can cancel a pending request in My account. For changes,
              cancellations or refunds after acceptance, contact the kitchen with your order reference.
            </p>
            <h3>Your information</h3>
            <p>
              We use your account, contact details, address and order history to manage your requests.
              Guest tracking uses a private browser cookie for up to seven days. Clearing it removes
              tracking access. Guest requests stay separate from signed-in accounts. Your bag and
              favourites stay on this device. Approved review text is public. Leave personal details out
              of reviews. WhatsApp and Maps open external services. Contact the kitchen about access or
              deletion.
            </p>
            <button className="solid" onClick={() => open('Visit us')}>
              Contact the kitchen
            </button>
          </>
        )}
        {panel === 'Categories' && choices}
        {panel === 'Dish details' && current && (
          <>
            <div className="row">
              <h3>{current.name}</h3>
              <button
                className="round"
                aria-pressed={fav.includes(selected[0])}
                aria-label={'Favourite ' + current.name}
                onClick={() => favourite(selected[0])}
              >
                <Heart size={19} fill={fav.includes(selected[0]) ? 'currentColor' : 'none'} />
              </button>
            </div>
            {selected.map((i) => (
              <article className="row" key={i}>
                <div>
                  <b>{dishes[i][2] || 'Regular'}</b>
                  <br />₹{k.prices[i]}
                </div>
                {qty(i)}
              </article>
            ))}
            <button className="solid" onClick={() => open('')}>
              Done
            </button>
          </>
        )}
        {panel.endsWith(' information') && (
          <>
            {panel.startsWith('Kuzhi') && (
              <p>
                Unlimited rice applies only when each guest orders mandi. Otherwise, extra rice is
                charged separately.
              </p>
            )}
            <p>Choose a chest piece in your bag for ₹{k.prices[chest]} extra on eligible dishes.</p>
          </>
        )}
        {panel === 'Explore' && (
          <div className="stack">
            {links}
            <button onClick={() => open('Menu assistant')}>Menu assistant</button>
            <button onClick={() => open('Reviews')}>Reviews</button>
          </div>
        )}
        {panel === 'Your bag' &&
          (count ? (
            <>
              {service}
              {cart.map((n, i) =>
                n ? (
                  <article className="row" key={i}>
                    <div>
                      {dishes[i][0]}
                      <br />₹{n * k.prices[i]}
                    </div>
                    {qty(i)}
                  </article>
                ) : null,
              )}{' '}
              {!!limit(cart) && !cart[chest] && (
                <article className="row">
                  <div>
                    Chest piece
                    <br />+ ₹{k.prices[chest]} per portion
                  </div>
                  {qty(chest)}
                </article>
              )}
              {summary}
              {bulk && (
                <p>
                  {mode === 'Delivery'
                    ? 'This quantity is available with cash on delivery.'
                    : 'For more than 20 of one item or 100 items total, select delivery and pay cash or reduce the quantity.'}
                </p>
              )}
              {stockError && (
                <p role="status">
                  Some items are no longer available in this quantity. Update your bag.
                </p>
              )}
              <button
                className="solid"
                disabled={stockError || (bulk && mode !== 'Delivery')}
                onClick={() => open('Checkout')}
              >
                Checkout
              </button>
              <button className="outline" onClick={() => open('WhatsApp')}>
                WhatsApp enquiry
              </button>
              {notice}
            </>
          ) : (
            <p>Your bag is empty. Add a dish from the menu.</p>
          ))}
        {panel === 'WhatsApp' && <Enquiry number={k.profile.whatsapp} message={enquiry} />}
        {chooseAccess && (panel === 'Checkout' || panel === 'Book a table') && accessChoices}
        {panel === 'Checkout' && !chooseAccess && (
          <form
            onSubmit={(e) => {
              const f = form(e)
              send(
                {
                  action: 'order',
                  name: f.name,
                  phone: f.phone,
                  kind: mode,
                  lines: cart,
                  details: f.details || f.name,
                  pay: pay === 'Pay at restaurant' ? 'Cash at restaurant' : pay,
                  total,
                },
                'Order requested',
              )
            }}
          >
            {notice}
            {summary}
            {guestActive && (
              <label>
                {real ? 'Your name' : 'Sample name'}
                <input
                  required
                  name="name"
                  maxLength={60}
                  autoComplete={real ? 'name' : 'off'}
                  pattern=".*\S.*"
                />
              </label>
            )}
            {customerInfo}
            <div className="row">
              <b>
                {mode} · {count} {count === 1 ? 'item' : 'items'}
              </b>
              <button type="button" onClick={() => open('Your bag')}>
                Edit bag
              </button>
            </div>
            <label hidden={!connected}>
              {mode === 'Delivery'
                ? real
                  ? 'Delivery address and landmark'
                  : 'Sample delivery address'
                : mode === 'Pickup'
                  ? guestActive
                    ? 'Pickup instructions (optional)'
                    : 'Pickup alias'
                  : 'Table number'}
              <input
                key={String(connected)}
                defaultValue={connected ? '' : 'Sample'}
                required={!guestActive || mode !== 'Pickup'}
                name="details"
                maxLength={160}
                pattern=".*\S.*"
              />
            </label>
            {real && mode === 'Delivery' && (
              <label className="switch">
                <input type="checkbox" required />
                My address is within 15 km of the restaurant.
              </label>
            )}
            <Methods
              real={real}
              paused={paused}
              bulk={bulk}
              mode={mode}
              total={total}
              value={pay}
              select={chooseMethod}
            />
            {real && (
              <small>
                By requesting an order you agree to share your details with the restaurant to fulfil it.
                Please check the total before submitting.
              </small>
            )}
            <button
              disabled={
                busy || !ready || closed || stockError || (real && !connected) || (paused && online(pay))
              }
              className="solid"
            >
              {real ? 'Request order' : connected ? 'Request test order' : 'Review sample order'} · ₹
              {money(total)}
            </button>
          </form>
        )}
        {panel === 'Book a table' && !chooseAccess && (
          <form
            onSubmit={(e) => {
              const f = form(e)
              send(
                {
                  action: 'book',
                  phone: f.phone,
                  details: f.details,
                  slot: f.date + 'T' + f.time,
                  seats: Number(f.seats),
                },
                'Table requested',
              )
            }}
          >
            {notice}
            {customerInfo}
            <label>
              {real ? 'Guest name' : 'Guest alias'}
              <input required name="details" maxLength={40} />
            </label>
            <label>
              Date
              <input
                type="date"
                required
                name="date"
                min={new Date(Date.now() + 19800000).toISOString().slice(0, 10)}
              />
            </label>
            <label>
              Time in Kochi
              <select required name="time" defaultValue="">
                <option value="" disabled>
                  Choose time
                </option>
                {slots.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Guests
              <input type="number" name="seats" min="1" max="6" required defaultValue={2} />
            </label>
            <small>90 minutes per booking. For larger groups, contact the kitchen.</small>
            <button className="solid" disabled={busy || !ready || closed || (real && !connected)}>
              {real ? 'Request table' : connected ? 'Request test table' : 'Preview reservation'}
            </button>
          </form>
        )}
        {panel === 'Owner access' && (
          <>
            <p>Only the designated owner account can open the kitchen.</p>
            {ready &&
              (guest ? (
                <a className="solid" target="_top" href="/signin#manage">
                  Sign in to continue
                </a>
              ) : (
                <details>
                  <summary>Account details</summary>
                  <p>Ask the restaurant administrator to verify this account ID.</p>
                  <code>{access}</code>
                </details>
              ))}
            <button className="outline" onClick={() => open('')}>
              Back to menu
            </button>
          </>
        )}
        {panel.endsWith('preview') && k.tickets[0] && (
          <>
            <p className="note">
              Preview only · Nothing was sent to the kitchen. No payment or reservation was made.
            </p>
            {ticket(k.tickets[0])}
            {panel === 'Order preview' && (
              <button className="solid" onClick={() => open('Your bag')}>
                Edit bag
              </button>
            )}
            <button className="outline" onClick={() => open('')}>
              Back to menu
            </button>
          </>
        )}
        {connected && !manager && panel.endsWith('requested') && (
          <>
            <p>Waiting for kitchen acceptance. No payment taken. Follow the request in My account.</p>
            <button className="solid" onClick={() => open('My account')}>
              My account
            </button>
          </>
        )}
        {manager && panel.endsWith('requested') && (
          <>
            <p>Request saved. No payment taken.</p>
            <button
              className="solid"
              onClick={() => {
                T('Requests')
                setQueue('Active')
                open('Kitchen dashboard')
              }}
            >
              Open requests
            </button>
          </>
        )}
        {panel === 'My account' && (
          <>
            {notice}
            {guestActive && (
              <a className="outline" target="_top" href="/signin">
                Sign in to your account
              </a>
            )}
            {guestActive && (
              <button className="outline" disabled={busy} onClick={() => guestAccess(true)}>
                Clear guest access
              </button>
            )}
            {connected && (
              <button className="outline" disabled={busy} onClick={() => refresh('', true)}>
                Refresh orders
              </button>
            )}
            <h3>{connected ? 'Order history' : 'Previews on this page'}</h3>
            {k.tickets.some((t) => !t.buyer) ? (
              k.tickets.filter((t) => !t.buyer).map((t) => ticket(t))
            ) : (
              <p>No orders or reservations yet.</p>
            )}
            <h3>Favourites on this device</h3>
            {fav.length ? (
              fav.flatMap((i) =>
                menu
                  .flatMap((g) => g.items)
                  .find((x) => x.ids[0] === i)
                  ?.ids.map((j) => (
                    <article key={j} className="row">
                      {dishes[j][0]} · ₹{k.prices[j]}
                      {qty(j)}
                    </article>
                  )),
              )
            ) : (
              <p>Tap a heart to save a dish.</p>
            )}
            {manager && (
              <button className="outline" onClick={() => open('Kitchen dashboard')}>
                Kitchen dashboard
              </button>
            )}
            {!guest && ready && (
              <button
                className="outline"
                onClick={async () => {
                  try {
                    const r = await fetch('/api/session', {
                      method: 'POST',
                      headers: { 'X-Rayato': 'session' },
                      body: JSON.stringify({ action: 'logout' }),
                    })
                    if (!r.ok) throw Error()
                    location.replace('/')
                  } catch {
                    E('Could not sign out. Try again.')
                  }
                }}
              >
                Sign out
              </button>
            )}
          </>
        )}
        {panel === 'Reviews' && (
          <>
            {k.reviews
              .filter((r) => r.visible)
              .map((r) => (
                <article key={r.id}>
                  {r.rating}/5 · {r.body}
                </article>
              ))}
            {!k.reviews.some((r) => r.visible) && <p>No approved reviews yet.</p>}
            <form
              onSubmit={(e) => {
                const f = form(e)
                send({ action: 'review', rating: Number(f.rating), body: f.body }, 'Review submitted')
              }}
            >
              <label>
                Rating
                <select required name="rating" defaultValue="">
                  <option disabled value="">
                    Select rating
                  </option>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option value={n} key={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Your review
                <textarea required name="body" minLength={2} maxLength={400} />
              </label>
              {(guestActive || (real && !connected)) && signIn}
              <button className="solid" disabled={busy || guestActive || (real && !connected)}>
                {connected ? 'Submit for approval' : 'Preview review'}
              </button>
            </form>
          </>
        )}
        {panel === 'Review submitted' && (
          <p>{connected ? 'Waiting for moderation.' : 'Sample only. Your review was not published.'}</p>
        )}
        {panel === 'Kitchen journal' && (
          <>
            {k.posts.map((p, i) => (
              <article key={i}>
                <h3>{p.title}</h3>
                <p>{p.body}</p>
              </article>
            ))}
            <img className="story" src="/section0.webp" alt="Chicken mandi" />
            <h3>Ordering mandi for a group</h3>
            <p>
              Choose a quarter for one person or a half for two. For four guests, try two different
              halves to share. Extra mandi rice comes with puli chutney, saltha and mayonnaise.
            </p>
          </>
        )}
        {panel === 'Visit us' && <Contact profile={k.profile} book={() => open('Book a table')} />}
        {panel === 'Menu assistant' && (
          <>
            <p>Ask about dishes, payment or table requests. Prices exclude 5% GST.</p>
            <div className="group">
              {['Menu', 'Mandi', 'Booking'].map((q) => (
                <button key={q} className="outline" onClick={() => ask(q)}>
                  {q}
                </button>
              ))}
            </div>
            <p aria-live="polite">{answer}</p>
            <form onSubmit={(e) => assist(String(form(e).q))}>
              {connected && !guest && (k as Kitchen & { ai?: boolean }).ai && (
                <label className="switch">
                  <input type="checkbox" checked={useAI} onChange={(e) => optIn(e.target.checked)} />
                  AI suggestions · send my food question to the model provider. Leave out personal
                  details.
                </label>
              )}
              <label>
                Your question
                <input required name="q" maxLength={180} />
              </label>
              <button className="solid" disabled={thinking}>
                {thinking ? 'Looking up dishes…' : 'Ask'}
              </button>
            </form>
          </>
        )}
        {!ready && (
          <p>
            Connecting to the kitchen… <button onClick={() => location.reload()}>Reload</button>
          </p>
        )}
      </dialog>
    </>
  )
}
