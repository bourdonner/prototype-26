import { useEffect, useRef, useState } from 'react'
import { Button, Group, Radio, Stack, TextInput } from '@mantine/core'
import { TimeWheel } from './Wheel'
import { useSuggestion } from './suggest'
import { clock, dur, when, GAP, LONG_TIMER, OVERLAP, PLANNED_END, emptyIn, timerStart, TIMER_START, type Conflicts, type Day, type Device, type Fix, type Key } from './model'

type Option = { value: string; title: string; hint?: string; side?: string; /** Where the answer comes from, above it */ tag?: string; bar?: React.ReactNode }
export type Answer = { key: 'timer'; end: number | null | 'running' } | { key: 'overlap'; switchAt: number; next?: number } | { key: 'gap'; kind: 'worked'; from: number; to: number; note: string } | { key: 'gap'; kind: 'off' | 'unsure' }

/** What was found, in one line. The answers say the rest. */
export const TITLE: Record<Key, string> = { timer: `Timer running for over ${dur(LONG_TIMER)}`, overlap: 'Overlapping entries', gap: 'Planned time not recorded' }
const COPY: Record<Key, { options: Option[] }> = {
  timer: {
    options: [
      { value: 'keep', title: 'Still running' },
      { value: 'plan', title: 'Ended at 17:00', hint: 'End of the planned block', side: '30m' },
      { value: 'other', title: 'Ended at another time' },
      { value: 'remove', title: 'Remove this entry', hint: 'Deletes the recorded time' },
    ],
  },
  overlap: {
    options: [
      { value: 'start', title: 'Switched at 13:50' },
      { value: 'end', title: 'Switched at 14:10' },
      { value: 'other', title: 'Switched at another time' },
    ],
  },
  gap: {
    options: [
      { value: 'all', title: 'Worked 14:30 to 16:30', side: '2h' },
      { value: 'part', title: 'Worked part of it' },
      { value: 'off', title: 'Not worked' },
      { value: 'unsure', title: 'Not sure', hint: 'Will not be added to the total' },
    ],
  },
}

export function Choices({ options, value, onChange, label, name, extra }: { options: Option[]; value: string; onChange: (v: string) => void; label: string; name: string; extra?: (v: string) => React.ReactNode }) {
  return (
    <Radio.Group value={value} onChange={onChange} name={name} aria-label={label}>
      <Stack gap={8}>
        {options.map((o) => (
          <div key={o.value}>
            <Radio.Card value={o.value} className="choice">
              <Radio.Indicator />
              <span className="choice-text">{o.tag && <small className="choice-tag">{o.tag}</small>}<b>{o.title}</b>{o.hint && <small>{o.hint}</small>}{o.bar}</span>
              {o.side && <span className="choice-side">{o.side}</span>}
            </Radio.Card>
            {value === o.value && extra?.(o.value)}
          </div>
        ))}
      </Stack>
    </Radio.Group>
  )
}

