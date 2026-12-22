import { useEffect, useRef, useState } from 'react'
import { Button, Group, Radio, Stack, TextInput } from '@mantine/core'
import { TimeWheel } from './Wheel'
import { clock, dur, when, GAP, LONG_TIMER, OVERLAP, PLANNED_END, TIMER_START, type Conflicts, type Device, type Fix, type Key } from './model'

type Option = { value: string; title: string; hint?: string; side?: string }
export type Answer = { key: 'timer'; end: number | null | 'running' } | { key: 'overlap'; switchAt: number } | { key: 'gap'; kind: 'worked'; from: number; to: number; note: string } | { key: 'gap'; kind: 'off' | 'unsure' }

/** The system speaking: the rule that flagged the entry, the data, then the question. */
const COPY: Record<Key, { title: string; body: (now: number) => string; options: Option[] }> = {
  timer: {
    title: 'Is this timer still active?',
    body: (now) => `Timers running for more than ${dur(LONG_TIMER)} are flagged. This one started yesterday at ${clock(TIMER_START)} and has been running for ${dur(now - TIMER_START)}.`,
    options: [
      { value: 'keep', title: 'Yes, still running' },
      { value: 'plan', title: 'No, it ended at 17:00', hint: 'End of the planned block', side: '30m' },
      { value: 'other', title: 'No, it ended at another time' },
      { value: 'remove', title: 'Remove this entry', hint: 'Deletes the recorded time' },
    ],
  },
  overlap: {
    title: 'When did you switch tasks?',
    body: () => 'Overlapping entries are flagged because the same time is counted twice. These entries overlap from 13:50 to 14:10. The total is the same for any time you select.',
    options: [
      { value: 'start', title: '13:50', hint: 'Homepage copy started' },
      { value: 'end', title: '14:10', hint: 'Homepage layout ended' },
      { value: 'other', title: 'Another time in between' },
    ],
  },
  gap: {
    title: 'Did you work from 14:30 to 16:30?',
    body: () => 'Planned time with nothing recorded is flagged. This period has 2h planned and 0m recorded.',
    options: [
      { value: 'all', title: 'Yes, all of it', side: '2h' },
      { value: 'part', title: 'Yes, part of it' },
      { value: 'off', title: 'No' },
      { value: 'unsure', title: 'Not sure', hint: 'Not added to the total' },
    ],
  },
}

function Choices({ options, value, onChange, label, name, extra }: { options: Option[]; value: string; onChange: (v: string) => void; label: string; name: string; extra?: (v: string) => React.ReactNode }) {
  return (
    <Radio.Group value={value} onChange={onChange} name={name} aria-label={label}>
      <Stack gap={8}>
        {options.map((o) => (
          <div key={o.value}>
            <Radio.Card value={o.value} className="choice">
              <Radio.Indicator />
              <span className="choice-text"><b>{o.title}</b>{o.hint && <small>{o.hint}</small>}</span>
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
export function Question({ k, onDraft, onAnswer, effect, onCancel, onLater, device, now, note: context, pulled }: { pulled?: Answer | null; onLater?: () => void; note?: string; now: number; k: Key; onDraft?: (a: Answer | null) => void; onAnswer: (a: Answer) => void; effect?: React.ReactNode; onCancel?: () => void; device: Device }) {
  const { title, body, options } = COPY[k]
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
    if (value === 'all') return { key: 'gap', kind: 'worked', ...GAP, note: note.trim() }
    if (value !== 'part') return null
    return { key: 'gap', kind: 'worked', from: time, to, note: note.trim() }
  })()
  const sig = JSON.stringify(answer)
  const draft = useRef(onDraft)
  useEffect(() => { draft.current = onDraft })
  useEffect(() => { draft.current?.(JSON.parse(sig)) }, [sig])

  const cta = !answer ? 'Save' : answer.key === 'timer' ? (answer.end === 'running' ? 'Keep it running' : answer.end === null ? 'Remove entry' : `End timer at ${when(answer.end)}`)
    : answer.key === 'overlap' ? `Switch at ${clock(answer.switchAt)}` : answer.kind === 'worked' ? `Add ${dur(answer.to - answer.from)}` : answer.kind === 'off' ? 'Save as not worked' : 'Leave out of total'

  return (
    <form className="question" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (answer) onAnswer(answer) }}>
      <h2 tabIndex={-1} data-question>{title}</h2>
      <p className="q-body">{context ?? body(now)}</p>
      <Choices options={options} value={value} name={`${k}-${device}`} label={title}
        onChange={(v) => { setValue(v); setTried(false); setTime(k === 'timer' ? PLANNED_END : k === 'overlap' ? (OVERLAP.from + OVERLAP.to) / 2 : GAP.from); setTo(GAP.to) }}
        extra={(v) => (
          v === 'other' ? <TimeWheel label={k === 'timer' ? 'Ended at' : 'Switched at'} value={time} onChange={setTime} min={k === 'timer' ? TIMER_START + 1 : OVERLAP.from} max={k === 'timer' ? now : OVERLAP.to} base={k === 'timer' ? TIMER_START : undefined} />
          : v === 'part' ? <><div className="wheels"><TimeWheel label="From" value={time} onChange={(v) => { setTime(v); setTo(Math.max(to, v + 1)) }} min={GAP.from} max={GAP.to - 1} /><TimeWheel label="To" value={to} onChange={setTo} min={time + 1} max={GAP.to} /></div><NoteField value={note} onChange={setNote} /></>
          : v === 'all' ? <NoteField value={note} onChange={setNote} /> : null
        )} />
      {tried && !value && <p className="err" role="alert">Select an option.</p>}
      {effect}
      <Group gap={8} mt="md" className="actions">
        {onLater && <Button size="md" variant="default" onClick={onLater}>Later</Button>}
        <Button type="submit" size="md" flex={1}>{cta}</Button>
        {onCancel && <Button size="md" variant="default" onClick={onCancel}>Cancel</Button>}
      </Group>
    </form>
  )
}
const NoteField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <TextInput className="time" label="Description (optional)" placeholder="Homepage design" value={value} maxLength={60} onChange={(e) => onChange(e.currentTarget.value)} />
)

