import { Hello } from './Hello'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, Group } from '@mantine/core'
import { IconCalendarOff } from '@tabler/icons-react'
import { Grip, type Edge, type Live } from './Adjust'
import { Effect, Reminder, type ReviewState } from './Review'
import { TimeWheel } from './Wheel'
import { Why } from './Why'
import { Choices, shake } from './Question'
import { Voice } from './Voice'
import { CLIENT, clock, dur, MIDNIGHT as DAY, money, planned, type Block } from './model'
import { overlapIn, splitBlock, twoTasks } from './plan'
import { focusQuestion } from './focus'

const STEP = 15

/** Everything Check today needs on one device. Changes stay a draft on the calendar until they are saved. */
export function useToday(r: ReviewState, auto: boolean) {
  const plan = r.today
  const mixed = (b: Block) => !!twoTasks(b) && !r.kept.includes(b.label)
  const hint = r.linked ? plan.find(mixed) : undefined
  const [picked, setPicked] = useState<string | null>(null)
  const [times, setTimes] = useState<{ from: number; to: number } | null>(null)
  const [cut, setCut] = useState<number | null>(null)
  /** The answer to the suggestion. Nothing is chosen at first, like in Check yesterday. */
  const [choice, setChoice] = useState<'' | 'half' | 'other' | 'one'>('')
  // Opens a block as it is, without the suggestion to split it.
  const [whole, setWhole] = useState(false)
  const [proposal, setProposal] = useState<Block[] | null>(null)
  const [chat, setChat] = useState(false)
  const [last, setLast] = useState<{ before: Block[]; after: Block[] } | null>(null)
  const clear = () => { setTimes(null); setCut(null); setChoice('') }
  // A draft belongs to the plan it was made from.
  useEffect(clear, [plan])
  const block = proposal ? undefined : plan.find((b) => b.id === picked) ?? (auto ? hint : undefined)
  const mode = block ? (mixed(block) && !whole ? 'split' : 'edit') : null
  const at = cut ?? (block ? Math.round((block.start + block.end) / 2 / STEP) * STEP : 0)
  const from = times?.from ?? block?.start ?? 0, to = times?.to ?? block?.end ?? 0
  /** The plan as it would be, with one edge somewhere else if it is being dragged. */
  const draft = (live: Live = null): Block[] => {
    if (proposal) return proposal
    if (!block) return plan
    if (mode === 'split' && choice === 'one') return plan
    if (mode === 'split') return splitBlock(plan, block, live?.at ?? at)
    return plan.map((b) => (b.id === block.id ? { ...b, start: live?.edge === 'from' ? live.at : from, end: live?.edge === 'to' ? live.at : to } : b))
  }
  const send = (today: Block[], text: string) => r.dispatch({ type: 'plan', today, text, by: r.device, at: r.at })
  const save = (after: Block[], text: string) => { const next = [...after].sort((a, b) => a.start - b.start); send(next, text); setLast({ before: plan, after: next }); setPicked(null) }
  /** A task can start from now on. One that already began keeps its start. */
  const first = block ? Math.min(block.start, Math.ceil(r.at)) : 0
  /** The edges that can be dragged, between the first and the last time allowed. */
  const grips = (live: Live, lo: number, hi: number): { edge: Edge; label: string; at: number; min: number; max: number; stop: [string, string] }[] => !block ? [] : mode === 'split'
    ? [{ edge: 'switch', label: 'Start of the second task', at: live?.at ?? at, min: block.start + STEP, max: block.end - STEP, stop: ['15m minimum', '15m minimum'] }]
    : [{ edge: 'from', label: `Start of ${block.label}`, at: live?.edge === 'from' ? live.at : from, min: Math.max(lo, Math.ceil(first / STEP) * STEP), max: to - STEP, stop: [`Now ${clock(r.at)}. Earlier has passed`, '15m minimum'] }, { edge: 'to', label: `End of ${block.label}`, at: live?.edge === 'to' ? live.at : to, min: from + STEP, max: hi, stop: ['15m minimum', 'End of the day'] }]
  return {
    choice, choose: (v: 'half' | 'other' | 'one') => { setCut(null); setChoice(v) }, setCut, grips, first, chat, setChat, forget: () => setLast(null),
    r, plan, hint, block, mode, at, from, to, draft, send, save, proposal, setProposal, changed: !!times,
    pick: (id: string | null, asIs = false) => { clear(); if (id) setChat(false); setPicked(id); setWhole(asIs) },
    move: (edge: Edge, v: number) => (edge === 'switch' ? (setCut(v), setChoice('other')) : setTimes({ from: edge === 'from' ? v : from, to: edge === 'to' ? v : to })),
    setTimes, undo: last && last.after === plan ? () => { send(last.before, 'Plan change undone'); setLast(null) } : null,
  }
}
type Today = ReturnType<typeof useToday>

