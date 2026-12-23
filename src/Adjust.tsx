import { useEffect, useRef, useState } from 'react'
import type { Answer } from './Question'
import { clock, dur, fit, GAP, limits, MIDNIGHT, OVERLAP, plannedIn, tasksOf, TIMER_START, when, type Edges, type Entry, type Key } from './model'

/** a, b and timer are outer times: the start of the first task, the end of the second one, and the start of the call. */
export type Edge = 'end' | 'switch' | 'from' | 'to' | keyof Edges
/** Where an edge sits while it is being dragged. Nothing leaves the timeline until it is released. */
export type Live = { edge: Edge; at: number } | null
type Handle = { edge: Edge; label: string; at: number; min: number; max: number; set: boolean; /** Why the edge stops at each limit */ stop?: [string, string] }


/** The entries as they would be with the edge where it is now. */
export function withLive(entries: Entry[], live: Live): Entry[] {
  if (!live) return entries
  const { edge, at } = live
  if (edge === 'end') return entries.map((e) => (e.id === 'timer' ? { ...e, end: at, running: false } : e))
  if (edge === 'switch') return entries.map((e) => (e.id === 'a' ? { ...e, end: at } : e.id === 'b' ? { ...e, start: at } : e))
  if (edge === 'a' || edge === 'timer') return entries.map((e) => (e.id === edge ? { ...e, start: at } : e))
  if (edge === 'b') return entries.map((e) => (e.id === 'b' ? { ...e, end: at } : e))
  const gap = entries.find((e) => e.id === 'gap') ?? { id: 'gap', ...blank(entries), label: 'Client work', source: 'added' as const }
  return [...entries.filter((e) => e.id !== 'gap'), { ...gap, [edge === 'from' ? 'start' : 'end']: at }]
}

/** Two overlapping tasks stay side by side while the switch is dragged, and only take the full width when it is released. */
export const sideBySide = (saved: Entry[], live: Live) => { const [a, b] = tasksOf(saved); return a.end > b.start && live?.edge === 'switch' }
/** What is left between the tasks and the call */
export function blank(entries: Entry[]) {
  const start = tasksOf(entries)[1].end, end = entries.find((e) => e.id === 'timer')?.start ?? GAP.to
  return end > start ? { start, end } : { start: GAP.from, end: GAP.to }
}
/** An edge only stops at another entry, at the end of the day, or at the other edge of its own entry. */
const before = (lo: number) => (lo ? `Previous entry ends at ${clock(lo)}` : 'Start of the day'), after = (hi: number) => (hi < MIDNIGHT ? `Next entry starts at ${clock(hi)}` : 'End of the day'), LEAST = '1m minimum'

export function handles(k: Key, entries: Entry[]): Handle[] {
  const of = (id: string) => entries.find((e) => e.id === id)
  if (k === 'timer') {
    const t = of('timer'); if (!t) return []
    const end = Math.min(t.end, MIDNIGHT), [lo] = limits(entries, 'timer')
    return [{ edge: 'timer', label: `Start of ${t.label}`, at: t.start, min: lo, max: end - 1, set: true, stop: [before(lo), LEAST] }, { edge: 'end', label: `End of ${t.label}`, at: end, min: t.start + 1, max: MIDNIGHT, set: !t.running, stop: [`Timer started at ${clock(t.start)}`, 'After midnight: Ended at another time'] }]
  }
  if (k === 'overlap') {
    const [a, b] = tasksOf(entries), set = a.end <= b.start, [lo] = limits(entries, 'a'), [, hi] = limits(entries, 'b')
    return [{ edge: 'a', label: `Start of ${a.label}`, at: a.start, min: lo, max: Math.min(a.end, b.start) - 1, set: true, stop: [before(lo), LEAST] },
      { edge: 'switch', label: 'Switch between tasks', at: set ? a.end : (OVERLAP.from + OVERLAP.to) / 2, min: a.start + 1, max: b.end - 1, set, stop: [LEAST, LEAST] },
      { edge: 'b', label: `End of ${b.label}`, at: b.end, min: Math.max(a.end, b.start) + 1, max: hi, set: true, stop: [LEAST, after(hi)] }]
  }
  const g = of('gap'), { start: from, end: to } = g ?? blank(entries), [lo, hi] = limits(entries, 'gap')
  return [{ edge: 'from', label: 'Start of work', at: from, min: lo, max: to - 1, set: !!g, stop: [before(lo), LEAST] }, { edge: 'to', label: 'End of work', at: to, min: from + 1, max: hi, set: !!g, stop: [LEAST, after(hi)] }]
}

