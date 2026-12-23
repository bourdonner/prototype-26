import { useEffect, useRef, useState } from 'react'
import { Button, Switch } from '@mantine/core'
import { IconAlertTriangleFilled, IconArrowBackUp, IconArrowRight, IconCloudCheck, IconCloudOff } from '@tabler/icons-react'
import { Conflict, Question, type Answer } from './Question'
import { conflictKeys, describe, dur, entries, KEYS, openKeys, emptyIn, GAP, limits, tasksOf, bothTasks, timerStart, total, when, type Action, type Day, type Device, type Edges, type Fix, type Key, type State } from './model'
import { focusQuestion } from './focus'
import type { Version } from './Timeline'

const toFix = (a: Answer, by: Device, at: number): Fix => {
  const { key: _key, ...rest } = a
  return { ...rest, by, at } as Fix
}
const SHORT: Record<Key, string> = { timer: 'Timer over 8h', overlap: 'Overlapping entries', gap: 'Planned, not recorded' }
export const ENTRIES: Record<Key, string[]> = { timer: ['timer'], overlap: ['a', 'b'], gap: ['gap'] }

/** The device that is offline says so. The other one also says that nothing was lost. */
export const offlineText = (here: boolean) => (here ? 'Another device is offline.' : 'Not synced. This device is offline.')
export const SYNC_CONFLICT = 'Sync conflict'
export const SAVED_OFFLINE = 'Changes are saved and will sync when it reconnects.'

/** One line for the whole question of sync. It names no device, because we only know that one is missing. */
export const Sync = ({ on, here }: { on: boolean; here: boolean }) => (
  <p className={on ? 'sync' : 'sync wait'}>
    {on ? <IconCloudCheck size={18} aria-hidden="true" /> : <IconCloudOff size={18} aria-hidden="true" />}
    {on ? 'All devices synced' : <span>{offlineText(here)}{here && ` ${SAVED_OFFLINE}`}</span>}
  </p>
)
/** A card of its own below Yesterday is checked, only when something is not synced. */
export const OfflineNote = ({ here }: { here: boolean }) => <div className="offline-note"><Sync on={false} here={here} /></div>
export const Effect = ({ day, from, to }: { day: string; from: number; to: number }) => (
  <p className="effect">{day} {dur(from) === dur(to) ? <b className="same">{dur(to)}, no change</b> : <><span>{dur(from)}</span><IconArrowRight size={16} aria-label="becomes" /><b>{dur(to)}</b></>}</p>
)

