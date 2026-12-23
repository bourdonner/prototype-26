import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { IconPencil } from '@tabler/icons-react'
import { Adjust, blank, sideBySide, withLive, type Live } from './Adjust'
import type { Answer } from './Question'
import { Why } from './Why'
import { PlanToggle } from './PlanSwitch'
import { total, clock, dur, MIDNIGHT, PLAN, OVERLAP, plannedIn, tasksOf, TIMER_START, when, type Device, type Edges, type Entry, type Key } from './model'

const FIRST = 12 * 60 + 45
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
  flags?: Key[]; picked?: Key | null; onPick?: (k: Key) => void; pinLabel?: (k: Key) => string; pinWhy?: (k: Key) => string
  /** Answered items. Tapping one opens it to be changed. */
  settled?: Key[]; onChange?: (k: Key) => void
  /** The question being answered, when it can be answered here too */
  adjust?: Key | null; onAdjust?: (a: Answer) => void; onEdge?: (id: keyof Edges, at: number) => void
  /** Only what was recorded */
  noPlan?: boolean; onPlan?: (v: boolean) => void
  /** The total while an edge is being dragged, and null after it. */
  onLive?: (total: number | null) => void
  /** Two devices answered differently: the day each answer gives, side by side, in place of planned and recorded */
  versus?: Versus | null; onSide?: (d: Device) => void
}
export type Version = { from: Device; name: string; entries: Entry[]; empty: { from: number; to: number; text: string } | null }
type Versus = { k: Key; sides: [Version, Version]; side: Device | null }
const NAME: Record<Key, string> = { timer: 'Client call', overlap: 'Homepage layout and Homepage copy', gap: '14:30 to 16:30' }

