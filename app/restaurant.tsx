import { useState } from 'react'
import { MapPin, MessageCircle, Phone, Clock3, Truck, UsersRound, ArrowUpRight } from 'lucide-react'
import { Kitchen, mapUrl } from './kitchen'
type Profile = Kitchen['profile']

export function Contact({ profile: p, book }: { profile: Profile; book: () => void }) {
  return (
    <>
      <img className="visitPhoto" src="/mandi.webp" alt="Mandi with grilled chicken and rice" />
      <h3>Rayato · Kochi</h3>
      <div className="facts">
        <a href={mapUrl} target="_blank" rel="noopener noreferrer">
          <MapPin />
          {p.address}
          <ArrowUpRight />
        </a>
        <div>
          <Clock3 />
          {p.hours} IST
        </div>
        <div>
          <Truck />
          {p.area}
        </div>
        <div>
          <UsersRound />
          Tables for two and groups of up to six
        </div>
      </div>
      <div className="group">
        {p.whatsapp && (
          <>
            <a href={'tel:+' + p.whatsapp} className="outline">
              <Phone size={17} />
              Call
            </a>
            <a
              className="outline"
              target="_blank"
              rel="noopener noreferrer"
              href={'https://wa.me/' + p.whatsapp}
            >
              <MessageCircle size={18} />
              WhatsApp
            </a>
          </>
        )}
      </div>
      <button className="solid" onClick={book}>
        Book a table
      </button>
    </>
  )
}

export function Enquiry({ number, message }: { number: string; message: string }) {
  const [messageState, setMessage] = useState('Copy enquiry')
  return (
    <>
      <p>
        Check availability with the kitchen. Your order is confirmed only when the restaurant accepts it.
      </p>
      <textarea aria-label="Order enquiry" readOnly onFocus={(e) => e.target.select()} value={message} />
      {number && (
        <a
          className="solid"
          target="_blank"
          rel="noopener noreferrer"
          href={'https://wa.me/' + number + '?text=' + encodeURIComponent(message)}
        >
          <MessageCircle size={20} />
          Open WhatsApp
        </a>
      )}
      <button
        className="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(message)
            setMessage('Copied')
          } catch {
            setMessage('Select and copy the text above')
          }
        }}
      >
        {messageState}
      </button>
    </>
  )
}

export function Settings({
  profile: p,
  busy,
  save,
  real,
}: {
  profile: Profile
  busy: boolean
  real: boolean
  save: (profile: Profile) => void
}) {
  return (
    <form
      className="settingsForm"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const val = (k: string) => String(data.get(k) || '').trim()
        save({
          address: val('address'),
          hours: val('hours'),
          area: val('area'),
          small: Number(val('small')),
          large: Number(val('large')),
          whatsapp: val('whatsapp'),
          open: data.has('open'),
        })
      }}
    >
      <h3>Restaurant settings</h3>
      <label className="switch">
        <input type="checkbox" name="open" defaultChecked={p.open} />
        {real ? 'Accept customer requests' : 'Allow guest and signed-in test requests'}
      </label>
      <small>
        Anyone with the menu link can request orders and bookings while enabled. Pausing keeps existing
        requests available. Check addresses before accepting delivery.
      </small>
      <label>
        Location label
        <input name="address" defaultValue={p.address} required maxLength={200} />
      </label>
      <label>
        WhatsApp and phone with country code
        <input
          name="whatsapp"
          defaultValue={p.whatsapp}
          inputMode="tel"
          pattern="[1-9][0-9]{7,14}"
          required
        />
      </label>
      <label>
        Hours shown on the menu
        <input name="hours" defaultValue={p.hours} required maxLength={140} />
      </label>
      <label>
        Delivery note
        <input name="area" defaultValue={p.area} required maxLength={160} />
      </label>
      <div className="row">
        <label>
          2-seat tables
          <input type="number" name="small" defaultValue={p.small} required min={0} max={50} />
        </label>
        <label>
          6-seat tables
          <input type="number" name="large" defaultValue={p.large} required min={0} max={50} />
        </label>
      </div>
      <small>Bookings use 90-minute slots. The hours label does not change the booking schedule.</small>
      <button className="solid" disabled={busy}>
        Save settings
      </button>
    </form>
  )
}
