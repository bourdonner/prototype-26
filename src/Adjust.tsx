import { useEffect, useRef, useState } from 'react'
import type { Answer } from './Question'
import { clock, dur, fit, GAP, MIDNIGHT, OVERLAP, plannedIn, TIMER_START, when, type Entry, type Key } from './model'

export type Edge = 'end' | 'switch' | 'from' | 'to'
/** Where an edge sits while it is being dragged. Nothing leaves the timeline until it is released. */
export type Live = { edge: Edge; at: number } | null
type Handle = { edge: Edge; label: string; at: number; min: number; max: number; set: boolean; /** Why the edge stops at each limit */ stop?: [string, string] }


const TIP: Record<Key, string> = { timer: 'Set end time', overlap: 'Set switch time', gap: 'Set hours' }

/** The entries as they would be with the edge where it is now. */
export function withLive(entries: Entry[], live: Live): Entry[] {
  if (!live) return entries
  const { edge, at } = live
  if (edge === 'end') return entries.map((e) => (e.id === 'timer' ? { ...e, end: at, running: false } : e))
  if (edge === 'switch') return entries.map((e) => (e.id === 'a' ? { ...e, end: at } : e.id === 'b' ? { ...e, start: at } : e))
  const gap = entries.find((e) => e.id === 'gap') ?? { id: 'gap', start: GAP.from, end: GAP.to, label: 'Client work', source: 'added' as const }
  return [...entries.filter((e) => e.id !== 'gap'), { ...gap, [edge === 'from' ? 'start' : 'end']: at }]
}

function handles(k: Key, entries: Entry[]): Handle[] {
  const of = (id: string) => entries.find((e) => e.id === id)
  if (k === 'timer') { const t = of('timer'); return t ? [{ edge: 'end', label: 'End of Client call', at: Math.min(t.end, MIDNIGHT), min: TIMER_START + 1, max: MIDNIGHT, set: !t.running, stop: ['Timer started at 16:30', 'After midnight: Ended at another time'] }] : [] }
  if (k === 'overlap') { const a = of('a')!, b = of('b')!, set = a.end <= b.start; return [{ edge: 'switch', label: 'Switch between tasks', at: set ? a.end : (OVERLAP.from + OVERLAP.to) / 2, min: OVERLAP.from, max: OVERLAP.to, set, stop: ['Overlap starts at 13:50', 'Overlap ends at 14:10'] }] }
  const g = of('gap'), from = g?.start ?? GAP.from, to = g?.end ?? GAP.to
  return [{ edge: 'from', label: 'Start of work', at: from, min: GAP.from, max: to - 1, set: !!g, stop: ['Previous entry ends at 14:30', '1m minimum'] }, { edge: 'to', label: 'End of work', at: to, min: from + 1, max: GAP.to, set: !!g, stop: ['1m minimum', 'Next entry starts at 16:30'] }]
}

/** An edge to drag, or to move with the arrow keys. Nothing is committed until it is released. */
export function Grip({ edge, label, at, min, max, set, y, px, step, snap, live, setLive, commit, length, tip, stop, say = when }: Handle & { y: (min: number) => number; px: number; step: number; snap: number; live: Live; setLive: (v: Live) => void; commit: (edge: Edge, at: number) => void; length: number; tip?: string; say?: (min: number) => string }) {
  const drag = useRef<{ y: number; at: number; scale: number } | null>(null)
  const moving = live?.edge === edge
  /** The limit the edge was pushed against. It stays long enough to be read. */
  const [held, setHeld] = useState<0 | 1 | null>(null)
  useEffect(() => { if (held === null || moving) return; const t = setTimeout(() => setHeld(null), 2600); return () => clearTimeout(t) }, [held, moving])
  const push = (raw: number) => setHeld(raw < min - snap / 2 ? 0 : raw > max + snap / 2 ? 1 : null)
  return (
    <li className={`handle ${edge}${moving ? ' live' : ''}`} style={{ top: y(at) }}>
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
      {tip && !set && !live && <em aria-hidden="true">{tip}</em>}
      {moving && <b aria-hidden="true">{say(at)}{length > 0 && ` · ${dur(length)}`}</b>}
      {held !== null && stop && <strong className="limit" role="alert">{stop[held]}</strong>}
    </li>
  )
}

/** Lets the open question be answered on the timeline: drag an edge, or click a time. It fills in the answer, and Save still decides. */
export function Adjust({ k, entries, y, px, live, setLive, onAdjust, tips }: { tips?: boolean; k: Key; entries: Entry[]; y: (min: number) => number; px: number; live: Live; setLive: (v: Live) => void; onAdjust: (a: Answer) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const list = handles(k, entries)
  const snap = px > 4 ? 1 : 5
  const round = (t: number, min: number, max: number) => fit(Math.round(t / snap) * snap, min, max)
  const area = k === 'timer' ? { from: TIMER_START, to: MIDNIGHT } : k === 'overlap' ? OVERLAP : GAP
  const commit = (edge: Edge, at: number) => onAdjust(k === 'timer' ? { key: 'timer', end: at } : k === 'overlap' ? { key: 'overlap', switchAt: at }
    : { key: 'gap', kind: 'worked', from: edge === 'from' ? at : list[0].at, to: edge === 'to' ? at : list[1].at, note: '' })
  const timeAt = (e: React.MouseEvent) => { const b = e.currentTarget.getBoundingClientRect(); return area.from + ((e.clientY - b.top) / b.height) * (area.to - area.from) }
  const click = (t: number) => {
    if (k === 'timer') return commit('end', round(t, TIMER_START + 1, MIDNIGHT))
    if (k === 'overlap') return commit('switch', round(t, OVERLAP.from, OVERLAP.to))
    if (!list[0].set) { const p = plannedIn(GAP.from, GAP.to).find((b) => t >= b.start && t <= b.end); if (p) onAdjust({ key: 'gap', kind: 'worked', from: p.start, to: p.end, note: '' }); return }
    const near = Math.abs(t - list[0].at) <= Math.abs(t - list[1].at) ? list[0] : list[1]
    commit(near.edge, round(t, near.min, near.max))
  }
  const guide = hover !== null && !live && (k !== 'gap' || list[0].set)
  return (
    <>
      <li className="area" data-adjust={k} style={{ top: y(area.from), height: (area.to - area.from) * px }} onClick={(e) => click(timeAt(e))}
        onPointerMove={(e) => e.pointerType === 'mouse' && !e.currentTarget.closest('.phone') && setHover(round(timeAt(e), area.from, area.to))} onPointerLeave={() => setHover(null)} />
      {guide && <li className="guide" aria-hidden="true" style={{ top: y(hover) }}><b>{clock(hover)}</b></li>}
      {list.map((h) => {
        const length = k === 'timer' ? h.at - TIMER_START : k === 'gap' ? list[1].at - list[0].at : 0
        return <Grip key={h.edge} {...h} y={y} px={px} step={1} snap={snap} live={live} setLive={setLive} commit={commit} length={length} tip={tips && h.edge !== 'from' ? TIP[k] : undefined} />
      })}
    </>
  )
}
