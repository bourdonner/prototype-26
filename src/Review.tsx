import { useEffect, useRef, useState } from 'react'
import { Accordion, Button, Switch } from '@mantine/core'
import { IconArrowBackUp, IconArrowRight, IconCloudCheck, IconCloudOff } from '@tabler/icons-react'
import { Conflict, Question, type Answer } from './Question'
import { SplitTask } from './Split'
import { Voice } from './Voice'
import { CLIENT, clock, conflictKeys, describe, dur, entries, KEYS, money, openKeys, GAP, MIDNIGHT, planned, PLANNED, TIMER_START, total, when, type Action, type Day, type Device, type Fix, type Key, type State } from './model'

const toFix = (a: Answer, by: Device, at: number): Fix => {
  const { key: _key, ...rest } = a
  return { ...rest, by, at } as Fix
}
const SHORT: Record<Key, string> = { timer: 'Timer over 8h', overlap: 'Overlapping entries', gap: 'Planned, not recorded' }
export const ENTRIES: Record<Key, string[]> = { timer: ['timer'], overlap: ['a', 'b'], gap: ['gap'] }

/** One line for the whole question of sync. It names no device, because we only know that one is missing. */
export const Sync = ({ on, here }: { on: boolean; here: boolean }) => (
  <p className={on ? 'sync' : 'sync wait'}>
    {on ? <IconCloudCheck size={18} aria-hidden="true" /> : <IconCloudOff size={18} aria-hidden="true" />}
    {on ? 'All devices synced' : here ? 'Not synced. A device is offline.' : 'Not synced. This device is offline.'}
  </p>
)
const Effect = ({ day, from, to }: { day: string; from: number; to: number }) => (
  <p className="effect">{day} {dur(from) === dur(to) ? <b className="same">{dur(to)}, no change</b> : <><span>{dur(from)}</span><IconArrowRight size={16} aria-label="becomes" /><b>{dur(to)}</b></>}</p>
)

/** Everything one device needs to show and fix yesterday. Both devices use this same hook. */
export function useReview(state: State, dispatch: (a: Action) => void, now: number, device: Device) {
  const [editing, setEditing] = useState<Key | null>(null)
  const [draft, setDraft] = useState<Answer | null>(null)
  const [pulled, setPulled] = useState<Answer | null>(null)
  const [kept, setKept] = useState<string[]>([])
  const moved = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const linked = device === 'laptop' || state.phone.online
  const record: Day = device === 'laptop' ? state.cloud : state.phone.view
  const conflicts = linked ? state.conflicts : {}
  const disputed = conflictKeys(conflicts)
  const open = openKeys(record)
  const [chosen, setChosen] = useState<Key | null>(null)
  const active: Key | null = editing ?? [...disputed, ...open].find((k) => k === chosen) ?? disputed.at(0) ?? open.at(0) ?? null
  const asking = active && !editing && disputed.includes(active) ? 'conflict' : active ? 'question' : 'done'
  const at = Math.floor(now)
  const current = draft && draft.key === active && asking === 'question' ? draft : null
  const day: Day = current ? { ...record, [current.key]: toFix(current, device, at) } : record
  const stillDisputed = current ? disputed.filter((k) => k !== current.key) : disputed
  const list = entries(day, now, stillDisputed).sort((a, b) => a.start - b.start)
  const stepId = `${asking}-${active}`
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    root.current?.querySelector<HTMLElement>('[data-question]')?.focus()
  }, [stepId])
  const go = (key: Key | null) => { moved.current = true; setDraft(null); setPulled(null); setEditing(key) }
  const act = (a: Action) => { go(null); setChosen(null); dispatch(a) }
  return {
    state, dispatch, device, at, linked, record, conflicts, disputed, open, active, asking, current, day, list, editing, root, go, act, setDraft,
    running: !disputed.includes('timer') && (!record.timer || record.timer.end === 'running'),
    left: open.length + disputed.length, saved: total(entries(record, now, disputed)), next: total(list),
    savedToday: total(entries(record, now, disputed), 'today'),
    todaySeen: device === 'laptop' ? state.todaySeen : state.phone.todaySeen,
    today: device === 'laptop' ? state.today : state.phone.today,
    clean: !!state.clean,
    /** Chooses which item to look at, without changing anything. */
    pick: (key: Key | null) => { if (key !== active) moved.current = true; setEditing(null); setDraft(null); setPulled(null); setChosen(key) },
    /** An answer set on the timeline. It fills the form and saves nothing. */
    kept, keep: (label: string) => setKept((v) => [...v, label]),
    adjust: setPulled, pulled,
    /** Which question the timeline can answer now. */
    adjusting: asking === 'question' ? active : null,
    settled: KEYS.filter((k) => record[k] && !disputed.includes(k) && k !== active),
    clear: (key: Key) => act({ type: 'clear', key, by: device, at }),
    reset: () => { setEditing(null); setDraft(null); setPulled(null); setChosen(null) },
    answer: (a: Answer) => act({ type: 'fix', key: a.key, fix: toFix(a, device, at) }),
  }
}
export type ReviewState = ReturnType<typeof useReview>