/** One question. Nothing is preselected: a suggestion is never saved unless the person picks it. */
/** What the times can be now, given the other entries */
type Bounds = { start: number; hole: { from: number; to: number }; free: [number, number]; tasks: [number, number] }
export function Question({ k, bounds, onMoved, onDraft, onAnswer, effect, onCancel, onLater, device, now, note: context, pulled }: { bounds: Bounds; /** Only times were moved, and there is no answer to give */ onMoved?: () => void; pulled?: Answer | null; onLater?: () => void; note?: string; now: number; k: Key; onDraft?: (a: Answer | null) => void; onAnswer: (a: Answer) => void; effect?: React.ReactNode; onCancel?: () => void; device: Device }) {
  const { start, hole, free, tasks } = bounds, title = TITLE[k]
  const options = COPY[k].options.filter((o) => o.value !== 'plan' || start < PLANNED_END).map((o) => (o.value === 'plan' ? { ...o, side: dur(PLANNED_END - start) } : o.value === 'all' ? { ...o, title: `Worked ${clock(hole.from)} to ${clock(hole.to)}`, side: dur(hole.to - hole.from) } : o))
  const [value, setValue] = useState('')
  const [time, setTime] = useState(0)
  const [to, setTo] = useState(0)
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)

  // Set on the timeline. The form shows it, so there is one answer and one Save.
  useEffect(() => {
    if (!pulled || pulled.key !== k) return
    setTried(false)
    if (pulled.key === 'timer') { setValue('other'); setTime(pulled.end as number) }
    else if (pulled.key === 'overlap') { setValue('other'); setTime(pulled.switchAt) }
    else if (pulled.kind === 'worked') { setValue('part'); setTime(pulled.from); setTo(pulled.to) }
  }, [pulled])

  const answer = ((): Answer | null => {
    if (k === 'timer') {
      const end = value === 'plan' ? PLANNED_END : value === 'other' ? time : null
      return value === 'keep' ? { key: 'timer', end: 'running' } : value === 'remove' ? { key: 'timer', end: null } : end === null ? null : { key: 'timer', end }
    }
    if (k === 'overlap') {
      const at = value === 'start' ? OVERLAP.from : value === 'end' ? OVERLAP.to : value === 'other' ? time : null
      return at === null ? null : { key: 'overlap', switchAt: at }
    }
    if (value === 'off' || value === 'unsure') return { key: 'gap', kind: value }
    if (value === 'all') return { key: 'gap', kind: 'worked', ...hole, note: note.trim() }
    if (value !== 'part') return null
    return { key: 'gap', kind: 'worked', from: time, to, note: note.trim() }
  })()
  const sig = JSON.stringify(answer)
  const draft = useRef(onDraft)
  useEffect(() => { draft.current = onDraft })
  useEffect(() => { draft.current?.(JSON.parse(sig)) }, [sig])

  return (
    <form className={tried && !value ? 'question bad' : 'question'} noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (answer) onAnswer(answer); else if (!value && onMoved) onMoved(); else if (!value) shake(e.currentTarget) }}>
      <h2 tabIndex={-1} data-question>{title}</h2>
      {context && <p className="q-body">{context}</p>}
      <Choices options={options} value={value} name={`${k}-${device}`} label={title}
        onChange={(v) => { setValue(v); setTried(false); setTime(k === 'timer' ? Math.max(PLANNED_END, start + 1) : k === 'overlap' ? (OVERLAP.from + OVERLAP.to) / 2 : hole.from); setTo(hole.to) }}
        extra={(v) => (
          v === 'other' ? <TimeWheel label={k === 'timer' ? 'Ended at' : 'Switched at'} value={time} onChange={setTime} min={(k === 'timer' ? start : tasks[0]) + 1} max={k === 'timer' ? now : tasks[1] - 1} base={k === 'timer' ? start : undefined} why={k === 'timer' ? `The timer started at ${clock(start)}.` : 'Each entry needs 1m.'} />
          : v === 'part' ? <><div className="wheels"><TimeWheel label="From" value={time} onChange={(v) => { setTime(v); setTo(Math.max(to, v + 1)) }} min={free[0]} max={free[1] - 1} why="Other entries take the rest." /><TimeWheel label="To" value={to} onChange={setTo} min={time + 1} max={free[1]} why="Other entries take the rest." /></div><NoteField value={note} onChange={setNote} /></>
          : v === 'all' ? <NoteField value={note} onChange={setNote} /> : null
        )} />
      {tried && !value && <p className="err" role="alert">Select an option.</p>}
      {effect}
      <Group gap={8} mt="md" className="actions">
        {onLater && <Button size="md" variant="default" onClick={onLater}>Later</Button>}
        <Button type="submit" size="md" flex={1}>Save</Button>
        {onCancel && <Button size="md" variant="default" onClick={onCancel}>Cancel</Button>}
      </Group>
    </form>
  )
}
/** Restarts the shake on every try. */
export const shake = (form: HTMLElement) => {
  const el = form.querySelector('[role=radiogroup]')
  if (!el) return
  el.classList.remove('is-shaking'); void (el as HTMLElement).offsetWidth
  el.classList.add('t-input', 'is-shaking')
  el.addEventListener('animationend', (e) => e.target === el && el.classList.remove('is-shaking'))
}
const NoteField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <TextInput className="time" label="Description (optional)" {...useSuggestion(value, 'Homepage design', onChange)} value={value} maxLength={60} onChange={(e) => onChange(e.currentTarget.value)} />
)

