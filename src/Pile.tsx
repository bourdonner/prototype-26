import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { StatusBar } from './StatusBar'
import { Button, CloseButton, Group, NativeSelect } from '@mantine/core'
import { IconX } from '@tabler/icons-react'
import { CheckMark } from './Check'
import { Checked } from './Checked'
import { Choices, shake } from './Question'
import { alerts, Effect } from './Review'
import { Total } from './Total'
import { focusQuestion } from './focus'
import { CLIENT, clock, dur, money, RATE } from './model'
import { Grip, type Edge, type Live } from './Adjust'
import { TimeWheel } from './Wheel'
import { contested, groups, lanes, lastStarted, only, PILE, room as limits, settle, shift, sum, type Piece } from './stack'

/** The day both screens share. In this test a change reaches them at the same time. */
export function usePile() {
  const [past, setPast] = useState<Piece[][]>([PILE])
  const list = past.at(-1)!
  return { list, open: groups(list), first: past.length === 1, save: (next: Piece[]) => setPast([...past, next]), undo: () => setPast(past.slice(0, -1)), reset: () => setPast([PILE]) }
}
type Shared = ReturnType<typeof usePile>

/** s0 is the start of the first entry of the list, e0 its end. */
const edgeOf = (edge: string): [number, 'start' | 'end'] => [Number(edge.slice(1)), edge[0] === 's' ? 'start' : 'end']

/** What one screen is answering. The draft shows on the calendar and in the total before it is saved. */
function useAnswer(p: Shared) {
  const [skipped, setSkipped] = useState(0)
  const root = useRef<HTMLDivElement>(null), moved = useRef(false)
  const group = p.open.length ? p.open[skipped % p.open.length] : null
  const [how, setHow] = useState(''), [task, setTask] = useState(''), [parts, setParts] = useState<Record<number, string>>({})
  /** Times moved by hand, on top of whatever was shown, and the end being dragged now */
  const [drawn, setDrawn] = useState<Piece[] | null>(null), [live, setLive] = useState<Live>(null)
  const clear = () => { setHow(''); setTask(''); setParts({}); setDrawn(null); setLive(null) }
  // A change saved on the other screen makes the draft old.
  useEffect(() => { clear(); setSkipped(0) }, [p.list])
  useEffect(() => { if (moved.current) focusQuestion(root.current); moved.current = false }, [group])
  const rows = group ? contested(group) : []
  const pick = !group ? null : how === 'last' ? lastStarted(group) : how === 'one' && task ? only(task) : how === 'parts' ? (s: { start: number }) => parts[s.start] || null : null
  const still = drawn ?? (group && pick ? settle(p.list, group, pick) : p.list)
  const shown = live ? shift(still, ...edgeOf(live.edge), live.at) : still
  const full = (how === 'times' && !!drawn) || how === 'last' || (how === 'one' && !!task) || (how === 'parts' && rows.every((s) => parts[s.start]))
  return {
    p, root, group, rows, how, task, parts, shown, still, live, setLive, full, ids: group?.map((g) => g.id) ?? [],
    move: (i: number, side: 'start' | 'end', at: number) => { setHow('times'); setDrawn(shift(still, i, side, at)) },
    left: shown === p.list || !group ? 0 : groups(shown).length - p.open.length + 1,
    choose: (v: string) => { clear(); setHow(v) }, setTask, setPart: (at: number, id: string) => setParts({ ...parts, [at]: id }),
    save: () => { moved.current = true; p.save([...shown].sort((x, y) => x.start - y.start)) }, undo: () => { moved.current = true; p.undo() },
    later: p.open.length > 1 ? () => { moved.current = true; clear(); setSkipped(skipped + 1) } : undefined,
  }
}
type Answer = ReturnType<typeof useAnswer>

