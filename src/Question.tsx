import { useEffect, useRef, useState } from 'react'
import { Button, Group, Radio, Stack, TextInput } from '@mantine/core'
import { clock, dur, when, GAP, OVERLAP, parseTime, PLANNED_END, TIMER_START, type Conflicts, type Device, type Fix, type Key } from './model'

type Option = { value: string; title: string; hint?: string; side?: string }
export type Answer = { key: 'timer'; end: number | null | 'running' } | { key: 'overlap'; switchAt: number } | { key: 'gap'; kind: 'worked'; from: number; to: number; note: string } | { key: 'gap'; kind: 'off' | 'unsure' }

const COPY: Record<Key, { title: string; body: string; options: Option[] }> = {
  timer: {
    title: 'When did this timer end?',
    body: 'It started on your phone at 16:30, ran past midnight and is still going.',
    options: [
      { value: 'plan', title: '17:00', hint: 'When your planned block ended', side: '30m' },
      { value: 'other', title: 'Another time' },
      { value: 'keep', title: 'Keep it as it is', hint: 'I’ve been working since 16:30' },
      { value: 'remove', title: 'Remove this entry', hint: 'It wasn’t work' },
    ],
  },
  overlap: {
    title: 'When did you switch tasks?',
    body: 'Two entries cover 13:50 to 14:10, so those 20 minutes count twice. Your total is the same whichever time you pick.',
    options: [
      { value: 'start', title: '13:50', hint: 'When you started Homepage copy' },
      { value: 'end', title: '14:10', hint: 'When you stopped Homepage layout' },
      { value: 'other', title: 'Another time in between' },
    ],
  },
  gap: {
    title: 'Were you working from 14:30 to 16:30?',
    body: 'You planned client work here, but nothing was recorded. Only you know what happened.',
    options: [
      { value: 'all', title: 'Yes, the whole time', side: '2h' },
      { value: 'part', title: 'Yes, part of it' },
      { value: 'off', title: 'No, I wasn’t working' },
      { value: 'unsure', title: 'I don’t remember', hint: 'We’ll leave it out of your total' },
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

function TimeField({ label, value, onChange, min, max, error, base, auto }: { label: string; value: string; onChange: (v: string) => void; min: number; max: number; error?: boolean; base?: number; auto?: boolean }) {
  const read = parseTime(value, min, max)
  const range = base ? `between ${clock(min - 1)} and now` : `from ${clock(min)} to ${clock(max)}`
  return (
    <TextInput className="time" label={label} placeholder={clock(min)} value={value} data-autofocus={auto || undefined} autoFocus={auto} autoComplete="off"
      onChange={(e) => onChange(e.currentTarget.value)}
      description={read !== null ? `We read this as ${when(read)}${base ? `, ${dur(read - base)}` : ''}` : `Enter a time ${range}`}
      error={error && read === null ? `That time doesn’t fit. Try one ${range}.` : undefined} />
  )
}

/** One question. Nothing is preselected: a suggestion is never saved unless the person picks it. */
export function Question({ k, onDraft, onAnswer, effect, onCancel, device, now }: { now: number; k: Key; onDraft?: (a: Answer | null) => void; onAnswer: (a: Answer) => void; effect?: React.ReactNode; onCancel?: () => void; device: Device }) {
  const { title, body, options } = COPY[k]
  const [value, setValue] = useState('')
  const [time, setTime] = useState('')
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)

  const answer = ((): Answer | null => {
    if (k === 'timer') {
      const end = value === 'plan' ? PLANNED_END : value === 'other' ? parseTime(time, TIMER_START + 1, now) : null
      return value === 'keep' ? { key: 'timer', end: 'running' } : value === 'remove' ? { key: 'timer', end: null } : end === null ? null : { key: 'timer', end }
    }
    if (k === 'overlap') {
      const at = value === 'start' ? OVERLAP.from : value === 'end' ? OVERLAP.to : value === 'other' ? parseTime(time, OVERLAP.from, OVERLAP.to) : null
      return at === null ? null : { key: 'overlap', switchAt: at }
    }
    if (value === 'off' || value === 'unsure') return { key: 'gap', kind: value }
    if (value === 'all') return { key: 'gap', kind: 'worked', ...GAP, note: note.trim() }
    if (value !== 'part') return null
    const from = parseTime(time, GAP.from, GAP.to - 1), end = parseTime(to, (from ?? GAP.from) + 1, GAP.to)
    return from === null || end === null ? null : { key: 'gap', kind: 'worked', from, to: end, note: note.trim() }
  })()
  const sig = JSON.stringify(answer)
  const draft = useRef(onDraft)
  useEffect(() => { draft.current = onDraft })
  useEffect(() => { draft.current?.(JSON.parse(sig)) }, [sig])

  const cta = !answer ? 'Save' : answer.key === 'timer' ? (answer.end === 'running' ? 'Keep it running' : answer.end === null ? 'Remove entry' : `End timer at ${when(answer.end)}`)
    : answer.key === 'overlap' ? `Switch at ${clock(answer.switchAt)}` : answer.kind === 'worked' ? `Add ${dur(answer.to - answer.from)}` : answer.kind === 'off' ? 'Keep it empty' : 'Leave it out'

  return (
    <form className="question" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (answer) onAnswer(answer) }}>
      <h2 tabIndex={-1} data-question>{title}</h2>
      <p className="q-body">{body}</p>
      <Choices options={options} value={value} name={`${k}-${device}`} label={title}
        onChange={(v) => { setValue(v); setTried(false); setTime(''); setTo('') }}
        extra={(v) => (
          v === 'other' ? <TimeField auto label={k === 'timer' ? 'Ended at' : 'Switched at'} value={time} onChange={setTime} error={tried} min={k === 'timer' ? TIMER_START + 1 : OVERLAP.from} max={k === 'timer' ? now : OVERLAP.to} base={k === 'timer' ? TIMER_START : undefined} />
          : v === 'part' ? <><Group grow gap={8} align="flex-start"><TimeField auto label="From" value={time} onChange={setTime} error={tried} min={GAP.from} max={GAP.to - 1} /><TimeField label="To" value={to} onChange={setTo} error={tried} min={(parseTime(time, GAP.from, GAP.to - 1) ?? GAP.from) + 1} max={GAP.to} /></Group><NoteField value={note} onChange={setNote} /></>
          : v === 'all' ? <NoteField value={note} onChange={setNote} /> : null
        )} />
      {tried && !value && <p className="err" role="alert">Choose an option to continue.</p>}
      {effect}
      <Group gap={8} mt="md" className="actions">
        <Button type="submit" size="md" flex={1}>{cta}</Button>
        {onCancel && <Button size="md" variant="default" onClick={onCancel}>Cancel</Button>}
      </Group>
    </form>
  )
}
const NoteField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <TextInput className="time" label="What did you work on? (optional)" placeholder="Homepage design" value={value} maxLength={60} onChange={(e) => onChange(e.currentTarget.value)} />
)