/** An edge to drag, or to move with the arrow keys. Nothing is committed until it is released. */
export function Grip({ place, near, edge, label, at, min, max, set, y, px, step, snap, live, setLive, commit, length, stop, say = when }: Handle & { /** The column of its entry, when it is not the whole width */ place?: React.CSSProperties; /** Another edge is so close that both need their own side */ near?: 'left' | 'right'; y: (min: number) => number; px: number; step: number; snap: number; live: Live; setLive: (v: Live) => void; commit: (edge: Edge, at: number) => void; length: number; say?: (min: number) => string }) {
  const drag = useRef<{ y: number; at: number; scale: number } | null>(null)
  const moving = live?.edge === edge
  /** The limit the edge was pushed against. It stays long enough to be read. */
  const [held, setHeld] = useState<0 | 1 | null>(null)
  useEffect(() => { if (held === null || moving) return; const t = setTimeout(() => setHeld(null), 2600); return () => clearTimeout(t) }, [held, moving])
  const push = (raw: number) => setHeld(raw < min - snap / 2 ? 0 : raw > max + snap / 2 ? 1 : null)
  return (
    <li className={`handle ${edge}${moving ? ' live' : ''}${near ? ` near-${near}` : ''}${(at - min) * px < 48 ? ' low' : ''}`} style={{ top: y(at), ...place }}>
      <div role="slider" tabIndex={0} aria-orientation="vertical" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={at} aria-valuetext={set ? say(at) : 'Not set'}
        onKeyDown={(e) => {
          const page = Math.max(15, step * 4), to = { ArrowDown: at + step, ArrowUp: at - step, PageDown: at + page, PageUp: at - page, Home: min, End: max }[e.key]
          if (to !== undefined) { e.preventDefault(); if (e.key !== 'Home' && e.key !== 'End') push(at === fit(to, min, max) ? to + Math.sign(to - at) * snap : to); commit(edge, fit(to, min, max)) }
        }}
        onPointerDown={(e) => {
          if (e.button) return
          const b = e.currentTarget.getBoundingClientRect()
          e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, at, scale: b.height / e.currentTarget.offsetHeight }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || (!live && Math.abs(e.clientY - d.y) < 4)) return
          const raw = d.at + (e.clientY - d.y) / d.scale / px
          push(raw)
          setLive({ edge, at: fit(Math.round(raw / snap) * snap, min, max) })
        }}
        onPointerUp={() => { drag.current = null; if (live) { commit(live.edge, live.at); setLive(null) } }}
        onPointerCancel={() => { drag.current = null; setLive(null) }}><i aria-hidden="true" /></div>
      {moving && <b aria-hidden="true">{say(at)}{length > 0 && ` · ${dur(length)}`}</b>}
      {held !== null && stop && <strong className={held ? 'limit above' : 'limit'} role="alert">{stop[held]}</strong>}
    </li>
  )
}

/** Lets the open question be answered on the timeline: drag an edge, or click a time. It fills in the answer, and Save still decides. */
export function Adjust({ k, entries, y, px, live, setLive, onAdjust, onEdge }: { onEdge: (id: keyof Edges, at: number) => void; k: Key; entries: Entry[]; y: (min: number) => number; px: number; live: Live; setLive: (v: Live) => void; onAdjust: (a: Answer) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const list = handles(k, entries)
  const snap = px > 4 ? 1 : 5
  const round = (t: number, min: number, max: number) => fit(Math.round(t / snap) * snap, min, max)
  const own = entries.find((e) => e.id === (k === 'gap' ? 'gap' : 'timer')), free = blank(entries)
  const area = k === 'timer' ? { from: own?.start ?? TIMER_START, to: MIDNIGHT } : k === 'overlap' ? OVERLAP : { from: Math.min(free.start, own?.start ?? free.start), to: Math.max(free.end, own?.end ?? free.end) }
  const commit = (edge: Edge, at: number) => edge === 'a' || edge === 'b' || edge === 'timer' ? onEdge(edge, at) : onAdjust(k === 'timer' ? { key: 'timer', end: at } : k === 'overlap' ? { key: 'overlap', switchAt: at }
    : { key: 'gap', kind: 'worked', from: edge === 'from' ? at : list[0].at, to: edge === 'to' ? at : list[1].at, note: '' })
  const timeAt = (e: React.MouseEvent) => { const b = e.currentTarget.getBoundingClientRect(); return area.from + ((e.clientY - b.top) / b.height) * (area.to - area.from) }
  const click = (t: number) => {
    if (k === 'timer') return commit('end', round(t, area.from + 1, MIDNIGHT))
    if (k === 'overlap') return commit('switch', round(t, OVERLAP.from, OVERLAP.to))
    if (!list[0].set) { const p = plannedIn(area.from, area.to).find((b) => t >= b.start && t <= b.end); if (p) onAdjust({ key: 'gap', kind: 'worked', from: p.start, to: p.end, note: '' }); return }
    const near = Math.abs(t - list[0].at) <= Math.abs(t - list[1].at) ? list[0] : list[1]
    commit(near.edge, round(t, near.min, near.max))
  }
  const guide = hover !== null && !live && (k !== 'gap' || list[0].set)
  return (
    <>
      <li className="area" data-adjust={k} style={{ top: y(area.from), height: (area.to - area.from) * px }} onClick={(e) => click(timeAt(e))}
        onPointerMove={(e) => e.pointerType === 'mouse' && setHover(round(timeAt(e), area.from, area.to))} onPointerLeave={() => setHover(null)} />
      {guide && <li className="guide" aria-hidden="true" style={{ top: y(hover) }}><b>{clock(hover)}</b></li>}
      {list.map((h, i) => {
        const close = (o?: Handle) => !!o && Math.abs(o.at - h.at) * px < 26, near = close(list[i + 1]) ? 'left' : close(list[i - 1]) ? 'right' : undefined
        const length = k === 'timer' ? list[1].at - list[0].at : k === 'gap' ? list[1].at - list[0].at : 0
        return <Grip key={h.edge} near={near} {...h} y={y} px={px} step={1} snap={snap} live={live} setLive={setLive} commit={commit} length={length} />
      })}
    </>
  )
}