/** Everything one device needs to show and fix yesterday. Both devices use this same hook. */
export function useReview(state: State, dispatch: (a: Action) => void, now: number, device: Device) {
  const [editing, setEditing] = useState<Key | null>(null)
  const [draft, setDraft] = useState<Answer | null>(null)
  const [pulled, setPulled] = useState<Answer | null>(null)
  const [picked, setSide] = useState<{ key: Key; from: Device } | null>(null)
  /** Outer times moved here and not saved yet */
  const [edges, setEdges] = useState<Edges | null>(null)
  const [kept, setKept] = useState<string[]>([])
  const moved = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const linked = device === 'laptop' || state.phone.online
  const record: Day = device === 'laptop' ? state.cloud : state.phone.view
  const conflicts = linked ? state.conflicts : {}
  const disputed = conflictKeys(conflicts)
  const open = openKeys(record)
  const [chosen, setChosen] = useState<Key | null>(null)
  const waiting = KEYS.filter((k) => disputed.includes(k) || open.includes(k))
  const active: Key | null = editing ?? waiting.find((k) => k === chosen) ?? waiting.at(0) ?? null
  const asking = active && !editing && disputed.includes(active) ? 'conflict' : active ? 'question' : 'done'
  const at = Math.floor(now)
  const current = draft && draft.key === active && asking === 'question' ? draft : null
  const day: Day = { ...record, ...(current && { [current.key]: toFix(current, device, at) }), ...(edges && { edges: { ...record.edges, ...edges } }) }
  const stillDisputed = current ? disputed.filter((k) => k !== current.key) : disputed
  const list = entries(day, now, stillDisputed).sort((a, b) => a.start - b.start)
  const stepId = `${asking}-${active}`
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    focusQuestion(root.current)
  }, [stepId])
  const go = (key: Key | null) => { moved.current = true; setDraft(null); setPulled(null); setEdges(null); setEditing(key) }
  const saveEdges = () => { if (edges) dispatch({ type: 'edges', edges: { ...record.edges, ...edges }, by: device, at }) }
  const act = (a: Action) => { go(null); setChosen(null); dispatch(a) }
  return {
    state, dispatch, device, at, linked, record, conflicts, disputed, open, active, asking, current, day, list, editing, root, go, act, setDraft,
    running: !disputed.includes('timer') && (!record.timer || record.timer.end === 'running'),
    left: open.length + disputed.length, saved: total(entries(record, now, disputed)), next: total(list),
    todaySeen: device === 'laptop' ? state.todaySeen : state.phone.todaySeen,
    today: device === 'laptop' ? state.today : state.phone.today,
    clean: !!state.clean,
    /** Chooses which item to look at, without changing anything. */
    pick: (key: Key | null) => { if (key !== active) moved.current = true; setEditing(null); setDraft(null); setPulled(null); setEdges(null); setChosen(key) },
    /** Moves the start or the end of an entry, without answering anything. */
    moved: !!edges, move: (id: keyof Edges, to: number) => setEdges((v) => ({ ...v, [id]: to })), saveMoved: () => { saveEdges(); go(null) },
    /** An answer set on the timeline. It fills the form and saves nothing. */
    kept, keep: (label: string) => setKept((v) => [...v, label]),
    adjust: setPulled, pulled,
    /** In a conflict, the answer chosen in the list or on the timeline, before it is saved. */
    side: asking === 'conflict' && picked?.key === active ? picked.from : null, setSide: (from: Device) => active && setSide({ key: active, from }),
    /** Which question the timeline can answer now. */
    adjusting: asking === 'question' ? active : null,
    settled: KEYS.filter((k) => record[k] && !disputed.includes(k) && k !== active && (k !== 'overlap' || bothTasks(record))),
    clear: (key: Key) => act({ type: 'clear', key, by: device, at }),
    reset: () => { setEditing(null); setDraft(null); setPulled(null); setEdges(null); setChosen(null) },
    answer: (a: Answer) => { saveEdges(); act({ type: 'fix', key: a.key, fix: toFix(a, device, at) }) },
  }
}
export type ReviewState = ReturnType<typeof useReview>

/** What the calendar draws, the same on every screen. */
export function calendar(r: ReviewState) {
  const { timer } = r.state.conflicts, call = r.list.find((e) => e.id === 'timer'), gap = r.day.gap?.kind
  const ends = timer && [timer.laptop.end, timer.phone.end].map((e) => (e === null ? 'removed' : e === 'running' ? 'still running' : when(e))).join(' or ')
  const k = r.active, both = k && r.asking === 'conflict' ? r.conflicts[k] : null, other: Device = r.device === 'laptop' ? 'phone' : 'laptop'
  const version = (from: Device): Version => {
    const fix = both![from], day = { ...r.record, [k!]: fix } as Day
    const text = 'kind' in fix ? (fix.kind === 'off' ? 'Not worked' : fix.kind === 'unsure' ? 'Not sure, not counted' : '') : 'end' in fix && fix.end === null ? 'Entry removed' : ''
    return { from, name: from === r.device ? 'This device' : 'Another device', entries: entries(day, r.at, r.disputed.filter((d) => d !== k)).sort((a, b) => a.start - b.start), empty: text ? { ...(k === 'timer' ? { from: timerStart(day), to: timerStart(day) + 30 } : emptyIn(day) ?? GAP), text } : null }
  }
  return {
    versus: both && { k: k!, sides: [version(other), version(r.device)] as [Version, Version], side: r.side },
    entries: r.list, preview: r.current ? ENTRIES[r.current.key] : [], disputedText: { timer: `Ends ${ends}, not counted`, gap: 'Two answers, not counted' },
    dropped: r.active === 'timer' && r.asking === 'question' && !call?.running ? [call?.end ?? timerStart(r.day), r.at] as [number, number] : null,
    /** Not worked leaves the time blank: there is nothing there to draw. */
    focus: gap === 'worked' || gap === 'off' || r.disputed.includes('gap') || !emptyIn(r.day) ? null : { ...emptyIn(r.day)!, text: gap === 'unsure' ? 'Not sure, not counted' : 'Nothing recorded' },
  }
}

