import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { IconPencil } from '@tabler/icons-react'
import { Adjust, withLive, type Live } from './Adjust'
import { Pages, TabBar, type Tab } from './Pages'
import type { Answer } from './Question'
import { PlanToggle } from './PlanSwitch'
import { total, clock, dur, MIDNIGHT, PLAN, GAP, OVERLAP, plannedIn, TIMER_START, when, type Entry, type Key } from './model'

const START = 12 * 60 + 45
/** Pixels per minute. The stretch being asked about sets the zoom, so a long timer never shrinks a 20 minute problem. */
const OVERVIEW = 2.6, CLOSEST = 8
type Range = [from: number, to: number]
type Props = {
  entries: Entry[]; preview: string[]; disputedText?: Record<string, string>
  focus?: { from: number; to: number; text: string } | null
  /** What the question is about. Everything else steps back, but stays readable. */
  active: string[] | null
  /** The stretch to keep in the middle. Null shows everything. */
  center: Range | null
  /** Time the timer covered that the current answer leaves out. */
  dropped: Range | null
  /** How much of the height the centre may take, from 0 to 1 */
  fill?: number
  /** Flagged items that can be tapped, like pins on a map */
  flags?: Key[]; picked?: Key | null; onPick?: (k: Key) => void; pinLabel?: (k: Key) => string
  /** Answered items. Tapping one opens it to be changed. */
  settled?: Key[]; onChange?: (k: Key) => void
  /** The question being answered, when it can be answered here too */
  adjust?: Key | null; onAdjust?: (a: Answer) => void
  /** One column at a time, for a narrow screen */
  tabs?: boolean
  /** Only what was recorded */
  noPlan?: boolean; onPlan?: (v: boolean) => void
  /** The total while an edge is being dragged, and null after it. */
  onLive?: (total: number | null) => void
}
const NAME: Record<Key, string> = { timer: 'Client call', overlap: 'Homepage layout and Homepage copy', gap: '14:30 to 16:30' }

