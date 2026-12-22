import { useEffect, useReducer, useRef, useState } from 'react'
import { Accordion, Button, Group, SegmentedControl, Select, Switch, Text } from '@mantine/core'
import { IconArrowBackUp, IconArrowRight, IconCheck, IconCloudCheck, IconCloudOff, IconRefresh } from '@tabler/icons-react'
import { Conflict, Question, type Answer } from './Question'
import { NoticeCard } from './Notice'
import { Phone } from './Phone'
import { Timeline } from './Timeline'
import { CLIENT, clock, describe, dur, entries, GAP, initial, KEYS, money, MORNING, openKeys, RATE, reduce, scenario, settled, total, type Action, type Day, type Key, type Scenario } from './model'

const toFix = (a: Answer, at: number): Extract<Action, { type: 'fix' }> => {
  const stamp = { by: 'laptop' as const, at }
  if (a.key === 'timer') return { type: 'fix', key: 'timer', fix: { ...stamp, end: a.end } }
  if (a.key === 'overlap') return { type: 'fix', key: 'overlap', fix: { ...stamp, switchAt: a.switchAt } }
  return { type: 'fix', key: 'gap', fix: a.kind === 'worked' ? { ...stamp, kind: 'worked', from: a.from, to: a.to, note: a.note } : { ...stamp, kind: a.kind } }
}
const SHORT: Record<Key, string> = { timer: 'Running timer', overlap: 'Overlapping entries', gap: 'Empty time' }
const PREVIEW: Record<Key, string[]> = { timer: ['timer'], overlap: ['a', 'b'], gap: ['gap'] }