/** One question for any number of entries. The number of answers does not grow with them. */
function PileForm({ a, device }: { a: Answer; device: string }) {
  const { group, rows } = a, [tried, setTried] = useState(false)
  if (!group) return null
  const ids = [...new Map(group.map((p) => [p.id, p.label]))], title = `${ids.length} overlapping entries`, name = new Map(ids)
  const tasks = (of: string[]) => [{ value: '', label: 'Select a task', disabled: true }, ...of.map((id) => ({ value: id, label: name.get(id)! }))]
  return (
    <form className={tried && !a.how ? 'question bad' : 'question'} noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (a.full) a.save(); else if (!a.how) shake(e.currentTarget) }}>
      <h2 tabIndex={-1} data-question>{title}</h2>
      <Choices label={title} name={`pile-${device}`} value={a.how} onChange={(v) => { setTried(false); a.choose(v) }}
        options={[{ value: 'last', title: 'Last started counts', hint: 'Earlier entries continue when it ends' }, { value: 'one', title: 'One entry counts' }, { value: 'parts', title: 'Set each interval', hint: `${rows.length} intervals` }, { value: 'times', title: 'Set the times', hint: device === 'laptop' ? 'Drag on the timeline' : 'Start and end of each entry' }]}
        extra={(v) => v === 'one' ? <NativeSelect className="pile-pick" size="md" aria-label="Entry that counts" data={tasks(ids.map(([id]) => id))} value={a.task} error={tried && !a.task && 'Select a task.'} onChange={(e) => a.setTask(e.currentTarget.value)} />
          : v === 'parts' ? <ul className="pile-parts">{rows.map((s) => <li key={s.start}><span><b>{clock(s.start)} to {clock(s.end)}</b><small>{dur(s.end - s.start)}</small></span><NativeSelect size="md" aria-label={`${clock(s.start)} to ${clock(s.end)}`} data={tasks(s.ids)} value={a.parts[s.start] ?? ''} error={tried && !a.parts[s.start] && 'Select a task.'} onChange={(e) => a.setPart(s.start, e.currentTarget.value)} /></li>)}</ul>
          : v === 'times' && (device === 'phone' || a.still !== a.p.list) ? <ul className="pile-times">{a.shown.map((p, i) => ({ p, i })).filter(({ p }) => a.ids.includes(p.id)).map(({ p, i }) => <li key={i}><b>{p.label}</b>{device === 'laptop' ? <span>{clock(p.start)} to {clock(p.end)}</span>
            : <><TimeWheel label="From" value={p.start} min={limits(a.still, i, a.ids, 'start')[0]} max={p.end - 1} why="Another entry takes the rest." onChange={(t) => a.move(i, 'start', t)} /><TimeWheel label="To" value={p.end} min={p.start + 1} max={limits(a.still, i, a.ids, 'end')[1]} why="Another entry takes the rest." onChange={(t) => a.move(i, 'end', t)} /></>}</li>)}</ul> : null} />
      {tried && a.how === 'times' && !a.full && <p className="err" role="alert">Change a start or an end.</p>}
      {tried && !a.how && <p className="err" role="alert">Select an option.</p>}
      {a.shown !== a.p.list && <div className="effects" role="status"><Effect day="Yesterday" from={sum(a.p.list)} to={sum(a.shown)} />{a.full && a.left > 0 && <p className="pile-left">The other entries still overlap. That is the next alert.</p>}</div>}
      <Group gap={8} mt="md" className="actions">{a.later && <Button size="md" variant="default" onClick={a.later}>Later</Button>}<Button type="submit" size="md" flex={1}>Save</Button></Group>
    </form>
  )
}

