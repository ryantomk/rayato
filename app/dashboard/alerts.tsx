'use client'
import { useEffect, useRef, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'
import type { Ticket } from '../kitchen'

// Short bell effect, generated locally without loading an audio asset.
function ring(ctx: AudioContext) {
  for (const delay of [0, 0.24]) {
    const at = ctx.currentTime + delay
    const tone = ctx.createOscillator()
    const volume = ctx.createGain()
    tone.frequency.value = 880
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(0.19, at + 0.008)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.4)
    tone.connect(volume).connect(ctx.destination)
    tone.start(at)
    tone.stop(at + 0.41)
  }
}

export default function Alerts({ tickets, show }: { tickets: Ticket[]; show: () => void }) {
  const audio = useRef<AudioContext | null>(null)
  const seen = useRef(new Set(tickets.map((t) => t.id)))
  const [enabled, enable] = useState(false)
  const [warning, warn] = useState('')
  const [arrivals, setArrivals] = useState<string[]>([])
  const pending = tickets.filter((t) => t.status === 'Requested' && arrivals.includes(t.id))
  useEffect(
    () => () => {
      const ctx = audio.current
      if (ctx) {
        ctx.onstatechange = null
        void ctx.close()
        audio.current = null
      }
    },
    [],
  )
  useEffect(() => {
    const fresh = tickets.filter((t) => t.status === 'Requested' && !seen.current.has(t.id))
    for (const t of tickets) seen.current.add(t.id)
    if (!fresh.length) return
    setArrivals((old) => [...old, ...fresh.map((t) => t.id)])
    if (enabled && audio.current?.state === 'running') ring(audio.current)
  }, [tickets, enabled])
  async function toggle() {
    if (enabled) {
      enable(false)
      warn('')
      return
    }
    try {
      const ctx = audio.current ?? new AudioContext()
      audio.current = ctx
      ctx.onstatechange = () => {
        if (ctx.state !== 'running') {
          enable(false)
          warn('Sound paused. Tap Turn on sound to resume.')
        }
      }
      await ctx.resume()
      if (ctx.state !== 'running') throw Error()
      ring(ctx)
      enable(true)
      warn('')
    } catch {
      enable(false)
      warn('Sound unavailable. Check browser audio permissions.')
    }
  }
  return (
    <div className="kAlerts">
      <div className="kControls">
        <button type="button" className="outline" aria-pressed={enabled} onClick={toggle}>
          {enabled ? <Bell size={18} /> : <BellOff size={18} />}
          {enabled ? 'Mute alerts' : 'Turn on sound'}
        </button>
        <small role="status">
          {warning ||
            (enabled
              ? 'Sound on for new orders and bookings. Keep this page open.'
              : 'Enable sound for this session. A sample will play.')}
        </small>
      </div>
      <div aria-live="polite">
        {pending.length > 0 && (
          <button
            className="solid"
            onClick={() => {
              show()
              setArrivals([])
            }}
          >
            {pending.length > 1
              ? pending.length + ' new requests'
              : pending[0].slot
                ? 'New table booking'
                : 'New ' + pending[0].kind.toLowerCase() + ' order'}{' '}
            · View requests
          </button>
        )}
      </div>
    </div>
  )
}
