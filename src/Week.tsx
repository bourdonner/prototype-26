import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, CloseButton, Tooltip } from '@mantine/core'
import { IconLayersIntersect } from '@tabler/icons-react'
import { CheckMark } from './Check'
import { Adjust, Grip, sideBySide, withLive, type Live } from './Adjust'
import { Ask, calendar, waitingFor, type ReviewState } from './Review'
import { Why } from './Why'
import { Form, useToday } from './Today'
import { Total } from './Total'
import { PlanSwitch } from './PlanSwitch'
import { Details } from './Details'
import { problem } from './Question'
import type { Answer } from './Question'
import { clock, describe, bothTasks, dur, emptyIn, GAP, limits, MIDNIGHT as DAY, nameOf, OVERLAP, PLAN, PLANNED, PLANNED_END, planned, tasksOf, timerStart, TIMER_START, same, when, type Fix, type Key } from './model'
import { focusQuestion } from './focus'

const OTHERS = [['21', 'Mon'], ['24', 'Thu'], ['25', 'Fri'], ['26', 'Sat'], ['27', 'Sun']]
const HOURS = Array.from({ length: 23 }, (_, i) => (i + 1) * 60)
const KEY: Record<string, Key> = { a: 'overlap', b: 'overlap', timer: 'timer', gap: 'gap' }
/** The working part of the day fits the screen. Earlier hours are a scroll away. */
const FIRST = 7.5 * 60