/** The calendar of the day, with as many columns as the entries need. */
function PileDay({ a }: { a: Answer }) {
  const box = useRef<HTMLDivElement>(null), [room, setRoom] = useState(0)
  useLayoutEffect(() => { const el = box.current!, read = () => setRoom(el.clientHeight); read(); const o = new ResizeObserver(read); o.observe(el); return () => o.disconnect() }, [])
  // The day grows when something was moved outside it.
  const { group, shown, still } = a, from = Math.max(0, Math.min(525, Math.floor(Math.min(...still.map((p) => p.start)) / 60) * 60 - 15)), to = Math.max(1035, Math.ceil(Math.max(...still.map((p) => p.end)) / 60) * 60 + 15)
  const span = group && [group[0].start, Math.max(...group.map((p) => p.end))]
  const px = Math.max(room / (to - from), span ? (room * 0.84) / (span[1] - span[0]) : 0), y = (t: number) => (t - from) * px
  useEffect(() => { if (room) box.current!.scrollTo({ top: span ? y((span[0] + span[1]) / 2) - room / 2 : 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }) }, [room, group])
  // The columns wait for the slider to be released.
  const at = lanes(still), ids = group?.map((p) => p.id), step = px > 2 ? 30 : 60, times = new Map<string, number>()
  const hours = Array.from({ length: Math.floor((to - 15 - from) / step) + 1 }, (_, i) => Math.ceil(from / 60) * 60 + i * step)
  const column = (i: number) => { const [lane, of] = at.get(still[i]) ?? [0, 1]; return { of, left: `calc(${(lane / of) * 100}% + ${lane ? 3 : 0}px)`, right: `calc(${(1 - (lane + 1) / of) * 100}% + ${lane + 1 < of ? 3 : 0}px)` } }
  return (
    <div className={a.live ? 'tl pile-day dragging' : 'tl pile-day'}>
      <div className="tl-head"><span /><span>Recorded</span></div>
      <div className="tl-scroll" ref={box} tabIndex={0} role="group" aria-label="Timeline">
        {room > 0 && <div className="tl-body" style={{ height: (to - from) * px }}>
          <div className="tl-hours" aria-hidden="true">{hours.map((t) => <span key={t} className={t % 60 ? 'minor' : ''} style={{ top: y(t) }}>{clock(t)}</span>)}</div>
          <ul className="tl-col" aria-label="Recorded">
            {shown.map((p, i) => {
              const { of, left, right } = column(i), height = Math.max(14, (p.end - p.start) * px - 6), n = times.get(p.id) ?? 0; times.set(p.id, n + 1)
              return <li key={`${p.id}-${n}`} className={`block rec${!group ? '' : ids!.includes(p.id) ? ' now' : ' away'}${height < 46 ? ' short' : ''}${shown !== a.p.list && ids?.includes(p.id) ? ' preview' : ''}`} style={{ top: y(p.start) + 3, height, left, right }}><strong>{p.label}</strong><span>{clock(p.start)} to {clock(p.end)}{of < 3 && <i className="len"> · {dur(p.end - p.start)}</i>}</span></li>
            })}
            {group && contested(shown.filter((p) => ids!.includes(p.id))).map((s) => <li key={`c${s.start}`} className="twice" aria-hidden="true" style={{ top: y(s.start), height: (s.end - s.start) * px }} />)}
            {group && shown.map((p, i) => ids!.includes(p.id) && (['start', 'end'] as const).map((side) => {
              const [min, max] = limits(still, i, ids!, side), { of, left, right } = column(i), stop: [string, string] = side === 'start' ? [min ? `Previous entry ends at ${clock(min)}` : 'Start of the day', '1m minimum'] : ['1m minimum', max < 1440 ? `Next entry starts at ${clock(max)}` : 'End of the day']
              return <Grip key={side + i} edge={`${side[0]}${i}` as Edge} place={{ left, right }} label={`${side === 'start' ? 'Start' : 'End'} of ${p.label}`} at={p[side]} min={min} max={max} set stop={stop} y={y} px={px} step={5} snap={5} live={a.live} setLive={a.setLive} commit={(_, t) => a.move(i, side, t)} length={of < 3 ? p.end - p.start : 0} />
            }))}
          </ul>
        </div>}
      </div>
    </div>
  )
}