/** What the calendar draws, the same on every screen. */
export function calendar(r: ReviewState) {
  const { timer } = r.state.conflicts, call = r.list.find((e) => e.id === 'timer'), gap = r.day.gap?.kind
  const ends = timer && [timer.laptop.end, timer.phone.end].map((e) => (e === null ? 'removed' : e === 'running' ? 'still running' : when(e))).join(' or ')
  return {
    entries: r.list, preview: r.current ? ENTRIES[r.current.key] : [], disputedText: { timer: `Ends ${ends}, not counted`, gap: 'Two answers, not counted' },
    dropped: r.active === 'timer' && r.asking === 'question' && !call?.running ? [call?.end ?? TIMER_START, MIDNIGHT] as [number, number] : null,
    focus: gap === 'worked' || r.disputed.includes('gap') ? null : { ...GAP, text: gap === 'off' ? 'Not worked' : gap === 'unsure' ? 'Not sure, not counted' : 'Nothing recorded' },
  }
}

/** Every item on the calendar opens its own question. */
export const waitingFor = (r: ReviewState) => KEYS.filter((k) => (r.open.includes(k) || r.disputed.includes(k)))
export const items = (n: number) => (n === 1 ? '1 item' : `${n} items`)

/** What the plan asks for today. It knows nothing about yesterday. */
export function TodayPlan({ r, onPending }: { r: ReviewState; onPending?: (v: boolean) => void }) {
  return (
    <div className="today">
      <div className="big">{dur(planned(r.today))}<span>Planned today</span><span>{money(planned(r.today))} for {CLIENT}</span></div>
      <ul>{r.today.map((t) => <li key={t.id}><span><b>{t.label}</b><small>{clock(t.start)} to {clock(t.end)}</small></span><span>{dur(t.end - t.start)}</span></li>)}</ul>
      {r.savedToday > 0 && <p className="q-body">{dur(r.savedToday)} recorded today.{r.running && ' The timer is still running.'}</p>}
      {r.linked && <SplitTask plan={r.today} kept={r.kept} onKeep={r.keep} onApply={(today, text) => r.dispatch({ type: 'plan', today, text, by: r.device, at: r.at })} />}
      <Voice onPending={onPending} plan={r.today} online={r.linked} onApply={(today, text) => r.dispatch({ type: 'plan', today, text, by: r.device, at: r.at })} />
    </div>
  )
}
export function Reminder({ r, onPreview }: { r: ReviewState; onPreview: () => void }) {
  return (
    <div className="next">
      <Switch checked={r.state.reminder} onChange={(e) => r.dispatch({ type: 'reminder', on: e.currentTarget.checked })} label="Notify me when a timer reaches its planned end" description="Sent at the planned end time." />
      {r.state.reminder && <Button variant="default" mt="sm" disabled={!r.state.phone.online} onClick={() => { r.dispatch({ type: 'preview' }); onPreview() }}>Show an example</Button>}
    </div>
  )
}

