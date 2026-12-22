import { useLayoutEffect, useRef, type ReactNode } from 'react'

export type Tab = 'recorded' | 'planned'
const TABS: Tab[] = ['planned', 'recorded']
const LABEL: Record<Tab, string> = { recorded: 'Recorded', planned: 'Planned' }

export function TabBar({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <div className="day-tabs" role="tablist" aria-label="Calendar" onKeyDown={(e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const next = tab === 'recorded' ? 'planned' : 'recorded'
      setTab(next); e.currentTarget.querySelector<HTMLElement>(`[data-tab=${next}]`)?.focus()
    }}>
      {TABS.map((t) => <button key={t} type="button" role="tab" data-tab={t} aria-selected={t === tab} tabIndex={t === tab ? 0 : -1} onClick={() => setTab(t)}>{LABEL[t]}</button>)}
    </div>
  )
}

/** Two pages side by side on the same hours. A finger swipes natively, and a mouse can drag them too. */
export function Pages({ tab, setTab, recorded, planned }: { tab: Tab; setTab: (t: Tab) => void; recorded: ReactNode; planned: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; on: boolean } | null>(null)
  const dragged = useRef(false), first = useRef(true), settle = useRef(0)
  const go = (t: Tab, behavior: ScrollBehavior) => { const el = box.current!; el.scrollTo({ left: TABS.indexOf(t) * el.clientWidth, behavior }) }
  // Before the first paint, so the calendar opens on Recorded without sliding there.
  useLayoutEffect(() => {
    go(tab, first.current || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth')
    first.current = false
  }, [tab])
  const read = () => { const el = box.current!; if (!drag.current?.on) setTab(TABS[Math.round(el.scrollLeft / el.clientWidth)]) }
  const end = () => {
    const d = drag.current, el = box.current!
    drag.current = null
    if (!d?.on) return
    dragged.current = true; setTimeout(() => { dragged.current = false })
    const by = el.scrollLeft - d.left
    const next = Math.abs(by) > 40 ? (by > 0 ? 'recorded' : 'planned') : tab
    go(next, 'smooth'); setTab(next)
    setTimeout(() => { el.style.scrollSnapType = '' }, 400)
  }
  return (
    <div className="day-pages" ref={box}
      onScroll={() => { clearTimeout(settle.current); settle.current = window.setTimeout(read, 90) }}
      onPointerDown={(e) => { if (e.pointerType === 'mouse' && !e.button && !(e.target as Element).closest('.handle')) drag.current = { x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, on: false } }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const x = e.clientX - d.x
        if (!d.on) { if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(e.clientY - d.y)) return; d.on = true; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.style.scrollSnapType = 'none' }
        e.currentTarget.scrollLeft = d.left - x
      }}
      onPointerUp={end} onPointerCancel={end}
      onClickCapture={(e) => { if (dragged.current) { e.stopPropagation(); e.preventDefault() } }}>
      <div className="day-half" role="tabpanel" aria-label="Planned" tabIndex={tab === 'planned' ? 0 : undefined} inert={tab !== 'planned'}>{planned}</div>
      <div className="day-half" role="tabpanel" aria-label="Recorded" inert={tab !== 'recorded'}>{recorded}</div>
    </div>
  )
}