/** One day only. An entry that goes past midnight is cut there, and what comes after belongs to the next day. */
export function Timeline({ entries: all, preview, disputedText, focus, active, center, dropped: left, fill, flags = [], picked, onPick, pinLabel, settled = [], onChange, adjust, onAdjust, tabs, noPlan, onPlan, onLive }: Props) {
  const [tab, setTab] = useState<Tab>('recorded')
  // Questions are about what was recorded.
  useEffect(() => setTab('recorded'), [adjust, picked])
  const [live, setLive] = useState<Live>(null)
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  useLayoutEffect(() => {
    const el = box.current!, read = () => setRoom(el.clientHeight)
    read()
    const o = new ResizeObserver(read); o.observe(el)
    return () => o.disconnect()
  }, [])
  const entries = withLive(all, live).map((e) => ({ ...e, end: Math.min(e.end, MIDNIGHT), over: e.end > MIDNIGHT, until: e.end }))
  const ending = live?.edge === 'end'
  const dragged = live ? total(withLive(all, live)) : null
  useEffect(() => {
    // The answer reaches the form just after the edge is released, so the total waits for it.
    const t = setTimeout(() => onLive?.(dragged), dragged === null ? 80 : 0)
    return () => clearTimeout(t)
  }, [dragged])
  const dropped = ending ? [live.at, MIDNIGHT] : left && [left[0], Math.min(left[1], MIDNIGHT)]
  const uncounted = left ? left[1] - left[0] : 0
  // While an edge is being dragged the scale stays still, or the time would slide away from the finger.
  const night = !!dropped || entries.some((e) => e.over)
  const last = night ? MIDNIGHT + (center && room ? Math.max(20, (28 * (center[1] - center[0])) / (room * 0.74)) : 20) : Math.max(17 * 60 + 45, ...entries.map((e) => e.end + 20))
  const fit = room / (last - START)
  const span = center ? center[1] - center[0] : 0
  const px = center ? Math.min(CLOSEST, (room * (fill ?? (span > 300 ? 0.9 : 0.74))) / span) : Math.min(OVERVIEW, fit)
  const tick = px > 5 ? 10 : px > 3 ? 30 : px > 0.35 ? 60 : 240
  const y = (min: number) => (min - START) * px
  /** Half of the space between two blocks that touch in time. The edge that can be dragged runs in the middle of it. */
  const air = tabs ? 2 : 4
  const scale = Math.round(px * 50), seen = useRef(false), key = center ? center[0] : 0
  useEffect(() => {
    if (!room) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    box.current!.scrollTo({ top: center ? y((center[0] + center[1]) / 2) - room / 2 : 0, behavior: seen.current && !calm ? 'smooth' : 'instant' })
    seen.current = true
    // The clock ticks every second. Only a new question or a new zoom may move the page.
  }, [key, scale, room])
  const hours = Array.from({ length: Math.floor((last - 780) / tick) + 1 }, (_, i) => 780 + i * tick).filter((t) => t <= MIDNIGHT)
  const [a, b] = [entries.find((e) => e.id === 'a')!, entries.find((e) => e.id === 'b')!]
  const tone = (id: string) => (!active ? '' : active.includes(id) ? ' now' : ' away')
  const lanes = a.end > b.start
  /** A pin covers its item, and is never smaller than a finger. */
  const pin = (k: Key) => { const [from, to] = k === 'timer' ? [TIMER_START, entries.find((e) => e.id === 'timer')?.end ?? MIDNIGHT] : k === 'gap' ? [GAP.from, GAP.to] : [OVERLAP.from, OVERLAP.to]; const h = Math.max(44, (to - from) * px); return k === 'overlap' ? { top: y((from + to) / 2) - h / 2, height: h } : { top: y(from) + air, height: h - air * 2 } }
  const own = (k: Key) => (k === 'overlap' ? { top: y(a.start), height: (b.end - a.start) * px } : pin(k))
  const forgotten = active?.includes('gap') && focus?.text === 'Nothing recorded'
  const planned = (
    <ul className="tl-col tl-plan" aria-label="Planned" aria-hidden={noPlan || undefined}>
      {PLAN.map((p) => (
        <li key={p.id} className={`block plan${tone(p.id)}${(p.end - p.start) * px < 58 ? ' short' : ''}`} style={{ top: y(p.start) + air, height: (p.end - p.start) * px - air * 2 }}>
          <strong>{p.label}</strong><span>{clock(p.start)} to {clock(p.end)}</span>
        </li>
      ))}
    </ul>
  )
  const recorded = (
    <ul className="tl-col" aria-label="Recorded">
      {focus && <li className={`hole${focus.text === 'Nothing recorded' ? '' : ' answered'}${tone('gap')}`} style={{ top: y(focus.from) + air, height: (focus.to - focus.from) * px - air * 2 }}>{!forgotten ? focus.text : plannedIn(focus.from, focus.to).map((p) => (
        <div key={p.id} className="ghost-plan" data-short={(p.end - p.start) * px < 74 || undefined} style={{ top: (p.start - focus.from) * px + 4, height: (p.end - p.start) * px - air * 2 - 9 }}><strong>{p.label}</strong><span>Planned {clock(p.start)} to {clock(p.end)}</span><span>Not recorded</span></div>
      ))}</li>}
      {entries.map((e) => {
        const lane = lanes && (e.id === 'a' || e.id === 'b') ? e.id : ''
        const height = Math.max(14, (e.end - e.start) * px - air * 2)
        return (
          <li key={e.id} className={['block', 'rec', lane && `lane-${lane}`, e.running && 'running', e.over && 'over', e.disputed && 'disputed', preview.includes(e.id) && 'preview', height < 58 && 'short'].filter(Boolean).join(' ') + tone(e.id)} style={{ top: y(e.start) + air, height }}>
            <strong>{e.label}</strong>
            <span>{e.running ? `16:30, still running` : e.disputed ? disputedText?.[e.id] : `${clock(e.start)} to ${when(e.until)}`}{!e.disputed && !lane && <i className="len"> · {dur(e.until - e.start)}</i>}</span>
            {height > 80 && e.source === 'added' && <span className="src"><IconPencil size={14} aria-hidden="true" />Added manually</span>}
            {e.over && height > 100 && !e.disputed && <span className="past">Continues after midnight</span>}
          </li>
        )
      })}
      {dropped && dropped[1] > dropped[0] && <li className="dropped" style={{ top: y(dropped[0]) + 3, height: (dropped[1] - dropped[0]) * px - 4 }}>{!ending && `${dur(uncounted)} not counted`}</li>}
      {<li className={lanes ? `twice${tone('a')}` : 'twice gone'} aria-hidden={!lanes} style={{ top: y(b.start), height: Math.max(0, a.end - b.start) * px }}><span>{lanes && `${dur(a.end - b.start)} counted twice`}</span></li>}
      {onChange && settled.filter((k) => k !== 'timer' || entries.some((e) => e.id === 'timer')).map((k) => <li key={k} className="pin settled" style={own(k)}><button aria-label={`Adjust: ${NAME[k]}`} onClick={() => onChange(k)} /></li>)}
      {adjust && onAdjust && <Adjust key={adjust} k={adjust} entries={entries} y={y} px={px} live={live} setLive={setLive} onAdjust={onAdjust} tips={tabs} />}
      {onPick && flags.map((k) => <li key={k} className={`pin ${k}${k === picked ? ' on' : ''}`} style={pin(k)}><button aria-label={`Check: ${pinLabel?.(k)}`} onClick={() => onPick(k)}><i aria-hidden="true">!</i></button></li>)}
    </ul>
  )
  return (
    <div className={`tl${live ? ' dragging' : ''}${noPlan ? ' no-plan' : ''}`}>
      {tabs ? <TabBar tab={tab} setTab={setTab} /> : <div className="tl-head"><span /><span><span aria-hidden="true">Planned</span>{onPlan && !noPlan && <PlanToggle hidden={false} onChange={onPlan} />}</span><span><span aria-hidden="true">Recorded</span>{onPlan && noPlan && <PlanToggle hidden onChange={onPlan} />}</span></div>}
      <div className="tl-scroll" ref={box} tabIndex={0} role="group" aria-label="Timeline">
        {room > 0 && <div className="tl-body" style={{ height: y(last) }}>
          <div className="tl-hours" aria-hidden="true">{hours.map((t) => <span key={t} className={t % 60 ? 'minor' : ''} style={{ top: y(t) }}>{clock(t)}</span>)}</div>
          {tabs ? <Pages tab={tab} setTab={setTab} recorded={recorded} planned={planned} /> : <>{planned}{recorded}</>}
        </div>}
      </div>
    </div>
  )
}