/** The open question, or the choice between two answers. The same on every screen. */
export function Ask({ r, onSave, onLater }: { r: ReviewState; onSave?: (k: Key | null) => void; onLater?: () => void }) {
  const { active, asking, device, saved } = r
  if (!active) return null
  if (asking === 'conflict') return <Conflict key={active} k={active} conflicts={r.conflicts} device={device} onLater={onLater} onOther={() => r.go(active)} onChoose={(from) => { onSave?.(null); r.act({ type: 'choose', key: active, from, by: device, at: r.at }) }} />
  return (
    <Question key={active + (r.editing ? '-edit' : '')} pulled={r.pulled} k={active} now={r.at} device={device} note={!r.editing ? undefined : r.disputed.includes(active) ? 'Two different answers are saved. Select the correct one.' : `Saved answer: ${describe(active, r.record).after}.`} onDraft={r.setDraft} onAnswer={(a) => { onSave?.(active); r.answer(a) }} onCancel={r.editing ? () => r.go(null) : undefined} onLater={r.editing ? undefined : onLater}
      effect={r.current && <div className="effects" role="status"><Effect day="Yesterday" from={saved} to={r.next} /></div>} />
  )
}

export function Review({ r, before, children }: { before?: React.ReactNode; r: ReviewState; children?: React.ReactNode }) {
  const { state, device, asking, linked, saved } = r
  const phoneOn = state.phone.online
  const history = state.history.filter((e) => !e.plan)
  return (
    <div className="review" ref={r.root}>
      {asking === 'done' && (
        <div className="receipt">
          <h2 tabIndex={-1} data-question>Yesterday is checked</h2>
          <div className="big">{dur(saved)}<span>Recorded yesterday, {dur(PLANNED)} planned</span><span>{money(saved)} for {CLIENT}</span></div>
          <Sync on={phoneOn} here={linked} />
        </div>
      )}
      {before}
      {asking === 'conflict' && <Ask r={r} />}
      {asking === 'question' && (
        <div>
          {!r.editing && <p className="step">{KEYS.length - r.open.length + 1} of {KEYS.length}</p>}
          <Ask r={r} />
        </div>
      )}
      {children}
      {r.open.length < KEYS.length && (
        <ul className="fixed">
          {KEYS.filter((k) => r.record[k] && !r.disputed.includes(k) && k !== r.editing).map((k) => (
            <li key={k}><span><small>{SHORT[k]}</small><b>{describe(k, r.record).after}</b></span><Button size="compact-md" variant="subtle" aria-label={`Change: ${SHORT[k]}`} onClick={() => r.go(k)}>Change</Button></li>
          ))}
        </ul>
      )}
      {asking === 'done' && (
        <>
          {linked && <Button className="undo" variant="subtle" leftSection={<IconArrowBackUp size={16} />} onClick={() => r.act({ type: 'undo', by: device, at: r.at })}>Undo all changes</Button>}
        </>
      )}
      {history.length > 0 && linked && (
        <Accordion variant="default" className="history"><Accordion.Item value="h"><Accordion.Control>Change history ({history.length})</Accordion.Control><Accordion.Panel>
          <ol>{[...history].reverse().map((e, i) => <li key={i}><b>{e.text}</b><small>{clock(e.at)} on {e.by === device ? 'this' : 'another'} device{e.offline ? ', offline' : ''}</small></li>)}</ol>
        </Accordion.Panel></Accordion.Item></Accordion>
      )}
    </div>
  )
}
export const shortNames = (keys: Key[]) => keys.map((k) => SHORT[k])
