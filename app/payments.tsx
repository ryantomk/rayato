import { useState } from 'react'
import { Banknote, CreditCard, Smartphone, QrCode, CheckCircle2, Circle } from 'lucide-react'
import { Ticket, online, cashRule, money } from './kitchen'
export function Methods({
  real,
  paused,
  mode,
  total,
  value,
  select,
}: {
  real: boolean
  paused: boolean
  mode: string
  total: number
  value: string
  select: (s: string) => void
}) {
  const rule = cashRule(mode, total)
  const cash = mode === 'Delivery' ? 'Cash on delivery' : 'Pay at restaurant'
  return (
    <fieldset className="methods">
      <legend>Payment method</legend>
      {[
        {
          name: 'UPI / QR',
          icon: (
            <>
              <Smartphone className="mobilePay" />
              <QrCode className="desktopPay" />
            </>
          ),
          hint: (
            <>
              <span className="mobilePay">UPI app on mobile</span>
              <span className="desktopPay">QR checkout on desktop</span>
            </>
          ),
        },
        { name: 'Card', icon: <CreditCard />, hint: 'Credit or debit card' },
        {
          name: cash,
          icon: <Banknote />,
          hint:
            rule === 'Call'
              ? 'Phone confirmation required before acceptance'
              : rule === 'Prepay'
                ? 'Online only for delivery above ₹1,500'
                : rule === 'Counter'
                  ? 'Cash, merchant QR or card at the counter'
                  : 'Pay when your food arrives',
        },
      ].map(({ name, icon, hint }, i) => (
        <button
          key={name}
          type="button"
          hidden={real && paused && i !== 2}
          disabled={(paused && i !== 2) || (i === 2 && rule === 'Prepay')}
          aria-pressed={value === name}
          onClick={() => select(name)}
        >
          {icon}
          <span>
            <b>{name}</b>
            <small>{hint}</small>
          </span>
          {value === name ? <CheckCircle2 /> : <Circle />}
        </button>
      ))}
      <small>
        {paused
          ? rule === 'Prepay'
            ? 'Online payments are paused. Reduce delivery to ₹1,500 or less, or choose pickup.'
            : real
              ? 'Pay when your order arrives or at the counter.'
              : 'Online payments are paused. Cash tests are available.'
          : online(value)
            ? real
              ? 'Pay securely after kitchen acceptance.'
              : 'Preview only. No charge.'
            : 'Payment stays due until staff record collection.'}{' '}
        {mode === 'Delivery' ? 'The kitchen checks your delivery address before accepting.' : ''}
      </small>
    </fieldset>
  )
}
type Props = {
  real: boolean
  t: Ticket
  admin: boolean
  busy: boolean
  testKey?: string
  send: (a: object) => Promise<boolean | undefined>
  close: () => void
  refresh: (message: string) => Promise<void>
}
export function Payment({ real, t, admin, busy, testKey, send, close, refresh }: Props) {
  const [opening, setOpening] = useState(false)
  if (!t.payment) return null
  const event = (event: string) => {
    if (
      real &&
      ['collect', 'refund', 'call'].includes(event) &&
      !confirm(
        event === 'call'
          ? 'Did you confirm this order by phone?'
          : event === 'collect'
            ? 'Have you received the full amount?'
            : 'Has the full amount already been returned?',
      )
    )
      return
    return send({ action: 'payment', id: t.id, event })
  }
  const action = (id: string, label: string) => (
    <button type="button" className="outline" disabled={busy} onClick={() => event(id)}>
      {label}
    </button>
  )
  const needCall =
    t.pay === 'Cash on delivery' && cashRule(t.kind, t.total) === 'Call' && !t.phoneConfirmed
  async function request(path: string, body: object) {
    const res = await fetch('/api/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Rayato': 'preview' },
      body: JSON.stringify({ ...body, ticket: t.id }),
    })
    const data = (await res.json()) as {
      error?: string
      order_id?: string
      amount?: number
      currency?: string
    }
    if (!res.ok || data.error) throw Error(data.error || 'Payment could not be verified.')
    return data
  }
  async function launch() {
    if (opening || !testKey) return
    setOpening(true)
    let finished = false
    const finish = async (message: string) => {
      if (finished) return
      finished = true
      await refresh(message)
    }
    try {
      const w = window as any
      if (!w.Razorpay)
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(
            () => reject(Error('Checkout did not load. Please try again.')),
            15000,
          )
          const script = document.createElement('script')
          script.src = 'https://checkout.razorpay.com/v1/checkout.js'
          script.onload = () => {
            clearTimeout(timer)
            resolve()
          }
          script.onerror = () => reject(Error('Razorpay could not load. Try again.'))
          document.head.appendChild(script)
        })
      const order = await request('create-order', {})
      const checkout = new w.Razorpay({
        key: testKey,
        name: real ? 'Rayato' : 'Rayato · Test',
        ...order,
        retry: { enabled: false },
        config: {
          display: {
            blocks: {
              preferred: {
                name: 'Payment method',
                instruments: [{ method: t.pay === 'Card' ? 'card' : 'upi' }],
              },
            },
            sequence: ['block.preferred'],
            preferences: { show_default_blocks: false },
          },
        },
        handler: async (result: Record<string, string>) => {
          try {
            await request('verify-payment', {
              razorpay_order_id: result.razorpay_order_id,
              razorpay_payment_id: result.razorpay_payment_id,
              razorpay_signature: result.razorpay_signature,
            })
            await finish(real ? 'Payment verified.' : 'Test payment verified.')
          } catch (e) {
            await finish((e as Error).message)
          }
        },
        modal: { ondismiss: () => finish('Checkout closed. Check status before retrying.') },
        theme: { color: '#b83e20' },
      })
      checkout.on('payment.failed', () => finish('Payment failed. Check status before retrying.'))
      close()
      checkout.open()
    } catch (e) {
      await finish(
        e instanceof Error ? e.message : 'Could not open checkout. Check status before retrying.',
      )
    } finally {
      setOpening(false)
    }
  }
  return (
    <div className="payState">
      <strong aria-live="polite">
        {t.pay} · {t.payment}
      </strong>
      {needCall && t.status === 'Requested' && (
        <>
          <small>Phone confirmation required</small>
          {admin && action('call', real ? 'Record phone confirmation' : 'Simulate phone confirmation')}
        </>
      )}
      {t.payment === 'Checking' && (
        <small>Checking payment. If you attempted payment, do not pay again.</small>
      )}
      {t.payment === 'Expired' && (
        <small>
          {admin
            ? 'Checkout timed out. Stock is held. Cancel to recheck payment and return items to stock.'
            : 'Checkout timed out. Do not pay again. Contact the kitchen about this order.'}
        </small>
      )}
      {t.duplicate && <small>Second capture · Review before fulfilment</small>}
      {t.payment === 'Creating' && (
        <small>Confirming the order with Razorpay. Do not place another order.</small>
      )}
      {t.payment === 'Partially refunded' && (
        <small>
          ₹{money(t.refunded! / 100)} refunded · ₹{money(t.total - t.refunded! / 100)} remaining. Review
          before fulfilment.
        </small>
      )}
      {online(t.pay) && !testKey && <small>Online payments paused. Do not pay again.</small>}
      {!admin &&
        testKey &&
        !t.duplicate &&
        t.status === 'Accepted' &&
        online(t.pay) &&
        ['Ready', 'Prepared', 'Declined'].includes(t.payment) && (
          <button className="solid" disabled={busy || opening} onClick={launch}>
            {opening
              ? 'Opening checkout…'
              : t.payment === 'Declined'
                ? 'Retry checkout'
                : 'Pay ₹' + money(t.total) + (real ? '' : ' · Razorpay test')}
          </button>
        )}
      {!admin &&
        !real &&
        testKey &&
        t.pay === 'UPI / QR' &&
        ['Ready', 'Declined', 'Prepared'].includes(t.payment) && (
          <small>
            Test mode only. If prompted for a UPI ID, use success@razorpay or failure@razorpay. Do not
            scan a QR code with a banking app.
          </small>
        )}
      {testKey && (t.gatewayOrder || t.payment === 'Creating') && action('check', 'Check status')}
      {admin && testKey && t.status === 'Accepted' && online(t.pay) && t.payment === 'Ready' && (
        <small>Awaiting checkout. The buyer can pay in My account.</small>
      )}
      {admin &&
        t.status === 'Accepted' &&
        t.payment === 'Due' &&
        action(
          'collect',
          (real ? 'Record money received · ₹' : 'Record test collection · ₹') + money(t.total),
        )}
      {admin &&
        !online(t.pay) &&
        t.payment === 'Refund due' &&
        !t.gatewayOrder &&
        action('refund', real ? 'Record completed cash refund' : 'Simulate full refund')}
    </div>
  )
}
export function Totals({ tickets }: { tickets: Ticket[] }) {
  const rows = tickets.filter((t) => t.payment && !t.duplicate)
  const sum = (...states: string[]) =>
    rows.reduce((v, t) => v + (states.includes(t.payment!) ? Math.round(t.total * 100) : 0), 0)
  const partial = rows.reduce(
    (n, t) => n + (t.payment === 'Partially refunded' ? t.refunded || 0 : 0),
    0,
  )
  const paid = sum('Paid'),
    collected = sum('Collected')
  return (
    <>
      <h3>Payment overview</h3>
      <small>Duplicate charges excluded pending review · Totals exclude settlement fees.</small>
      <div className="receipt">
        {Object.entries({
          'Online paid': paid,
          'Collected in person': collected,
          'Awaiting payment': sum(
            'Creating',
            'Due',
            'Ready',
            'Expired',
            'Checking',
            'Declined',
            'Awaiting acceptance',
            'Prepared',
          ),
          'Refund due': sum('Refund due'),
          Refunded: sum('Refunded') + partial,
          'Partial refunds · remaining balance': sum('Partially refunded') - partial,
        }).map(([label, v]) => (
          <div key={label} className="row">
            {label}
            <b>₹{money(v / 100)}</b>
          </div>
        ))}
      </div>
      <h3>Needs attention</h3>
      <small>
        {
          tickets.filter(
            (t) =>
              t.duplicate ||
              [
                'Creating',
                'Checking',
                'Expired',
                'Refund due',
                'Declined',
                'Partially refunded',
              ].includes(t.payment!),
          ).length
        }{' '}
        payment records to review
      </small>
    </>
  )
}