function Calendar({ t, onTotal }: { t: Today; onTotal: (total: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  const [live, setLive] = useState<Live>(null)
  useLayoutEffect(() => {
    const el = box.current!, read = () => setRoom(el.clientHeight)
    read()
    const o = new ResizeObserver(read); o.observe(el)
    return () => o.disconnect()
  }, [])
  const { block, mode, plan } = t
  const all = [...plan, ...(t.proposal ?? [])]
  // The range comes from what is saved, so the scale never moves under a drag.
  const start = Math.max(DAY, Math.floor((Math.min(DAY + 600, ...all.map((b) => b.start)) - 60) / 60) * 60 - 15)
  const end = Math.min(DAY * 2, Math.ceil((Math.max(DAY + 960, ...all.map((b) => b.end)) + 60) / 60) * 60) + 15
  const px = room / (end - start)
  const y = (min: number) => (min - start) * px
  const air = 4
  const seen = useRef(false)
  useEffect(() => {
    if (!room) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    box.current!.scrollTo({ top: block ? y((block.start + block.end) / 2) - room / 2 : 0, behavior: seen.current && !calm ? 'smooth' : 'instant' })
    seen.current = true
  }, [block?.id, room])
  const shown = [...t.draft(live)].sort((a, b) => a.start - b.start), sum = planned(shown)
  useEffect(() => onTotal(sum), [sum])
  /** A suggestion is reviewed next to the plan as it is now, like Planned and Recorded in Check yesterday. */
  const review = mode === 'split' || !!t.proposal
  const ours = (b: Block) => !!block && (b.id === block.id || b.id === `${block.id}-2`)
  const lane = (b: Block, i: number) => (shown.some((o) => o !== b && o.start < b.end && b.start < o.end) ? (i % 2 ? ' lane-b' : ' lane-a') : '')
  const same = (b: Block) => plan.some((p) => p.id === b.id && p.start === b.start && p.end === b.end && p.label === b.label)
  const hours = Array.from({ length: Math.floor((end - start) / 60) + 1 }, (_, i) => Math.ceil(start / 60) * 60 + i * 60).filter((h) => h <= end)
  const grips = t.grips(live, start + 15, end - 15)
  return (
    <div className={`tl today-cal${live ? ' dragging' : ''}${review ? '' : ' no-plan'}`}>
      <div className="tl-head" aria-hidden="true"><span /><span>Planned</span><span>{review ? 'Suggestion' : 'Planned'}</span></div>
      <div className="tl-scroll" ref={box} tabIndex={0} role="group" aria-label="Timeline">
        {room > 0 && <div className="tl-body" style={{ height: y(end) }}>
          <div className="tl-hours" aria-hidden="true">{hours.map((h) => <span key={h} style={{ top: y(h) }}>{clock(h)}</span>)}</div>
          <ul className="tl-col tl-plan" aria-label="Planned" aria-hidden={!review || undefined}>
            {plan.map((b) => { const height = Math.max(14, (b.end - b.start) * px - air * 2); return <li key={b.id} className={`block plan${height < 46 ? ' short faded' : ''}${shown.some((s) => s.id === b.id && s.start === b.start && s.end === b.end && s.label === b.label) ? ' away' : ' now'}`} style={{ top: y(b.start) + air, height }}><strong>{b.label}</strong><span>{clock(b.start)} to {clock(b.end)}<i className="len"> · {dur(b.end - b.start)}</i></span></li> })}
          </ul>
          <ul className="tl-col" aria-label={review ? 'Suggestion' : 'Planned today'}>
            {shown.map((b, i) => {
              const height = Math.max(14, (b.end - b.start) * px - air * 2)
              return <li key={b.id} className={`block plan${lane(b, i)}${height < 46 ? ' short faded' : ''}${block ? (ours(b) ? ' now' : ' away') : review && same(b) ? ' away' : ''}${same(b) ? '' : ' preview'}`} style={{ top: y(b.start) + air, height }}><strong>{b.label}</strong><span>{clock(b.start)} to {clock(b.end)}<i className="len"> · {dur(b.end - b.start)}</i></span></li>
            })}
            {t.r.at < end && <li className="now-line" aria-label={`Now, ${clock(t.r.at)}`} style={{ top: y(t.r.at) }} />}
            {t.r.linked && !t.proposal && plan.filter((b) => b.id !== block?.id).map((b) => (
              <li key={b.id} className={b === t.hint ? 'pin tip' : 'pin settled'} style={{ top: y(b.start) + air, height: Math.max(44, (b.end - b.start) * px - air * 2) }}><button aria-label={`${b === t.hint ? 'Split' : 'Adjust'}: ${b.label}`} onClick={() => t.pick(b.id)}>{b === t.hint && <Why ai title="AI suggestion" text="2 tasks planned in one block" />}</button></li>
            ))}
            {block && grips.map((g) => <Grip key={g.edge} {...g} set y={y} px={px} step={STEP} snap={STEP} say={clock} live={live} setLive={setLive} commit={t.move} length={mode === 'edit' ? grips[1].at - grips[0].at : 0} />)}
          </ul>
        </div>}
      </div>
    </div>
  )
}

export function Form({ t, onCancel }: { t: Today; onCancel?: () => void }) {
  const { block, mode, plan, r } = t, [tried, setTried] = useState(false)
  if (!block) return null
  const next = t.draft(), warn = overlapIn(next)
  if (mode === 'split') {
    const [one, two] = twoTasks(block)!, half = Math.round((block.start + block.end) / 2 / STEP) * STEP, title = '2 tasks planned in one block'
    return (
      <form className={tried && !t.choice ? 'question bad' : 'question'} data-form="split" noValidate onSubmit={(e) => {
        e.preventDefault(); setTried(true)
        if (t.choice === 'one') { r.keep(block.label); t.pick(null) } else if (t.choice) t.save(next, `${block.label} split into 2 tasks`); else shake(e.currentTarget)
      }}>
        <h2 tabIndex={-1} data-question>{title}</h2>
        <Choices label={title} name={`split-${r.device}`} value={t.choice} onChange={(v) => { setTried(false); t.choose(v as 'half') }}
          options={[{ value: 'half', title: `Split at ${clock(half)}`, hint: `${one}, then ${two}` }, { value: 'other', title: 'Split at another time' }, { value: 'one', title: 'Keep as one task' }]}
          extra={(v) => v === 'other' && <TimeWheel label="Split at" value={t.at - DAY} min={block.start + STEP - DAY} max={block.end - STEP - DAY} why="Each task needs 15m." onChange={(v) => t.setCut(v + DAY)} />} />
        {tried && !t.choice && <p className="err" role="alert">Select an option.</p>}
        {t.choice && <div className="effects" role="status"><Effect day="Planned today" from={planned(plan)} to={planned(next)} /></div>}
        <Group gap={8} mt="md" className="actions"><Button type="submit" size="md" flex={1}>Save</Button></Group>
      </form>
    )
  }
  const { from, to } = t
  return (
    <form className="question" data-form="adjust" onSubmit={(e) => { e.preventDefault(); if (t.changed) t.save(next, `${block.label} moved to ${clock(from)} to ${clock(to)}`); else t.pick(null) }}>
      <h2 tabIndex={-1} data-question>{block.label}</h2>
      <div className="wheels">
        <TimeWheel label="From" value={from - DAY} min={t.first - DAY} max={DAY - 2} why="Earlier times have passed." onChange={(v) => t.setTimes({ from: v + DAY, to: Math.max(to, v + DAY + 1) })} />
        <TimeWheel label="To" value={to - DAY} min={from - DAY + 1} max={DAY - 1} onChange={(v) => t.setTimes({ from, to: v + DAY })} />
      </div>
      {t.changed && <Effect day="Planned today" from={planned(plan)} to={planned(next)} />}
      {warn && <p className="voice-warn">{warn}</p>}
      <Group gap={8} mt="md" className="actions">
        <Button size="md" variant="default" onClick={() => t.save(plan.filter((b) => b.id !== block.id), `${block.label} removed`)}>Remove</Button>
        <Button type="submit" size="md" flex={1}>Save</Button>
        {onCancel && <Button size="md" variant="default" onClick={onCancel}>Cancel</Button>}
      </Group>
    </form>
  )
}

/** A day without a plan says so, and says what to do. */
export const Nothing = ({ t }: { t: Today }) => !t.plan.length && !t.proposal && <div className="nothing"><IconCalendarOff size={28} aria-hidden="true" /><b>Nothing planned today</b><p>{t.r.linked ? 'Speak to the AI to add a task.' : 'Reconnect to add a task.'}</p></div>
export const Undo = ({ t }: { t: Today }) => t.undo && <div className="saved"><p role="status">Plan updated. {dur(planned(t.plan))} planned.</p><Button variant="default" size="xs" onClick={t.undo}>Undo</Button></div>
export const Speak = ({ t, hidden }: { t: Today; hidden?: boolean }) => <Voice at={t.r.at} open={t.chat} onOpen={t.setChat} hidden={hidden} plan={t.plan} online={t.r.linked} onPending={t.setProposal} onApply={t.send} />

/** Laptop: the calendar next to what can be changed, like Check yesterday. */
export type TodayPhase = 'work' | 'planned'
/** A small card in the middle of the screen, with the sun coming up. */
export function TodayHello({ r, phase, onClose }: { r: ReviewState; phase: TodayPhase; onClose: () => void }) {
  const total = planned(r.today)
  return phase === 'planned' ? <Hello key="planned" text="Today is planned" note={`${dur(total)} · ${money(total)} for ${CLIENT}`} float turn="sunrise" done onDone={onClose} /> : null
}

export function TodayWork({ r, still, onDone, onTotal }: { onTotal: (total: number) => void; still: boolean; r: ReviewState; onDone: () => void }) {
  const t = useToday(r, true)
  const root = useRef<HTMLDivElement>(null), first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } focusQuestion(root.current) }, [t.block?.id])
  return (
    <div className="work" inert={still}>
      <Calendar t={t} onTotal={onTotal} />
      <div className="panel" ref={root}>
        <Undo t={t} />
        <Nothing t={t} />
        {t.mode === 'split' && <p className="step">1 suggestion</p>}
        <Form key={t.block?.id} t={t} onCancel={() => t.pick(null)} />
        {!!t.plan.length && <Reminder r={r} />}
        {!t.proposal && <Button size="md" className="finish" variant={t.block ? 'default' : 'filled'} onClick={onDone}>Done</Button>}
      </div>
      <Speak t={t} />
    </div>
  )
}