const CONFLICT: Record<Key, { title: string; body: string }> = {
  timer: { title: 'Which end time is right?', body: 'Your phone and laptop have different times for this call. It stays out of your total until you choose.' },
  overlap: { title: 'Which switch time is right?', body: 'Your phone and laptop have different times. Your total is the same either way.' },
  gap: { title: 'What is right for 14:30 to 16:30?', body: 'Your phone and laptop have different answers. This time stays out of your total until you choose.' },
}
/** Same question on both devices. Neither version wins by being newer. */
export function Conflict({ k, conflicts, device, onChoose, onOther }: { k: Key; conflicts: Conflicts; device: Device; onChoose: (from: Device) => void; onOther: () => void }) {
  const [value, setValue] = useState('')
  const [tried, setTried] = useState(false)
  const pair = conflicts[k]!
  const { title, body } = CONFLICT[k]
  const row = (d: Device): Option => {
    const f = pair[d] as Fix
    const time = 'end' in f ? (f.end === 'running' ? 'Keep it running' : f.end === null ? 'Remove this entry' : when(f.end)) : 'switchAt' in f ? clock(f.switchAt) : f.kind === 'worked' ? `Worked ${clock(f.from)} to ${clock(f.to)}` : f.kind === 'off' ? 'Not working' : 'Not sure'
    const side = 'end' in f ? (f.end === 'running' ? undefined : dur((f.end ?? TIMER_START) - TIMER_START)) : 'kind' in f && f.kind === 'worked' ? dur(f.to - f.from) : undefined
    return { value: d, title: time, hint: `Set on your ${d} today at ${clock(f.at)}${f.offline ? ', while offline' : ''}`, side }
  }
  return (
    <form className="question" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (value) onChoose(value as Device) }}>
      <h2 tabIndex={-1} data-question>{title}</h2>
      <p className="q-body">{body}</p>
      <Choices options={[row('laptop'), row('phone')]} value={value} onChange={(v) => { setValue(v); setTried(false) }} name={`conflict-${k}-${device}`} label={title} />
      {tried && !value && <p className="err" role="alert">Choose one to continue.</p>}
      <Button type="submit" size="md" fullWidth mt="md">{value ? `Keep the ${value} version` : 'Save on both devices'}</Button>
      <Button variant="subtle" fullWidth mt={4} onClick={onOther}>Neither is right</Button>
    </form>
  )
}
