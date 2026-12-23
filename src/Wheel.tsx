import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconChevronDown } from '@tabler/icons-react'
import { clock, dur, fit, hoursIn, minutesIn, when } from './model'

const ROW = 36
/** Height of the floating wheel on the phone */
const POP = 204
type Item = { value: number; label: string; note?: string }

/** One column. Whatever rests in the middle is the choice, so there is nothing to tap afterwards. */
function Column({ onEnter, items, value, onChange, label, notch, onTyped, onBad, onSide, unit }: { onEnter: () => void; onBad: () => void; onSide: (dir: -1 | 1) => void; items: Item[]; value: number; onChange: (v: number) => void; label: string; notch: number; onTyped?: () => void; unit: string }) {
  const el = useRef<HTMLDivElement>(null)
  const sent = useRef<number | null>(null)
  const pad = useRef<HTMLInputElement>(null)
  /** The first digit, while the second one may still come */
  const [part, setPart] = useState('')
  const wait = useRef(0)
  useEffect(() => () => clearTimeout(wait.current), [])
  const drag = useRef<{ y: number; top: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const index = Math.max(0, items.findIndex((i) => i.value === value))
  const first = items[0].value, count = items.length
  const go = (i: number, behavior: ScrollBehavior = 'instant') => el.current!.scrollTo({ top: Math.max(0, Math.min(count - 1, i)) * ROW, behavior })
  /** Keys and wheel notches choose at once. Only a drag or a swipe waits for the scroll position. */
  const pick = (i: number) => { const next = items[Math.max(0, Math.min(count - 1, i))].value; if (next !== value) onChange(next) }
  useLayoutEffect(() => { if (sent.current !== value) go(index); sent.current = null }, [value])
  useLayoutEffect(() => { go(index) }, [first, count])
  const settle = (label: string, silent = false) => {
    clearTimeout(wait.current); setPart('')
    const hit = items.findIndex((i) => i.label === label)
    if (hit >= 0) { pick(hit); onTyped?.() } else if (!silent) onBad()
  }
  /** Two digits choose. One is enough when no second digit could follow it. */
  const type = (d: string) => {
    if (part) return settle(part + d)
    if (!items.some((i) => i.label[0] === d)) return settle(`0${d}`)
    setPart(d); clearTimeout(wait.current); wait.current = window.setTimeout(() => settle(`0${d}`, true), 1500)
  }
  const step = useRef((_: number) => {})
  useEffect(() => {
    step.current = (dir) => { const next = notch === 1 ? value + dir : (dir > 0 ? Math.floor(value / notch) + 1 : Math.ceil(value / notch) - 1) * notch; pick(next - first) }
  })
  // A mouse wheel jumps about 100px per notch, which would skip rows. Trackpads send small steps and scroll freely.
  useEffect(() => {
    const node = el.current!, f = (e: WheelEvent) => { if (Math.abs(e.deltaY) >= 50) { e.preventDefault(); step.current(Math.sign(e.deltaY)) } }
    node.addEventListener('wheel', f, { passive: false })
    return () => node.removeEventListener('wheel', f)
  }, [])
  return (
    <div className="wheel-col" onBlur={() => { clearTimeout(wait.current); setPart('') }} onKeyDown={(e) => {
      const move = { ArrowDown: index + 1, ArrowUp: index - 1, PageDown: index + 10, PageUp: index - 10, Home: 0, End: count - 1 }[e.key]
      if (move !== undefined) { e.preventDefault(); e.stopPropagation(); setPart(''); pick(move) }
      else if (e.key === 'ArrowRight' || e.key === ':') { e.preventDefault(); if (part) settle(`0${part}`); else onSide(1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); onSide(-1) }
      else if (e.key === 'Backspace') { e.preventDefault(); if (part) setPart(''); else onSide(-1) }
      else if (e.key === 'Enter') { e.preventDefault(); if (part) settle(`0${part}`); else onEnter() }
      else if (/^\d$/.test(e.key)) { e.preventDefault(); type(e.key) }
    }}>
      <div ref={el} className="wheel-list" role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={value} aria-valuemin={first} aria-valuemax={items[count - 1].value} aria-valuetext={`${items[index].label}${items[index].note ? ` ${items[index].note}` : ''}`}
        onScroll={(e) => { const next = items[Math.max(0, Math.min(count - 1, Math.round(e.currentTarget.scrollTop / ROW)))].value; if (next !== value) { sent.current = next; onChange(next) } }}
        onPointerDown={(e) => { if (e.pointerType === 'mouse' && e.button === 0) { drag.current = { y: e.clientY, top: e.currentTarget.scrollTop, moved: false }; e.currentTarget.setPointerCapture(e.pointerId) } }}
        onPointerMove={(e) => {
          const d = drag.current, node = e.currentTarget
          if (!d || (!d.moved && Math.abs(e.clientY - d.y) < 4)) return
          d.moved = true; node.style.scrollSnapType = 'none'
          node.scrollTop = d.top - (e.clientY - d.y) / (node.getBoundingClientRect().height / node.offsetHeight)
        }}
        onPointerUp={(e) => {
          const d = drag.current, node = e.currentTarget
          drag.current = null
          dragged.current = !!d?.moved
          // Settles softly on the nearest row, then hands scrolling back to the browser.
          if (d?.moved) { go(Math.round(node.scrollTop / ROW), 'smooth'); setTimeout(() => { if (!drag.current) node.style.scrollSnapType = '' }, 400) }
        }}
        onClick={(e) => { if (dragged.current) { dragged.current = false; return } const box = e.currentTarget.getBoundingClientRect(), row = Math.floor(((e.clientY - box.top) / box.height) * 5) - 2; if (row) go(index + row, 'smooth'); else pad.current?.focus({ preventScroll: true }) }}>
        <div aria-hidden="true" className="wheel-rows">{items.map((i) => <div key={i.value} className={i.value === value ? 'on' : ''}>{i.value === value && part ? `${part}_` : i.label}{i.note && <small>{i.note}</small>}</div>)}</div>
      </div>
      {/* Tapping the middle row brings up the number pad of a phone. */}
      <input ref={pad} className="wheel-pad" inputMode="numeric" autoComplete="off" tabIndex={-1} aria-hidden="true" value="" onChange={(e) => { const d = e.currentTarget.value.replace(/\D/g, '').slice(-1); if (d) type(d) }} />
      <small aria-hidden="true">{unit}</small>
    </div>
  )
}

/**
 * A time that opens into a wheel when clicked. Closed, it is the middle row of that same wheel, so opening only uncovers the rest.
 * Only times that can be true are on it, so there is no wrong value to type.
 */
export function TimeWheel({ label, value, onChange, min, max, base, why }: { why?: string; label: string; value: number; onChange: (v: number) => void; min: number; max: number; base?: number }) {
  const id = useId(), box = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [bad, setBad] = useState(false)
  /** A digit typed on the closed time */
  const first = useRef('')
  /** On the phone the wheel floats above the page, next to the time, like the compact time picker of iOS. */
  const [phone, setPhone] = useState<HTMLElement | null>(null), pop = useRef<HTMLDivElement>(null), [spot, setSpot] = useState({ top: 0, right: 0, up: false })
  useLayoutEffect(() => setPhone(box.current!.closest<HTMLElement>('.phone')), [])
  const show = () => {
    if (phone) {
      const a = box.current!.querySelector('.ios-time')!.getBoundingClientRect(), b = phone.getBoundingClientRect(), up = a.bottom + 8 + POP > b.height + b.top - 20
      setSpot({ up, top: up ? a.top - b.top - 8 - POP : a.bottom - b.top + 8, right: b.right - a.right })
    }
    setOpen(true)
  }
  const inside = (n: Node | null) => !!box.current?.contains(n) || !!pop.current?.contains(n)
  const hours = () => (pop.current ?? box.current)?.querySelectorAll<HTMLElement>('[role=spinbutton]')
  const safe = fit(value, min, max), hour = Math.floor(safe / 60)
  // Both columns can change within one frame, so each one builds on the latest time, not on the last render.
  const latest = useRef(safe)
  useLayoutEffect(() => { latest.current = safe })
  const change = (v: number) => { latest.current = v; setBad(false); onChange(v) }
  const to = (i: number) => { const el = hours()?.[i]; const pad = document.activeElement?.classList.contains('wheel-pad') ? el?.parentElement?.querySelector('input') : el; pad?.focus({ preventScroll: true }) }
  useEffect(() => {
    if (!open) { setBad(false); return }
    const el = hours()![0]
    el.focus({ preventScroll: true })
    if (first.current) el.dispatchEvent(new KeyboardEvent('keydown', { key: first.current, bubbles: true, cancelable: true }))
    first.current = ''
  }, [open])
  // A click or a Tab elsewhere closes it. The click ends first, so the button being pressed does not move away.
  useEffect(() => {
    if (!open) return
    const click = (e: MouseEvent) => { if (!inside(e.target as Node)) setOpen(false) }
    const tab = (e: KeyboardEvent) => { if (e.key === 'Tab' && !inside(document.activeElement)) setOpen(false) }
    const scroll = phone && box.current?.closest('.ph-scroll'), top = scroll ? scroll.scrollTop : 0, away = () => { if (scroll && Math.abs(scroll.scrollTop - top) > 12) setOpen(false) }
    scroll?.addEventListener('scroll', away)
    document.addEventListener('click', click, true); document.addEventListener('keyup', tab)
    return () => { document.removeEventListener('click', click, true); document.removeEventListener('keyup', tab); scroll?.removeEventListener('scroll', away) }
  }, [open])
  const submit = () => box.current?.closest('form')?.requestSubmit()
  const two = (n: number) => String(n).padStart(2, '0')
  const columns = (
    <div className="wheel-body" inert={!open}>
      <Column onEnter={submit} label={`${label}, hour`} unit="hour" notch={1} value={hour} items={hoursIn(min, max).map((h) => ({ value: h, label: clock(h * 60).slice(0, 2), note: h >= 24 ? '+1 day' : undefined }))}
        onChange={(h) => change(fit(h * 60 + (latest.current % 60), Math.max(min, h * 60), Math.min(max, h * 60 + 59)))} onTyped={() => to(1)} onBad={() => setBad(true)} onSide={(d) => d > 0 && to(1)} />
      <i aria-hidden="true">:</i>
      <Column onEnter={submit} onBad={() => setBad(true)} onSide={(d) => d < 0 && to(0)} label={`${label}, minute`} unit="min" notch={5} value={safe % 60} items={minutesIn(hour, min, max).map((m) => ({ value: m, label: two(m) }))} onChange={(m) => change(fit(Math.floor(latest.current / 60) * 60 + m, min, max))} />
    </div>
  )
  const alert = bad && <p className="wheel-bad" role="alert">{when(min)} to {when(max)} only.{why && ` ${why}`}</p>
  const keys = (e: React.KeyboardEvent) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); setTimeout(() => box.current?.querySelector('button')?.focus()) } }
  const typed = (e: React.KeyboardEvent) => { if (/^\d$/.test(e.key)) { e.preventDefault(); first.current = e.key; show() } }
  const name = `${label}, ${when(safe)}. Change time`
  if (phone) return (
    <div className="ios-row" role="group" aria-labelledby={id} ref={box} onKeyDown={keys}>
      <span id={id}>{label}</span>{base !== undefined && <b>{dur(safe - base)}</b>}
      <button type="button" className="ios-time" aria-expanded={open} aria-haspopup="dialog" aria-label={name} onKeyDown={typed} onClick={() => (open ? setOpen(false) : show())}>{when(safe)}</button>
      {open && createPortal(<div ref={pop} className={spot.up ? 'ios-pop up' : 'ios-pop'} role="dialog" aria-label={label} style={{ top: spot.top, right: spot.right }}>{columns}{alert}</div>, phone)}
    </div>
  )
  return (
    <div className={open ? 'wheel open' : 'wheel'} role="group" aria-labelledby={id} ref={box} onKeyDown={keys}>
      <p><span id={id}>{label}</span>{base !== undefined && <b>{dur(safe - base)}</b>}<IconChevronDown size={16} aria-hidden="true" /></p>
      <div className="wheel-clip">{columns}</div>
      {alert}
      {!open && <button type="button" onKeyDown={typed} className="wheel-open" aria-expanded={false} aria-label={name} onClick={show} />}
    </div>
  )
}