/** One day only. An entry that goes past midnight is cut there, and what comes after belongs to the next day. */
export function Timeline({ entries: all, preview, disputedText, focus, active, center, dropped: left, fill, flags = [], picked, onPick, pinLabel, pinWhy, settled = [], onChange, adjust, onAdjust, onEdge, noPlan: hidden, onPlan, onLive, versus, onSide }: Props) {
  const noPlan = hidden && !versus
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
  // The morning only appears when something was moved there.
  const begin = Math.min(...entries.map((e) => e.start)), START = begin < 780 ? Math.max(0, Math.floor(begin / 60) * 60 - 15) : FIRST
  const last = night ? MIDNIGHT + (center && room ? Math.max(20, (28 * (center[1] - center[0])) / (room * 0.74)) : 20) : Math.max(17 * 60 + 45, ...entries.map((e) => e.end + 20))
  const fit = room / (last - START)
  const span = center ? center[1] - center[0] : 0
  const px = center ? Math.min(CLOSEST, (room * (fill ?? (span > 300 ? 0.9 : 0.74))) / span) : Math.min(OVERVIEW, fit)
  const tick = px > 5 ? 10 : px > 3 ? 30 : px > 0.35 ? 60 : 240
  const y = (min: number) => (min - START) * px
  /** Half of the space between two blocks that touch in time. The edge that can be dragged runs in the middle of it. */
  const air = 4
  const scale = Math.round(px * 50), seen = useRef(false), key = center ? center[0] : 0
  useEffect(() => {
    if (!room) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    box.current!.scrollTo({ top: center ? y((center[0] + center[1]) / 2) - room / 2 : 0, behavior: seen.current && !calm ? 'smooth' : 'instant' })
    seen.current = true
    // The clock ticks every second. Only a new question or a new zoom may move the page.
  }, [key, scale, room])
  const hours = Array.from({ length: Math.floor((last - START - 15) / tick) + 1 }, (_, i) => Math.ceil(START / 60) * 60 + i * tick).filter((t) => t <= MIDNIGHT)
  const [a, b] = tasksOf(entries)
  const tone = (id: string) => (!active ? '' : active.includes(id) ? ' now' : ' away')
  const twice = a.end > b.start, lanes = twice || sideBySide(all, live), worked = entries.find((e) => e.id === 'gap') ?? blank(entries)
  /** A pin covers its item, and is never smaller than a finger. */
  const pin = (k: Key) => { const [from, to] = k === 'timer' ? [entries.find((e) => e.id === 'timer')?.start ?? TIMER_START, entries.find((e) => e.id === 'timer')?.end ?? MIDNIGHT] : k === 'gap' ? [worked.start, worked.end] : [OVERLAP.from, OVERLAP.to]; const h = Math.max(44, (to - from) * px); return k === 'overlap' ? { top: y((from + to) / 2) - h / 2, height: h } : { top: y(from) + air, height: h - air * 2 } }
  const own = (k: Key) => (k === 'overlap' ? { top: y(a.start), height: (b.end - a.start) * px } : pin(k))
  const forgotten = active?.includes('gap') && focus?.text === 'Nothing recorded'
  // What was empty stays one moment longer, only to fade behind the time that takes its place.
  const [before, setBefore] = useState(focus)
  if (focus && focus !== before && JSON.stringify(focus) !== JSON.stringify(before)) setBefore(focus)
  const hole = focus ?? before, filled = !focus || live?.edge === 'from' || live?.edge === 'to'
  const planned = (
    <ul className="tl-col tl-plan" aria-label="Planned" aria-hidden={noPlan || undefined}>
      {PLAN.map((p) => (
        <li key={p.id} className={`block plan${tone(p.id)}${(p.end - p.start) * px < 58 ? ' short' : ''}${(p.end - p.start) * px - air * 2 < 46 ? ' faded' : ''}`} style={{ top: y(p.start) + air, height: (p.end - p.start) * px - air * 2 }}>
          <strong>{p.label}</strong><span>{clock(p.start)} to {clock(p.end)}</span>
        </li>
      ))}
    </ul>
  )
  const recorded = (
    <ul className="tl-col" aria-label="Recorded">
      {hole && <li aria-hidden={filled || undefined} className={`hole${filled ? ' gone' : ''}${hole.text === 'Nothing recorded' ? '' : ' answered'}${tone('gap')}`} style={{ top: y(hole.from) + air, height: (hole.to - hole.from) * px - air * 2 }}>{hole.text !== 'Nothing recorded' || (focus && !forgotten) ? hole.text : plannedIn(hole.from, hole.to).map((p) => (
        <div key={p.id} className="ghost-plan" data-short={(p.end - p.start) * px < 74 || undefined} style={{ top: (p.start - hole.from) * px + 4, height: (p.end - p.start) * px - air * 2 - 9 }}><strong>{p.label}</strong><span>Planned {clock(p.start)} to {clock(p.end)}</span><span>Not recorded</span></div>
      ))}</li>}
      {entries.map((e) => {
        const lane = lanes && (e.id === 'a' || e.id === 'b') ? e.id : ''
        const height = Math.max(14, (e.end - e.start) * px - air * 2)
        return (
          <li key={e.id} className={['block', 'rec', lane && `lane-${lane}`, e.running && 'running', e.over && 'over', e.disputed && 'disputed', preview.includes(e.id) && 'preview', height < 58 && 'short', height < 46 && 'faded', height < 28 && 'bare'].filter(Boolean).join(' ') + tone(e.id)} style={{ top: y(e.start) + air, height }}>
            <strong>{e.label}</strong>
            <span>{e.running ? `${clock(e.start)}, still running` : e.disputed ? disputedText?.[e.id] : `${clock(e.start)} to ${when(e.until)}`}{!e.disputed && !lane && <i className="len"> · {dur(e.until - e.start)}</i>}</span>
            {height > 80 && e.source === 'added' && <span className="src"><IconPencil size={14} aria-hidden="true" />Added manually</span>}
            {e.over && height > 100 && !e.disputed && <span className="past">Continues after midnight</span>}
          </li>
        )
      })}
      {dropped && dropped[1] > dropped[0] && <li className="dropped" style={{ top: y(dropped[0]) + 3, height: (dropped[1] - dropped[0]) * px - 4 }}>{!ending && `${dur(uncounted)} not counted`}</li>}
      {<li className={twice ? `twice${tone('a')}` : 'twice gone'} aria-hidden={!twice} style={{ top: y(b.start), height: Math.max(0, a.end - b.start) * px }}><span>{twice && `${dur(a.end - b.start)} counted twice`}</span></li>}
      {onChange && settled.filter((k) => k !== 'timer' || entries.some((e) => e.id === 'timer')).map((k) => <li key={k} className="pin settled" style={own(k)}><button aria-label={`Adjust: ${NAME[k]}`} onClick={() => onChange(k)} /></li>)}
      {adjust && onAdjust && onEdge && <Adjust key={adjust} k={adjust} entries={entries} y={y} px={px} live={live} setLive={setLive} onAdjust={onAdjust} onEdge={(id, at) => onEdge?.(id, at)} />}
      {onPick && flags.map((k) => <li key={k} className={`pin ${k}${k === picked ? ' on' : ''}`} style={pin(k)}><button aria-label={`Check: ${pinLabel?.(k)}`} onClick={() => onPick(k)}><Why title={pinLabel?.(k) ?? ''} text={pinWhy?.(k)} /></button></li>)}
    </ul>
  )
  const version = (v: Version) => {
    const mine = v.entries.filter((e) => (versus!.k === 'overlap' ? e.id === 'a' || e.id === 'b' : e.id === versus!.k)), from = v.empty?.from ?? mine[0]?.start ?? 0, to = v.empty?.to ?? Math.min(MIDNIGHT, mine.at(-1)?.end ?? 0)
    const quiet = versus!.side && versus!.side !== v.from
    return (
      <ul key={v.from} className="tl-col version" aria-label={v.name} data-quiet={quiet || undefined}>
        {v.empty && <li className="hole answered now" style={{ top: y(v.empty.from) + air, height: (v.empty.to - v.empty.from) * px - air * 2 }}>{v.empty.text}</li>}
        {v.entries.map((e) => {
          const end = Math.min(e.end, MIDNIGHT), height = Math.max(14, (end - e.start) * px - air * 2)
          return <li key={e.id} className={`block rec${e.running ? ' running' : ''}${e.disputed ? ' disputed' : ''}${height < 58 ? ' short' : ''}${height < 46 ? ' faded' : ''}${tone(e.id)}`} style={{ top: y(e.start) + air, height }}><strong>{e.label}</strong><span>{e.disputed ? 'Two answers' : e.running ? `${clock(e.start)}, still running` : `${clock(e.start)} to ${when(e.end)}`}{!e.disputed && !e.running && <i className="len"> · {dur(e.end - e.start)}</i>}</span></li>
        })}
        <li className="pick-side" style={{ top: y(from) + air, height: (to - from) * px - air * 2 }}><button aria-label={`Select: ${v.name}`} aria-pressed={versus!.side === v.from} onClick={() => onSide?.(v.from)} /></li>
        {v === versus!.sides[1] && onPick && flags.map((k) => <li key={k} className={`pin ${k}`} style={pin(k)}><button aria-label={`Check: ${pinLabel?.(k)}`} onClick={() => onPick(k)}><Why title={pinLabel?.(k) ?? ''} text={pinWhy?.(k)} /></button></li>)}
      </ul>
    )
  }
  return (
    <div className={`tl${versus ? ' versus' : ''}${live ? ' dragging' : ''}${noPlan ? ' no-plan' : ''}`}>
      <div className="tl-head"><span />{versus ? versus.sides.map((v) => <span key={v.from} aria-hidden="true">{v.name}</span>) : <><span><span aria-hidden="true">Planned</span>{onPlan && !noPlan && <PlanToggle hidden={false} onChange={onPlan} />}</span><span><span aria-hidden="true">Recorded</span>{onPlan && noPlan && <PlanToggle hidden onChange={onPlan} />}</span></>}</div>
      <div className="tl-scroll" ref={box} tabIndex={0} role="group" aria-label="Timeline">
        {room > 0 && <div className="tl-body" style={{ height: y(last) }}>
          <div className="tl-hours" aria-hidden="true">{hours.map((t) => <span key={t} className={t % 60 ? 'minor' : ''} style={{ top: y(t) }}>{clock(t)}</span>)}</div>
          {versus ? versus.sides.map(version) : <>{planned}{recorded}</>}
        </div>}
      </div>
    </div>
  )
}