export default function App() {
  const [state, dispatch] = useReducer(reduce, undefined, initial)
  const [started, setStarted] = useState(() => Date.now())
  const [now, setNow] = useState(MORNING)
  const [kind, setKind] = useState<Scenario>('online')
  const [editing, setEditing] = useState<Key | null>(null)
  const [draft, setDraft] = useState<Answer | null>(null)
  const [tab, setTab] = useState('laptop')
  const panel = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  useEffect(() => { const t = setInterval(() => setNow(MORNING + (Date.now() - started) / 60000), 1000); return () => clearInterval(t) }, [started])

  const at = Math.floor(now)
  const open = openKeys(state.cloud)
  const active: Key | null = editing ?? (state.conflict ? null : open[0] ?? null)
  const done = settled(state) && !editing
  const current = draft && draft.key === active ? draft : null
  const day: Day = current ? { ...state.cloud, [current.key]: toFix(current, at).fix } : state.cloud
  const disputed = !!state.conflict
  const list = entries(day, now, disputed)
  const saved = total(entries(state.cloud, now, disputed))
  const next = total(list)
  const stepId = done ? 'done' : disputed && !editing ? 'conflict' : active
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    panel.current?.querySelector<HTMLElement>('[data-question]')?.focus({ preventScroll: false })
  }, [stepId])

  const start = (k: Scenario) => { setKind(k); dispatch({ type: 'load', state: scenario(k) }); setEditing(null); setDraft(null); setStarted(Date.now()); setNow(MORNING) }
  const act = (a: Action) => { moved.current = true; setEditing(null); setDraft(null); dispatch(a) }
  const left = open.length + (disputed ? 1 : 0)
  const step = KEYS.length - open.length + 1

  return (
    <>
      <header className="demo" aria-label="Prototype controls">
        <h1>Prototype controls</h1>
        <Select aria-label="Situation" size="xs" w={300} allowDeselect={false} value={kind} onChange={(v) => v && start(v as Scenario)}
          data={[{ value: 'online', label: 'Phone online' }, { value: 'same', label: 'Phone ended the timer offline: same time' }, { value: 'different', label: 'Phone ended the timer offline: other time' }]} />
        <Switch size="sm" label="Phone has signal" checked={state.phone.online} onChange={(e) => dispatch({ type: 'online', online: e.currentTarget.checked, at })} />
        <Button size="xs" variant="default" leftSection={<IconRefresh size={14} />} onClick={() => start(kind)}>Start over</Button>
        <SegmentedControl className="tabs" size="xs" value={tab} onChange={setTab} data={[{ value: 'laptop', label: 'Laptop' }, { value: 'phone', label: 'Phone' }]} />
      </header>
      <main className="stage" data-tab={tab}>
        <section className="laptop" aria-label="Laptop">
          <div className="top">
            <div><h2>Yesterday</h2><Text c="dimmed" size="sm">Tuesday, December 22 · {CLIENT}, ${RATE}/h</Text></div>
            <div className="sum">
              {settled(state) ? <span className="pill ok"><IconCheck size={14} aria-hidden="true" />Checked by you</span> : <span className="pill">{left} to check</span>}
              <div><strong className={left ? 'off' : ''}>{dur(saved)}</strong><Text c="dimmed" size="sm">{money(saved)}</Text></div>
            </div>
          </div>
          <div className="work">
            <Timeline entries={list} preview={current ? PREVIEW[current.key] : []} disputedText={state.conflict ? `Ends ${[state.conflict.laptop.end, state.conflict.phone.end].map((e) => (e === null ? 'removed' : clock(e))).join(' or ')}, not counted` : undefined}
              focus={day.gap?.kind === 'worked' ? null : { ...GAP, text: day.gap?.kind === 'off' ? 'Not working' : day.gap?.kind === 'unsure' ? 'Left out, not sure' : 'Nothing recorded' }} />
            <div className="panel" ref={panel}>
              {state.notice.laptop && <NoticeCard key={state.notice.laptop.kind} notice={state.notice.laptop} device="laptop" state={state} onUndo={() => act({ type: 'undo', by: 'laptop', at })} onRedo={() => act({ type: 'redo', by: 'laptop', at })} onDismiss={() => dispatch({ type: 'dismiss', device: 'laptop' })} />}
              {done ? (
                <div className="receipt">
                  <h2 tabIndex={-1} data-question>Yesterday is fixed</h2>
                  <div className="big">{dur(saved)}<span>{money(saved)} for {CLIENT}</span></div>
                  <p className={state.phone.online ? 'sync' : 'sync wait'}>{state.phone.online ? <><IconCloudCheck size={18} aria-hidden="true" />Your phone shows the same record.</> : <><IconCloudOff size={18} aria-hidden="true" />Your phone is offline. It will update when it reconnects.</>}</p>
                </div>
              ) : disputed && !editing ? (
                <Conflict conflict={state.conflict!} device="laptop" onChoose={(end) => act({ type: 'choose', fix: { by: 'laptop', at, end } })} />
              ) : active && (
                <>
                  {!editing && <Text size="sm" c="dimmed" className="step">{step} of {KEYS.length}</Text>}
                  <Question key={active + (editing ? '-edit' : '')} k={active} onDraft={setDraft} onAnswer={(a) => act(toFix(a, at))} onCancel={editing ? () => { setEditing(null); setDraft(null) } : undefined}
                    effect={current && <p className="effect" role="status">Yesterday <span>{dur(saved)}</span><IconArrowRight size={16} aria-label="becomes" /><b>{dur(next)}</b></p>} />
                </>
              )}
              {open.length < KEYS.length && (
                <ul className="fixed">
                  {KEYS.filter((k) => state.cloud[k] && !(k === 'timer' && disputed) && k !== editing).map((k) => (
                    <li key={k}><span><small>{SHORT[k]}</small><b>{describe(k, state.cloud).after}</b></span><Button size="compact-sm" variant="subtle" aria-label={`Change: ${SHORT[k]}`} onClick={() => { moved.current = true; setDraft(null); setEditing(k) }}>Change</Button></li>
                  ))}
                </ul>
              )}
              {done && (
                <>
                  <div className="next">
                    <Switch checked={state.reminder} onChange={(e) => dispatch({ type: 'reminder', on: e.currentTarget.checked })} label="Tell me when a timer runs past my plan" description="You’ll get a message on your phone at the planned end, not the next morning." />
                    {state.reminder && <Button size="xs" variant="default" mt="sm" disabled={!state.phone.online} onClick={() => { dispatch({ type: 'preview' }); setTab('phone') }}>Show an example on the phone</Button>}
                  </div>
                  <Group justify="flex-end"><Button size="xs" variant="subtle" leftSection={<IconArrowBackUp size={14} />} onClick={() => act({ type: 'undo', by: 'laptop', at })}>Undo all changes</Button></Group>
                </>
              )}
              {state.history.length > 0 && (
                <Accordion variant="default" className="history"><Accordion.Item value="h"><Accordion.Control>Change history ({state.history.length})</Accordion.Control><Accordion.Panel>
                  <ol>{[...state.history].reverse().map((e, i) => <li key={i}><b>{e.text}</b><small>{clock(e.at)} on your {e.by}{e.offline ? ', while offline' : ''}</small></li>)}</ol>
                </Accordion.Panel></Accordion.Item></Accordion>
              )}
            </div>
          </div>
        </section>
        <Phone state={state} now={now} dispatch={dispatch} />
      </main>
    </>
  )
}
