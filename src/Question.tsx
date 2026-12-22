import { useEffect, useRef, useState } from 'react'
import { Button, Group, Radio, Stack, Text, TextInput } from '@mantine/core'
import { clock, dur, GAP, OVERLAP, parseTime, PLANNED_END, TIMER_START, type Device, type Key, type State, type TimerFix } from './model'

type Option = { value: string; title: string; hint?: string; side?: string }
export type Answer = { key: 'timer'; end: number | null } | { key: 'overlap'; switchAt: number } | { key: 'gap'; kind: 'worked'; from: number; to: number; note: string } | { key: 'gap'; kind: 'off' | 'unsure' }
const LATEST = 23 * 60 + 59

const COPY: Record<Key, { title: string; body: string; options: Option[] }> = {
  timer: {
    title: 'When did this timer end?',
    body: 'You started it on your phone at 16:30 and it never stopped.',
    options: [
      { value: 'plan', title: '17:00', hint: 'When your planned block ended', side: '30m' },
      { value: 'other', title: 'Another time' },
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
  const range = max === LATEST ? `after ${clock(min - 1)}` : `from ${clock(min)} to ${clock(max)}`
  return (
    <TextInput className="time" label={label} placeholder={clock(min)} value={value} data-autofocus={auto || undefined} autoFocus={auto} autoComplete="off"
      onChange={(e) => onChange(e.currentTarget.value)}
      description={read !== null ? `We read this as ${clock(read)}${base ? `, ${dur(read - base)}` : ''}` : `Enter a time ${range}`}
      error={error && read === null ? `That time doesn’t fit. Try one ${range}.` : undefined} />
  )
}

/** One question. Nothing is preselected: a suggestion is never saved unless the person picks it. */
export function Question({ k, onDraft, onAnswer, effect, onCancel, compact }: { k: Key; onDraft?: (a: Answer | null) => void; onAnswer: (a: Answer) => void; effect?: React.ReactNode; onCancel?: () => void; compact?: boolean }) {
  const { title, body, options } = COPY[k]
  const [value, setValue] = useState('')
  const [time, setTime] = useState('')
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)

  const answer = ((): Answer | null => {
    if (k === 'timer') {
      const end = value === 'plan' ? PLANNED_END : value === 'other' ? parseTime(time, TIMER_START + 1, LATEST) : null
      return value === 'remove' ? { key: 'timer', end: null } : end === null ? null : { key: 'timer', end }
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

  const cta = !answer ? 'Save' : answer.key === 'timer' ? (answer.end === null ? 'Remove entry' : `End timer at ${clock(answer.end)}`)
    : answer.key === 'overlap' ? `Switch at ${clock(answer.switchAt)}` : answer.kind === 'worked' ? `Add ${dur(answer.to - answer.from)}` : answer.kind === 'off' ? 'Keep it empty' : 'Leave it out'

  return (
    <form className="question" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (answer) onAnswer(answer) }}>
      <h2 tabIndex={-1} data-question>{title}</h2>
      <Text c="dimmed" size="sm" mb="md">{body}</Text>
      <Choices options={compact ? options.filter((o) => o.value !== 'remove') : options} value={value} name={`${k}-${compact ? 'phone' : 'laptop'}`} label={title}
        onChange={(v) => { setValue(v); setTried(false); setTime(''); setTo('') }}
        extra={(v) => (
          v === 'other' ? <TimeField auto label={k === 'timer' ? 'Ended at' : 'Switched at'} value={time} onChange={setTime} error={tried} min={k === 'timer' ? TIMER_START + 1 : OVERLAP.from} max={k === 'timer' ? LATEST : OVERLAP.to} base={k === 'timer' ? TIMER_START : undefined} />
          : v === 'part' ? <><Group grow gap={8} align="flex-start"><TimeField auto label="From" value={time} onChange={setTime} error={tried} min={GAP.from} max={GAP.to - 1} /><TimeField label="To" value={to} onChange={setTo} error={tried} min={(parseTime(time, GAP.from, GAP.to - 1) ?? GAP.from) + 1} max={GAP.to} /></Group><NoteField value={note} onChange={setNote} /></>
          : v === 'all' ? <NoteField value={note} onChange={setNote} /> : null
        )} />
      {tried && !value && <Text className="err" size="sm" mt={8} role="alert">Choose an option to continue.</Text>}
      {effect}
      <Group gap={8} mt="md">
        <Button type="submit" flex={1}>{cta}</Button>
        {onCancel && <Button variant="default" onClick={onCancel}>Cancel</Button>}
      </Group>
    </form>
  )
}
const NoteField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <TextInput className="time" label="What did you work on? (optional)" placeholder="Homepage design" value={value} maxLength={60} onChange={(e) => onChange(e.currentTarget.value)} />
)

/** Same question on both devices. Neither version wins by being newer. */
export function Conflict({ conflict, device, onChoose }: { conflict: NonNullable<State['conflict']>; device: Device; onChoose: (end: TimerFix['end']) => void }) {
  const [value, setValue] = useState('')
  const [time, setTime] = useState('')
  const [tried, setTried] = useState(false)
  const row = (d: Device): Option => {
    const f = conflict[d]
    return { value: d, title: f.end === null ? 'Remove this entry' : clock(f.end), hint: `Set on your ${d} today at ${clock(f.at)}${f.offline ? ', while offline' : ''}`, side: f.end === null ? '0m' : dur(f.end - TIMER_START) }
  }
  const other = parseTime(time, TIMER_START + 1, LATEST)
  const picked = value === 'laptop' || value === 'phone' ? conflict[value].end : other
  const ok = value === 'laptop' || value === 'phone' || (value === 'other' && other !== null)
  return (
    <form className="question" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (ok) onChoose(picked) }}>
      <h2 tabIndex={-1} data-question>Which end time is right?</h2>
      <Text c="dimmed" size="sm" mb="md">Your phone and laptop have different times for this call. It stays out of your total until you choose.</Text>
      <Choices options={[row('laptop'), row('phone'), { value: 'other', title: 'Another time' }]} value={value} onChange={(v) => { setValue(v); setTried(false) }} name={`conflict-${device}`} label="Which end time is right?"
        extra={(v) => v === 'other' && <TimeField auto label="Ended at" value={time} onChange={setTime} error={tried} min={TIMER_START + 1} max={LATEST} base={TIMER_START} />} />
      {tried && !value && <Text className="err" size="sm" mt={8} role="alert">Choose a time to continue.</Text>}
      <Button type="submit" fullWidth mt="md">{!ok ? 'Save on both devices' : picked === null ? 'Remove on both devices' : `Use ${clock(picked)} on both devices`}</Button>
    </form>
  )
}