/** Every item on the calendar opens its own question. */
export const waitingFor = (r: ReviewState) => KEYS.filter((k) => (r.open.includes(k) || r.disputed.includes(k)))
export const alerts = (n: number) => (n === 1 ? '1 alert' : `${n} alerts`)

/** Takes the place of the other messages while two devices disagree. The laptop already says the name in its header. */
export const ConflictAlert = ({ k, titled }: { k: Key | null; titled?: boolean }) => (
  <div className="conflict-alert" role="status"><IconAlertTriangleFilled size={20} aria-hidden="true" /><p>{titled && <b>{SYNC_CONFLICT}</b>}Two devices saved different answers.{k !== 'overlap' && ' Time excluded from the total until resolved.'}</p></div>
)

export function Reminder({ r }: { r: ReviewState }) {
  return (
    <div className="next">
      <Switch checked={r.state.reminder} onChange={(e) => r.dispatch({ type: 'reminder', on: e.currentTarget.checked })} label="Notify me when a timer reaches its planned end" />
      {r.state.reminder && <Button variant="default" mt="sm" disabled={!!r.state.nudge} onClick={() => r.dispatch({ type: 'preview' })}>Show an example</Button>}
    </div>
  )
}

/** The open question, or the choice between two answers. The same on every screen. */
export function Ask({ r, onSave, onLater }: { r: ReviewState; onSave?: (k: Key | null) => void; onLater?: () => void }) {
  const { active, asking, device, saved } = r
  if (!active) return null
  if (asking === 'conflict') return <Conflict key={active} start={timerStart(r.record)} k={active} conflicts={r.conflicts} device={device} value={r.side ?? ''} onPick={r.setSide} onLater={onLater} onOther={() => r.go(active)} onChoose={(from) => { onSave?.(null); r.act({ type: 'choose', key: active, from, by: device, at: r.at }) }} />
  const [a, b] = tasksOf(r.list)
  return (
    <Question bounds={{ start: timerStart(r.day), hole: emptyIn(r.day) ?? GAP, free: limits(r.list, 'gap'), tasks: [a.start, b.end] }} onMoved={r.editing && r.moved ? r.saveMoved : undefined} key={active + (r.editing ? '-edit' : '')} pulled={r.pulled} k={active} now={r.at} device={device} note={!r.editing ? undefined : r.disputed.includes(active) ? undefined : `Saved: ${describe(active, r.record).after}`} onDraft={r.setDraft} onAnswer={(a) => { onSave?.(active); r.answer(a) }} onCancel={r.editing ? () => r.go(null) : undefined} onLater={r.editing ? undefined : onLater}
      effect={(r.current || r.moved) && <div className="effects" role="status"><Effect day="Yesterday" from={saved} to={r.next} /></div>} />
  )
}

export function Review({ r, before, children }: { before?: React.ReactNode; r: ReviewState; children?: React.ReactNode }) {
  const { device, asking, linked } = r
  return (
    <div className="review" ref={r.root}>
      {before}
      {asking === 'conflict' && <Ask r={r} />}
      {asking === 'question' && (
        <div>
          {!r.editing && <p className="step">{KEYS.length - r.open.length + 1} of {KEYS.length} alerts</p>}
          <Ask r={r} />
        </div>
      )}
      {children}
      {r.open.length < KEYS.length && (
        <ul className="fixed">
          {KEYS.filter((k) => r.record[k] && !r.disputed.includes(k) && k !== r.editing && (k !== 'overlap' || bothTasks(r.record))).map((k) => (
            <li key={k}><span><small>{SHORT[k]}</small><b>{describe(k, r.record).after}</b></span><Button size="compact-md" variant="subtle" aria-label={`Change: ${SHORT[k]}`} onClick={() => r.go(k)}>Change</Button></li>
          ))}
        </ul>
      )}
      {asking === 'done' && (
        <>
          {linked && <Button className="undo" variant="subtle" leftSection={<IconArrowBackUp size={16} />} onClick={() => r.act({ type: 'undo', by: device, at: r.at })}>Undo all changes</Button>}
        </>
      )}
    </div>
  )
}
export const shortNames = (keys: Key[]) => keys.map((k) => SHORT[k])
