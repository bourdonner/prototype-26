import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { clock, dur, fit, hoursIn, minutesIn, when } from './model'

const ROW = 36
type Item = { value: number; label: string; note?: string }

/** One column. Whatever rests in the middle is the choice, so there is nothing to tap afterwards. */
function Column({ items, value, onChange, label, notch, onTyped, unit }: { items: Item[]; value: number; onChange: (v: number) => void; label: string; notch: number; onTyped?: () => void; unit: string }) {
  const el = useRef<HTMLDivElement>(null)
  const sent = useRef<number | null>(null)
  const typed = useRef({ text: '', at: 0 })
  const drag = useRef<{ y: number; top: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const index = Math.max(0, items.findIndex((i) => i.value === value))
  const first = items[0].value, count = items.length
  const go = (i: number, behavior: ScrollBehavior = 'instant') => el.current!.scrollTo({ top: Math.max(0, Math.min(count - 1, i)) * ROW, behavior })
  /** Keys and wheel notches choose at once. Only a drag or a swipe waits for the scroll position. */
  const pick = (i: number) => { const next = items[Math.max(0, Math.min(count - 1, i))].value; if (next !== value) onChange(next) }
  useLayoutEffect(() => { if (sent.current !== value) go(index); sent.current = null }, [value])
  useLayoutEffect(() => { go(index) }, [first, count])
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
    <div className="wheel-col">
      <div ref={el} className="wheel-list" role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={value} aria-valuemin={first} aria-valuemax={items[count - 1].value} aria-valuetext={`${items[index].label}${items[index].note ? ` ${items[index].note}` : ''}`}
        onScroll={(e) => { const next = items[Math.max(0, Math.min(count - 1, Math.round(e.currentTarget.scrollTop / ROW)))].value; if (next !== value) { sent.current = next; onChange(next) } }}
        onKeyDown={(e) => {
          const move = { ArrowDown: index + 1, ArrowUp: index - 1, PageDown: index + 10, PageUp: index - 10, Home: 0, End: count - 1 }[e.key]
          if (move !== undefined) { e.preventDefault(); e.stopPropagation(); pick(move) }
          if (e.key === 'Enter') e.currentTarget.closest('form')?.requestSubmit()
          if (/^\d$/.test(e.key)) {
            const t = typed.current, text = (e.timeStamp - t.at < 1200 && t.text.length === 1 ? t.text : '') + e.key
            typed.current = { text, at: e.timeStamp }
            const hit = items.findIndex((i) => i.label === text)
            if (hit >= 0) { pick(hit); onTyped?.() }
          }
        }}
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
        onClick={(e) => { if (dragged.current) { dragged.current = false; return } const box = e.currentTarget.getBoundingClientRect(), row = Math.floor(((e.clientY - box.top) / box.height) * 5) - 2; if (row) go(index + row, 'smooth') }}>
        <div aria-hidden="true" className="wheel-rows">{items.map((i) => <div key={i.value} className={i.value === value ? 'on' : ''}>{i.label}{i.note && <small>{i.note}</small>}</div>)}</div>
      </div>
      <small aria-hidden="true">{unit}</small>
    </div>
  )
}

/** Hours and minutes to scroll through. Only times that can be true are on it, so there is no wrong value to type. */
export function TimeWheel({ label, value, onChange, min, max, base }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; base?: number }) {
  const id = useId(), box = useRef<HTMLDivElement>(null)
  const safe = fit(value, min, max), hour = Math.floor(safe / 60)
  // Both columns can change within one frame, so each one builds on the latest time, not on the last render.
  const latest = useRef(safe)
  useLayoutEffect(() => { latest.current = safe })
  const change = (v: number) => { latest.current = v; onChange(v) }
  // On the phone the wheel can open below the fold, behind the main button.
  useEffect(() => {
    const view = box.current!.closest('.ph-scroll')
    if (!view) return
    const hidden = box.current!.getBoundingClientRect().bottom - (view.getBoundingClientRect().bottom - 84)
    if (hidden > 0) view.scrollBy({ top: hidden, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }, [])
  const two = (n: number) => String(n).padStart(2, '0')
  return (
    <div className="wheel" role="group" aria-labelledby={id} ref={box}>
      <p><span id={id}>{label}</span><b>{when(safe)}{base !== undefined && ` · ${dur(safe - base)}`}</b></p>
      <div className="wheel-body">
        <Column label={`${label}, hour`} unit="hour" notch={1} value={hour} items={hoursIn(min, max).map((h) => ({ value: h, label: clock(h * 60).slice(0, 2), note: h >= 24 ? '+1 day' : undefined }))}
          onChange={(h) => change(fit(h * 60 + (latest.current % 60), Math.max(min, h * 60), Math.min(max, h * 60 + 59)))} onTyped={() => box.current?.querySelectorAll<HTMLElement>('[role=spinbutton]')[1].focus()} />
        <i aria-hidden="true">:</i>
        <Column label={`${label}, minute`} unit="min" notch={5} value={safe % 60} items={minutesIn(hour, min, max).map((m) => ({ value: m, label: two(m) }))} onChange={(m) => change(fit(Math.floor(latest.current / 60) * 60 + m, min, max))} />
      </div>
    </div>
  )
}