export const CONFLICT: Record<Key, string> = {
  timer: 'Two end times saved',
  overlap: 'Two switch times saved',
  gap: 'Two answers saved',
}
/** What one answer does to the day. The two bars share a scale, so the difference can be seen. */
function AnswerBar({ fix, other, start }: { start: number; fix: Fix; other: Fix }) {
  const ends = [fix, other].map((f) => ('end' in f && typeof f.end === 'number' ? f.end : 0)), on = (f: Fix) => 'end' in f && f.end === 'running'
  const [from, to] = 'end' in fix ? [start, Math.max(start + 30, ...ends) + (on(fix) || on(other) ? 30 : 0)] : 'switchAt' in fix ? [13 * 60, 14 * 60 + 30] : [GAP.from, GAP.to]
  const parts = 'end' in fix ? (fix.end === null ? [] : [[from, fix.end === 'running' ? to : fix.end]]) : 'switchAt' in fix ? [[from, fix.switchAt], [fix.next ?? fix.switchAt, to]] : fix.kind === 'worked' ? [[fix.from, fix.to]] : []
  return <span className="answer-bar" aria-hidden="true">{parts.map(([a, b], i) => <i key={i} style={{ left: `${((a - from) / (to - from)) * 100}%`, width: `${((b - a) / (to - from)) * 100}%` }} />)}</span>
}

/** Same question on both devices. Neither version wins by being newer. */
export function Conflict({ k, start, conflicts, device, value, onPick, onChoose, onOther, onLater }: { start: number; value: string; onPick: (from: Device) => void; onLater?: () => void; k: Key; conflicts: Conflicts; device: Device; onChoose: (from: Device) => void; onOther: () => void }) {
  const [tried, setTried] = useState(false)
  const pair = conflicts[k]!
  const title = CONFLICT[k]
  const row = (d: Device): Option => {
    const f = pair[d] as Fix
    const time = 'end' in f ? (f.end === 'running' ? 'Still running' : f.end === null ? 'Remove this entry' : when(f.end)) : 'switchAt' in f ? clock(f.switchAt) : f.kind === 'worked' ? `Worked ${clock(f.from)} to ${clock(f.to)}` : f.kind === 'off' ? 'Not worked' : 'Not sure'
    const side = 'end' in f ? (f.end === 'running' ? undefined : dur((f.end ?? start) - start)) : 'kind' in f && f.kind === 'worked' ? dur(f.to - f.from) : undefined
    return { value: d, title: time, tag: `${d === device ? 'This' : 'Another'} device · ${clock(f.at)}${f.offline ? ' · Offline' : ''}`, side, bar: device === 'phone' && <AnswerBar start={start} fix={f} other={pair[d === 'laptop' ? 'phone' : 'laptop'] as Fix} /> }
  }
  return (
    <form data-conflict className={tried && !value ? 'question bad' : 'question'} noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (value) onChoose(value as Device); else shake(e.currentTarget) }}>
      <h2 tabIndex={-1} data-question>{title}</h2>
      {device === 'phone' && <p className="subject">{problem(k, true, 0).text}</p>}
      <Choices options={device === 'phone' ? [row('phone'), row('laptop')] : [row('laptop'), row('phone')]} value={value} onChange={(v) => { onPick(v as Device); setTried(false) }} name={`conflict-${k}-${device}`} label={title} />
      {tried && !value && <p className="err" role="alert">Select an option.</p>}
      <Group gap={8} mt="md" className="actions">{onLater && <Button size="md" variant="default" onClick={onLater}>Later</Button>}<Button type="submit" size="md" flex={1}>Save</Button></Group>
      <Button variant="subtle" fullWidth mt={4} onClick={onOther}>Neither is correct</Button>
    </form>
  )
}

/** The name of an alert, and what it is about. */
export function problem(k: Key, conflict: boolean, now: number, day?: Day) {
  const start = day ? timerStart(day) : TIMER_START, hole = (day && emptyIn(day)) ?? GAP, empty = `${clock(hole.from)} to ${clock(hole.to)}`
  if (conflict) return { title: CONFLICT[k], text: { timer: 'Client call', overlap: 'Homepage layout, Homepage copy', gap: empty }[k] }
  if (k === 'timer') return { title: TITLE.timer, text: `Client call, ${dur(now - start)}` }
  if (k === 'gap') return { title: TITLE.gap, text: `${empty}, ${dur(hole.to - hole.from)}` }
  return { title: TITLE.overlap, text: '20m counted twice' }
}