const CONFLICT: Record<Key, { title: string; body: string }> = {
  timer: { title: 'Which end time is correct?', body: 'This entry has two end times saved on different devices. It is not counted until you select one.' },
  overlap: { title: 'Which switch time is correct?', body: 'These entries have two switch times saved on different devices. The total is the same for both.' },
  gap: { title: 'Which answer is correct for 14:30 to 16:30?', body: 'This period has two answers saved on different devices. It is not counted until you select one.' },
}
/** Same question on both devices. Neither version wins by being newer. */
export function Conflict({ k, conflicts, device, onChoose, onOther, onLater }: { onLater?: () => void; k: Key; conflicts: Conflicts; device: Device; onChoose: (from: Device) => void; onOther: () => void }) {
  const [value, setValue] = useState('')
  const [tried, setTried] = useState(false)
  const pair = conflicts[k]!
  const { title, body } = CONFLICT[k]
  const row = (d: Device): Option => {
    const f = pair[d] as Fix
    const time = 'end' in f ? (f.end === 'running' ? 'Still running' : f.end === null ? 'Remove this entry' : when(f.end)) : 'switchAt' in f ? clock(f.switchAt) : f.kind === 'worked' ? `Worked ${clock(f.from)} to ${clock(f.to)}` : f.kind === 'off' ? 'Not worked' : 'Not sure'
    const side = 'end' in f ? (f.end === 'running' ? undefined : dur((f.end ?? TIMER_START) - TIMER_START)) : 'kind' in f && f.kind === 'worked' ? dur(f.to - f.from) : undefined
    return { value: d, title: time, hint: `Saved on ${d === device ? 'this' : 'another'} device at ${clock(f.at)}${f.offline ? ', offline' : ''}`, side }
  }
  return (
    <form className="question" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (value) onChoose(value as Device) }}>
      <h2 tabIndex={-1} data-question>{title}</h2>
      <p className="q-body">{body}</p>
      <Choices options={[row('laptop'), row('phone')]} value={value} onChange={(v) => { setValue(v); setTried(false) }} name={`conflict-${k}-${device}`} label={title} />
      {tried && !value && <p className="err" role="alert">Select an option.</p>}
      <Group gap={8} mt="md" className="actions">{onLater && <Button size="md" variant="default" onClick={onLater}>Later</Button>}<Button type="submit" size="md" flex={1}>{value ? 'Save this answer' : 'Save on all devices'}</Button></Group>
      <Button variant="subtle" fullWidth mt={4} onClick={onOther}>Neither is correct</Button>
    </form>
  )
}