/** The week behind the checks. It draws what is saved, from any device, and everything on it can be changed here too. */
export function Week({ late, r, now, covered, onReview, onToday, noPlan, setNoPlan }: { late: number; noPlan: boolean; setNoPlan: (v: boolean) => void; r: ReviewState; now: number; covered: boolean; onReview: () => void; onToday: () => void }) {
  const t = useToday(r, false)
  const nudge = r.state.nudge, task = nudge && { ...nudge.block, until: nudge.end ?? late, on: nudge.status !== 'ended' }
  const [key, setKey] = useState<Key | null>(null)
  /** The block whose settings are open, with its problem. Without one, `key` is a question opened from its icon. */
  const [entry, setEntry] = useState<string | null>(null)
  const [undo, setUndo] = useState<{ run: () => void } | null>(null)
  const [live, setLive] = useState<Live>(null)
  const [room, setRoom] = useState(0)
  const box = useRef<HTMLDivElement>(null), pop = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = box.current!, read = () => setRoom(el.clientHeight)
    read()
    const o = new ResizeObserver(read); o.observe(el)
    return () => o.disconnect()
  }, [])
  const px = Math.max(44 * 16, room) / (DAY - FIRST), y = (min: number) => min * px
  useEffect(() => { if (room) box.current!.scrollTop = y(FIRST) }, [room])

  const cal = calendar(r)
  const entries = withLive(cal.entries, key ? live : null).map((e) => ({ ...e, end: Math.min(e.end, DAY), until: e.end }))
  const [a, b] = tasksOf(entries)
  const twice = a.end > b.start, lanes = twice || sideBySide(cal.entries, key ? live : null)
  /** What an entry from yesterday still takes of today. It is drawn here, but its hours stay on the day it started. */
  const rest = entries.find((e) => e.until > DAY && !e.disputed)
  const flags = waitingFor(r), empty0 = emptyIn(r.record) ?? GAP
  const { block } = t
  const today = t.draft(key ? null : live).map((x) => ({ ...x, start: x.start - DAY, end: x.end - DAY })).sort((p, q) => p.start - q.start)
  const kept = (x: { id: string; start: number; end: number }) => r.today.some((p) => p.id === x.id && p.start - DAY === x.start && p.end - DAY === x.end)

  const close = () => { if (key) r.reset(); setKey(null); setEntry(null); setLive(null); t.pick(null) }
  const start = () => { t.pick(null); t.forget(); setUndo(null); setLive(null); setEntry(null) }
  /** An icon opens the question about what is wrong. */
  const check = (k: Key) => { start(); setKey(k); if (flags.includes(k)) r.pick(k); else r.go(k) }
  /** A block opens its settings and its problem together. */
  const details = (id: string) => {
    start(); setEntry(id)
    const k = KEY[id]
    if (!k) { if (key) r.reset(); setKey(null); return }
    setKey(k); r.go(k)
    if (k === 'gap' && r.record.gap?.kind !== 'worked') r.setDraft({ key: 'gap', kind: 'worked', ...empty0, note: '' })
  }
  const openToday = (id: string, asIs: boolean) => { if (key) r.reset(); setKey(null); start(); if (asIs) setEntry(id); t.pick(id, asIs) }
  // A check on top, or the same item answered on another device, closes what was open here.
  useEffect(() => { if (covered) { setKey(null); setEntry(null); setUndo(null); t.pick(null); t.forget() } }, [covered])
  useEffect(() => { if (key && r.active !== key) { setKey(null); setEntry(null) } }, [key, r.active])
  // The block of today was saved or removed, so its settings close.
  useEffect(() => { if (entry && !KEY[entry] && !PLAN.some((p) => p.id === entry) && !block) setEntry(null) }, [entry, block])
  /** Remembers the record as it was, so that one Undo brings back the answer and the name. */
  const remember = (k: Key) => {
    const old = r.record[k], { names, edges } = r.record
    setUndo({ run: () => {
      if (r.moved) r.dispatch({ type: 'edges', edges, by: 'laptop', at: r.at })
      if (old) { const { by: _by, at: _at, ...rest } = old; r.answer({ key: k, ...rest } as Answer) } else r.clear(k)
      if (entry && entry !== 'gap' && nameOf({ ...r.record, names }, entry)) r.dispatch({ type: 'rename', id: entry, name: nameOf({ ...r.record, names }, entry), by: 'laptop', at: r.at })
      setUndo(null)
    } })
  }
  /** Any entry can be deleted, and one Undo brings it back. */
  const removeTask = (id: string) => { const { removed } = r.record; r.dispatch({ type: 'removed', removed: [...(removed ?? []), id], by: 'laptop', at: r.at }); r.reset(); setUndo({ run: () => { r.dispatch({ type: 'removed', removed, by: 'laptop', at: r.at }); setUndo(null) } }); setKey(null); setEntry(null) }
  const saveEntry = (name: string) => {
    if (!key || !entry) return
    remember(key)
    if (r.current?.key === 'gap' && r.current.kind !== 'worked') r.answer(r.current)
    else if (key === 'gap') { const g = [r.current, r.record.gap].find((x) => x && 'kind' in x && x.kind === 'worked') as { from: number; to: number }; r.answer({ key: 'gap', kind: 'worked', from: g.from, to: g.to, note: name === 'Client work' ? '' : name }) }
    else {
      if (name !== nameOf(r.record, entry)) r.dispatch({ type: 'rename', id: entry, name, by: 'laptop', at: r.at })
      if (r.current) r.answer(r.current); else if (r.moved) r.saveMoved(); else r.reset()
    }
    setKey(null); setEntry(null)
  }

  const chosen = entry ?? key ?? block?.id
  const kindOf = !entry ? (key ? 'Adjust yesterday' : 'Adjust today') : PLAN.some((p) => p.id === entry) || block ? 'Planned block' : key === 'gap' && r.record.gap?.kind !== 'worked' ? 'New time entry' : 'Time entry'
  const spot = `${entry ? 'block' : 'icon'}-${chosen}`
  const past = PLAN.find((p) => p.id === entry)
  useEffect(() => { if (noPlan && past) setEntry(null) }, [noPlan])
  const range = past ? [past.start, past.end] : key === 'timer' ? [entries.find((e) => e.id === 'timer')?.start ?? TIMER_START, DAY] : key === 'gap' ? [empty0.from, empty0.to] : key ? [a.start, b.end] : block ? [block.start - DAY, block.end - DAY] : null
  useLayoutEffect(() => {
    const el = pop.current, scroll = box.current!
    if (!el || !range) return
    const top = y(range[0]), bottom = y(range[1])
    if (top < scroll.scrollTop || bottom > scroll.scrollTop + scroll.clientHeight) scroll.scrollTop = top - 60
    // The panel sits beside the day and slides up when it would not fit.
    const place = () => {
      const day = scroll.querySelector<HTMLElement>(key || past ? '[data-day=yesterday]' : '[data-day=today]')!, frame = el.offsetParent
      // On a narrow screen the panel is fixed to the bottom instead.
      if (!frame) return
      el.style.left = `${Math.min(day.offsetLeft + day.offsetWidth + 10, frame.clientWidth - el.offsetWidth - 12)}px`
      el.style.top = `${Math.max(8, Math.min(scroll.offsetTop + top - scroll.scrollTop, frame.clientHeight - el.offsetHeight - 12))}px`
    }
    place()
    const o = new ResizeObserver(place); o.observe(el); scroll.addEventListener('scroll', place)
    return () => { o.disconnect(); scroll.removeEventListener('scroll', place) }
  }, [spot, room])
  useEffect(() => { if (chosen) focusQuestion(pop.current) }, [spot])
  const leave = () => { close(); box.current?.focus({ preventScroll: true }) }
  // A press outside the card closes it. A press on a block, a handle or a button has its own meaning, and the scrollbar only scrolls.
  const shut = useRef(leave); shut.current = close
  useEffect(() => {
    if (!chosen || covered) return
    const press = (e: PointerEvent) => {
      const at = e.target as HTMLElement
      if (!at.closest?.('.laptop') || pop.current?.contains(at) || at.closest('button, input, .handle, .block') || (at === box.current && e.offsetX > at.clientWidth)) return
      shut.current()
    }
    document.addEventListener('pointerdown', press)
    return () => document.removeEventListener('pointerdown', press)
  }, [!!chosen, covered])

  const height = (from: number, to: number) => Math.max(14, (to - from) * px - 2)
  /** Too short for its two lines: the text fades at the bottom, and a click shows all of it. */
  const fade = (from: number, to: number) => (height(from, to) < 24 ? ' faded tiny' : height(from, to) < 42 ? ' faded' : '')
  const place = (from: number, to: number) => ({ top: y(from) + 1, height: height(from, to) })
  /** Where the icon of each problem sits */
  const span = (k: Key) => (k === 'timer' ? [entries.find((e) => e.id === 'timer')?.start ?? TIMER_START, entries.find((e) => e.id === 'timer')?.end ?? DAY] : k === 'gap' ? [empty0.from, empty0.to] : [a.start, b.end])
  const hit = (id: string, label: string, from: number, to: number, onClick: () => void, lane = '') => entry !== id && <li key={`${id}-hit`} className={`hit${lane}`} style={{ top: y(from), height: (to - from) * px }}><button aria-label={`Open: ${label}`} onClick={onClick} /></li>
  const tone = (on: boolean) => (on ? ' now' : '')
  const isKey = (id: string) => (entry ? entry === id : key === id) || (!entry && key === 'overlap' && (id === 'a' || id === 'b'))
  const empty = (d: string[]) => <div className="wk-day" key={d[0]} aria-hidden="true"><i /><i /></div>
  const head = (d: string[]) => <div className="wk-head other" key={d[0]}><b>{d[0]}</b><span>{d[1]}<small>– / –</small></span></div>
  /** The likely answers to a problem. With two different answers saved, those are the ones offered. */
  const quick = (k: Key): { label: string; answer: Answer }[] => {
    const both = r.conflicts[k]
    if (both) return [both.laptop, both.phone].map((fix) => { const { by: _by, at: _at, offline: _off, ...rest } = fix; return { label: describe(k, { ...r.record, [k]: fix }).after, answer: { key: k, ...rest } as Answer } })
    return k === 'timer' ? [...(timerStart(r.day) < PLANNED_END ? [{ label: 'Ended at 17:00', answer: { key: k, end: PLANNED_END } as Answer }] : []), { label: 'Still running', answer: { key: k, end: 'running' } }]
      : k === 'overlap' ? [{ label: 'Switched at 13:50', answer: { key: k, switchAt: OVERLAP.from } }, { label: 'Switched at 14:10', answer: { key: k, switchAt: OVERLAP.to } }]
        : [{ label: `Worked ${clock(empty0.from)} to ${clock(empty0.to)}`, answer: { key: k, kind: 'worked', ...empty0, note: '' } }, { label: 'Not worked', answer: { key: k, kind: 'off' } }]
  }
  const alike = (x: Answer, z: Answer | null) => !!z && x.key === z.key && same(x as unknown as Fix, z as unknown as Fix)
  /** Real settings for each kind of block. Only times that can be true are offered. */
  const panel = () => {
    const shut = leave, p = past
    if (p) return <Details key={p.id} kind="Planned block" readOnly name={p.label} from={{ value: p.start }} to={{ value: p.end }} length={p.end - p.start} onClose={shut} />
    if (entry && block) {
      const mixed = t.hint?.id === block.id
      return <Details key={block.id} kind="Planned block" day={DAY} name={block.label} dirty={t.changed} length={t.to - t.from} onClose={shut} problem={mixed ? { title: '2 tasks planned in one block', ai: true, choices: [{ label: 'Split into 2 tasks', pick: () => openToday(block.id, false) }, { label: 'Keep as one', pick: () => r.keep(block.label) }] } : undefined}
        from={{ value: t.from, min: t.first, why: 'Earlier times have passed.', max: DAY * 2 - 2, onChange: (v) => t.setTimes({ from: v, to: Math.max(t.to, v + 1) }) }} to={{ value: t.to, min: t.from + 1, max: DAY * 2 - 1, onChange: (v) => t.setTimes({ from: t.from, to: v }) }}
        onSave={(name) => { t.save(r.today.map((x) => (x.id === block.id ? { ...x, label: name, start: t.from, end: t.to } : x)), `${name} changed`); setEntry(null) }} onDelete={() => { t.save(r.today.filter((x) => x.id !== block.id), `${block.label} removed`); setEntry(null) }} />
    }
    const gone = r.current?.key === 'gap' && r.current.kind !== 'worked'
    const e = r.list.find((x) => x.id === entry) ?? (entry === 'gap' ? { id: 'gap', start: empty0.from, end: empty0.to, label: 'Client work', source: 'added' as const, running: false } : undefined)
    if (!e || !key || r.active !== key) return null
    const set = (a: Answer) => r.setDraft(a)
    const worked = (from: number, to: number) => set({ key: 'gap', kind: 'worked', from, to, note: '' })
    const isNew = e.id === 'gap' && r.record.gap?.kind !== 'worked'
    const [lo, hi] = limits(r.list, e.id), [first, second] = tasksOf(r.list), alone = !bothTasks(r.record)
    const rest = 'Other entries take the rest.', least = 'Each entry needs 1m.', asked = first.end > second.start, joined = first.end === second.start
    /** The two tasks move together while they touch, inside the time that both recorded. Outside it, only one of them moves. */
    const tasks = (switchAt: number, next: number) => set({ key: 'overlap', switchAt, ...(next !== switchAt && { next }) })
    const from = e.id === 'gap' ? { value: e.start, min: lo, max: hi - 1, why: rest, onChange: (v: number) => worked(v, Math.max(e.end, v + 1)) }
      : e.id === 'b' ? { value: e.start, min: alone ? lo : first.start + 1, max: e.end - 1, why: least, onChange: (v: number) => tasks(joined && v <= OVERLAP.to ? v : Math.min(first.end, v), v) }
        : { value: e.start, min: lo, max: (e.id === 'a' && asked ? second.start : Math.min(e.end, DAY)) - 1, why: e.id === 'timer' && lo ? rest : least, onChange: (v: number) => r.move(e.id as 'a' | 'timer', v) }
    const to = e.id === 'gap' ? { value: e.end, min: e.start + 1, max: hi, why: rest, onChange: (v: number) => worked(e.start, v) }
      : e.id === 'a' ? { value: e.end, min: e.start + 1, max: alone ? hi : second.end - 1, why: least, onChange: (v: number) => tasks(v, joined && v >= OVERLAP.from ? v : Math.max(second.start, v)) }
        : e.id === 'b' ? { value: e.end, min: (asked ? first.end : e.start) + 1, max: hi, why: hi < DAY ? rest : least, onChange: (v: number) => r.move('b', v) }
          : { value: e.end, min: e.start + 1, max: r.at, why: `The timer started at ${clock(e.start)}.`, running: e.running, onChange: (v: number) => set({ key: 'timer', end: v }), onEnd: () => set({ key: 'timer', end: Math.max(PLANNED_END, e.start + 1) }) }
    return <Details key={e.id} kind={isNew ? 'New time entry' : 'Time entry'} name={e.label} dirty={!!r.current || r.moved} from={from} to={to} empty={gone} length={gone ? 0 : e.end - e.start} onClose={shut} onSave={saveEntry}
      problem={flags.includes(key) ? { title: problem(key, r.disputed.includes(key), now).title, choices: quick(key).map((c) => ({ label: c.label, on: alike(c.answer, r.current), pick: () => set(c.answer) })) } : undefined}
      onDelete={isNew ? undefined : e.id === 'a' || e.id === 'b' ? () => removeTask(e.id) : () => { remember(key); if (e.id === 'gap') r.clear('gap'); else r.answer({ key: 'timer', end: null }); setKey(null); setEntry(null) }} />
  }
  return (
    <div className={`wk${live ? ' dragging' : ''}${noPlan ? ' no-plan' : ''}`} onKeyDown={(e) => { if (e.key === 'Escape' && chosen) { e.stopPropagation(); leave() } }}>
      <div className="wk-row wk-heads">
        <span />
        {head(OTHERS[0])}
        <div className="wk-head" data-head="yesterday"><b>22</b><span>Tue<small>{twice && !live && <Tooltip classNames={{ tooltip: "why" }} label="Overlapping entries, 20m counted twice" withArrow><IconLayersIntersect size={14} role="img" aria-label="Overlapping entries" /></Tooltip>}{!r.left && <CheckMark size={14} label="Checked" />}<Total value={dur(r.saved)} /> / {dur(PLANNED)}</small></span>
          {r.left ? <Button size="xs" aria-label={`Check yesterday, ${r.left} left`} onClick={onReview}>Check yesterday<span className="more-words">, {r.left} left</span></Button> : <PlanSwitch hidden={noPlan} onChange={setNoPlan} />}</div>
        <div className="wk-head is-today" data-head="today"><b>23</b><span>Wed<small><strong>{task ? dur(task.until - task.start) : '0m'}</strong> / {dur(planned(r.today))}</small></span><Button size="xs" variant="default" onClick={onToday}>Check today</Button></div>
        {OTHERS.slice(1).map(head)}
      </div>
      <div className="wk-scroll" ref={box} tabIndex={0} role="group" aria-label="Week calendar">
        {room > 0 && <div className="wk-row wk-body" style={{ height: y(DAY) }}>
          <div className="wk-hours" aria-hidden="true">{HOURS.map((h) => <span key={h} style={{ top: y(h) }}>{clock(h)}</span>)}</div>
          {empty(OTHERS[0])}
          <div className="wk-day" data-day="yesterday">
            <ul aria-label="Planned yesterday" aria-hidden={noPlan || undefined}>{PLAN.map((p) => <li key={p.id} className={`block plan${fade(p.start, p.end)}${tone(entry === p.id)}`} style={place(p.start, p.end)}><strong>{p.label}</strong><span>{clock(p.start)} – {clock(p.end)}</span></li>)}{!covered && !noPlan && PLAN.map((p) => hit(p.id, `${p.label}, planned`, p.start, p.end, () => details(p.id)))}</ul>
            <ul aria-label="Recorded yesterday">
              {cal.focus && !entries.some((e) => e.id === 'gap') && <li className={`hole${cal.focus.text === 'Nothing recorded' ? '' : ' answered'}${tone(key === 'gap')}`} style={place(cal.focus.from, cal.focus.to)}>{cal.focus.text}</li>}
              {entries.map((e) => {
                const lane = lanes && (e.id === 'a' || e.id === 'b') ? ` lane-${e.id}` : ''
                return <li key={e.id} className={`block rec${fade(e.start, e.end)}${lane}${e.running ? ' running' : ''}${e.disputed ? ' disputed' : ''}${e.until > DAY ? ' over' : ''}${cal.preview.includes(e.id) ? ' preview' : ''}${tone(isKey(e.id))}`} style={place(e.start, e.end)}>
                  <strong>{e.label}</strong><span>{e.disputed ? cal.disputedText[e.id as 'timer' | 'gap'] : e.running ? `${clock(e.start)}, still running` : `${clock(e.start)} – ${when(e.until)}`}</span>
                  {!e.disputed && !lane && height(e.start, e.end) > 60 && <span>{dur(e.until - e.start)}</span>}
                  {e.until > DAY && !e.disputed && <span className="past">Continues after midnight</span>}
                </li>
              })}
              {key === 'timer' && cal.dropped && !live && <li className="dropped" style={place(cal.dropped[0], DAY)}>{dur(cal.dropped[1] - cal.dropped[0])} not counted</li>}
              <li className={twice ? 'twice' : 'twice gone'} aria-hidden={!twice} style={{ top: y(b.start), height: Math.max(0, a.end - b.start) * px }}><span>{twice && `${dur(a.end - b.start)} counted twice`}</span></li>
              {!covered && entries.map((e) => hit(e.id, e.id === 'gap' ? `${e.label}, ${clock(e.start)} to ${clock(e.end)}` : e.label, e.start, e.end, () => details(e.id), twice && (e.id === 'a' || e.id === 'b') ? ` lane-${e.id}` : ''))}
              {!covered && !entries.some((e) => e.id === 'gap') && emptyIn(r.day) && hit('gap', `${clock(emptyIn(r.day)!.from)} to ${clock(emptyIn(r.day)!.to)}, not recorded`, emptyIn(r.day)!.from, emptyIn(r.day)!.to, () => details('gap'))}
              {!covered && flags.filter((k) => k !== key).map((k) => { const [from, to] = span(k); return <li key={k} className={`pin ${k}`} style={{ top: y(from), height: (to - from) * px }}><button aria-label={`Check: ${problem(k, r.disputed.includes(k), now).title}`} onClick={() => check(k)}><Why {...problem(k, r.disputed.includes(k), now, r.record)} /></button></li> })}
              {key && r.adjusting === key && <Adjust key={key} k={key} entries={entries} y={y} px={px} live={live} setLive={setLive} onAdjust={entry ? r.setDraft : r.adjust} onEdge={r.move} />}
            </ul>
          </div>
          <div className="wk-day is-today" data-day="today">
            <ul aria-label="Planned today">
              {today.map((x) => <li key={x.id} className={`block plan${fade(x.start, x.end)}${tone(!!block && (x.id === block.id || x.id === `${block.id}-2`))}${kept(x) ? '' : ' preview'}`} style={place(x.start, x.end)}><strong>{x.label}</strong><span>{clock(x.start)} – {clock(x.end)}</span></li>)}
              {!covered && r.today.map((x) => x.id !== block?.id && hit(x.id, x.label, x.start - DAY, x.end - DAY, () => openToday(x.id, true)))}
              {!covered && t.hint && t.hint.id !== block?.id && <li className="pin tip" style={{ top: y(t.hint.start - DAY), height: (t.hint.end - t.hint.start) * px }}><button aria-label={`Split: ${t.hint.label}`} onClick={() => openToday(t.hint!.id, false)}><Why ai title="AI suggestion" text="2 tasks planned in one block" /></button></li>}
              {block && t.grips(live, DAY, DAY * 2 - 1).map((g) => <Grip key={g.edge} {...g} set y={(m) => y(m - DAY)} px={px} step={15} snap={15} say={clock} live={live} setLive={setLive} commit={t.move} length={t.mode === 'edit' ? t.to - t.from : 0} />)}
            </ul>
            <ul aria-label="Recorded today">
              {task && <li className={`block rec${task.on ? ' running' : ''}`} style={place(task.start - DAY, task.until - DAY)}><strong>{task.label}</strong><span>{clock(task.start)}{task.on ? ', running' : ` – ${clock(task.until)}`}</span></li>}
              {rest && <li className={`block rec rest${rest.running ? ' running' : ''}${cal.preview.includes(rest.id) ? ' preview' : ''}${tone(key === 'timer')}`} style={{ top: 0, height: height(0, rest.until - DAY) }}><strong>{rest.label}</strong><span>Started yesterday</span><span>{rest.running ? 'Still running' : `Ended at ${clock(rest.until)}`}</span><span>Counted on Tue</span></li>}
              {rest && !covered && key !== 'timer' && hit('rest', `${rest.label}, continued from Tue`, 0, rest.until - DAY, () => details('timer'))}
            </ul>
            <div className="wk-now" role="img" aria-label={`Now, ${clock(task ? late : now)}`} style={{ top: y((task ? late : now) - DAY) }} />
          </div>
          {OTHERS.slice(1).map(empty)}
        </div>}
      </div>
      {chosen && !covered && (
        <div className="wk-pop" ref={pop} role="dialog" aria-label={kindOf}>
          <CloseButton className="wk-x" aria-label="Close" onClick={leave} />
          {entry ? panel() : key ? r.active === key && <Ask r={r} onSave={(k) => { if (k) remember(k); setKey(null) }} /> : <Form key={block!.id} t={t} />}
        </div>
      )}
      {!covered && !chosen && (undo
        ? <div className="wk-saved"><p role="status">Yesterday updated. {dur(r.saved)} recorded.</p><Button size="xs" variant="default" onClick={undo.run}>Undo</Button><CloseButton aria-label="Dismiss" onClick={() => setUndo(null)} /></div>
        : t.undo && <div className="wk-saved"><p role="status">Plan updated. {dur(planned(r.today))} planned.</p><Button size="xs" variant="default" onClick={t.undo}>Undo</Button><CloseButton aria-label="Dismiss" onClick={t.forget} /></div>)}
    </div>
  )
}