/** The same stretch on a narrow screen: one line for each entry. */
function PileStrip({ a }: { a: Answer }) {
  const group = a.group!, from = Math.floor(group[0].start / 60) * 60, to = Math.ceil(Math.max(...group.map((p) => p.end)) / 60) * 60
  const bar = (s: { start: number; end: number }) => ({ left: `${((s.start - from) / (to - from)) * 100}%`, width: `${((s.end - s.start) / (to - from)) * 100}%` })
  const ids = [...new Map(group.map((p) => [p.id, p.label]))], open = contested(a.shown.filter((p) => ids.some(([id]) => id === p.id) && p.end > from && p.start < to))
  return (
    <div className="strip pile-strip" aria-hidden="true">
      {ids.map(([id, label]) => { const mine = a.shown.filter((p) => p.id === id); return <div key={id} className="strip-row"><p><b>{label}</b><span>{mine.length === 1 ? `${clock(mine[0].start)} to ${clock(mine[0].end)}` : dur(sum(mine))}</span></p><div>{mine.map((p, i) => <i key={i} className={a.shown === a.p.list ? '' : 'draft'} style={bar(p)} />)}{open.filter((s) => s.ids.includes(id)).map((s) => <i key={`t${s.start}`} className="twice" style={bar(s)} />)}</div></div> })}
      <p className="strip-ends"><span>{clock(from)}</span><span>{clock(to)}</span></p>
    </div>
  )
}

const Closed = ({ p, onOpen }: { p: Shared; onOpen: () => void }) => (
  <div className="pile-closed"><h2>Yesterday</h2><b>{dur(sum(p.list))}</b><Button size="md" onClick={onOpen}>{p.open.length ? `Check yesterday, ${p.open.length} left` : 'See the result'}</Button></div>
)

export function PileLaptop({ p, behind }: { p: Shared; /** The page the check opens over */ behind: React.ReactNode }) {
  const a = useAnswer(p), [open, setOpen] = useState(true), total = sum(a.shown), done = !p.open.length
  if (!open) return <Closed p={p} onOpen={() => setOpen(true)} />
  return (
    <><div inert aria-hidden="true">{behind}</div><div className="veil">
      <div className={done ? 'modal opening finished' : 'modal'} role="dialog" aria-label="Check yesterday" ref={a.root} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
        {done && <Checked r={{ saved: total }} onDone={() => setOpen(false)} />}
        <div className="top" inert={done}>
          <div><h2>Check yesterday</h2><p>Tuesday, December 22 · {CLIENT}, ${RATE}/h</p></div>
          <div className="sum"><div className="total"><Total value={dur(total)} /><i className="dot" aria-hidden="true" /><Total tag="span" value={money(total)} className="money" /></div><CloseButton size="lg" aria-label="Close and finish later" onClick={() => setOpen(false)} /></div>
        </div>
        <div className="work" inert={done}>
          <PileDay a={a} />
          <div className="panel"><p className="step">{alerts(p.open.length)}</p><PileForm key={a.group?.map((g) => g.id + g.start).join()} a={a} device="laptop" />{!p.first && <Button variant="subtle" className="undo" onClick={a.undo}>Undo last answer</Button>}</div>
        </div>
      </div>
    </div></>
  )
}

export function PilePhone({ p }: { p: Shared }) {
  const a = useAnswer(p), [open, setOpen] = useState(true), [saved, setSaved] = useState(false), total = sum(a.shown), done = !p.open.length
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(false), 6000); return () => clearTimeout(t) }, [saved, p.list])
  return (
    <section className="phone" aria-label="Phone">
      <StatusBar time="09:12" online />
      {!open ? <Closed p={p} onOpen={() => setOpen(true)} /> : (
        <section className="day-page" aria-label="Check yesterday" ref={a.root} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
          {done && <Checked r={{ saved: total }} onDone={() => setOpen(false)} />}
          <header className="s-top" inert={done}><button className="s-x" aria-label="Close and finish later" onClick={() => setOpen(false)}><IconX size={24} /></button><span className="pill">{alerts(p.open.length)}</span><Total value={dur(total)} className="hours" /></header>
          <div className="ph-scroll s-body" inert={done} tabIndex={-1}>{a.group && <PileStrip a={a} />}<div className="s-ask"><PileForm key={a.group?.map((g) => g.id + g.start).join()} a={{ ...a, save: () => { a.save(); setSaved(true) } }} device="phone" /></div></div>
          {saved && !done && !a.how && <div className="day-toast" role="status"><CheckMark size={24} />Saved<button onClick={() => { setSaved(false); a.undo() }}>Undo</button></div>}
        </section>
      )}
    </section>
  )
}
