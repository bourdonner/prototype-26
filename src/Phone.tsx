import { useEffect, useRef, useState } from 'react'
import { Button } from '@mantine/core'
import { IconCalendar, IconChartBar, IconChecklist, IconChevronDown, IconClockFilled, IconCloudOff, IconPlayerStopFilled, IconPlus, IconSettings, IconSparkles } from '@tabler/icons-react'
import { aboutToday, NoticeCard } from './Notice'
import { Lock } from './Lock'
import { Invite } from './Invite'
import { elapsed, EndSheet, LiveActivity } from './Nudge'
import { TodayPage, YesterdayPage } from './PhoneCheck'
import { problem } from './Question'
import { alerts, Sync, waitingFor, type ReviewState } from './Review'
import { StatusBar } from './StatusBar'
import { clock, dur, emptyIn, nameOf, planned, timerStart, when, type Entry, type Key } from './model'

/** Yesterday on the home screen, as a list */
function DayList({ r }: { r: ReviewState }) {
  const rows: (Entry | 'hole')[] = [...r.list]
  // Not worked is nothing at all, so it has no row.
  const empty = emptyIn(r.day)
  if (empty && r.day.gap?.kind !== 'off' && !r.list.some((e) => e.id === 'gap')) rows.splice(2, 0, 'hole')
  return (
    <ul className="ph-list" aria-label="Entries">
      {rows.map((e) => e === 'hole'
        ? <li key="hole" className={r.day.gap ? '' : 'warn'}><span><b>Nothing recorded</b><small>{clock(empty!.from)} to {clock(empty!.to)}</small></span><span>{r.day.gap ? '0m' : '?'}</span></li>
        : <li key={e.id} className={e.running || e.disputed ? 'warn' : ''}><span><b>{e.label}</b><small>{e.disputed ? 'Not counted until you select one' : e.running ? `${clock(e.start)}, still running` : `${clock(e.start)} to ${when(e.end)}`}</small></span><span>{e.disputed ? '?' : dur(e.end - e.start)}</span></li>)}
    </ul>
  )
}

/** What needs an answer, first thing on the screen. Each button opens its own question. */
function Alerts({ r, now, onOpen }: { r: ReviewState; now: number; onOpen: (k: Key) => void }) {
  const keys = waitingFor(r)
  if (!keys.length) return null
  return (
    <section className="ph-card ph-alerts" aria-label="Alerts">
      <h2>{alerts(keys.length)} from yesterday</h2>
      <ul>{keys.map((k) => {
        const disputed = r.disputed.includes(k), { title, text } = problem(k, disputed, now, r.record), end = k === 'timer' && !disputed
        return <li key={k}><span><b>{title}</b><small>{text}</small></span><Button variant={end ? 'filled' : 'light'} aria-label={end ? undefined : `Check: ${title}`} onClick={() => onOpen(k)}>{end ? 'End timer' : 'Check'}</Button></li>
      })}</ul>
    </section>
  )
}

export function Phone({ r, now, greet, sync, late, idle }: { idle?: boolean; late: number; sync: React.ReactNode; r: ReviewState; now: number; greet: boolean }) {
  const [open, setOpen] = useState<'yesterday' | 'today' | 'invite' | null>(null)
  const [details, setDetails] = useState(false)
  const [locked, setLocked] = useState(greet)
  const [hello, setHello] = useState(false)
  const [ending, setEnding] = useState(false)
  // From the notification to the app, then the check opens.
  const soon = useRef(0)
  const later = (v: 'yesterday' | 'invite', wait: number) => { clearTimeout(soon.current); soon.current = window.setTimeout(() => setOpen(v), wait) }
  useEffect(() => { if (!greet || locked) return; if (r.left) { setHello(true); later('yesterday', 800) } else if (!r.todaySeen) later('invite', 800); return () => clearTimeout(soon.current) }, [greet, locked])
  const { state, dispatch, at } = r
  const { online, pending: unsent } = state.phone
  const nudge = online ? state.nudge : null, time = nudge ? clock(late) : clock(now)
  const activity = (island: boolean) => nudge && <LiveActivity nudge={nudge} at={late} device="phone" dispatch={dispatch} island={island} onOpen={() => { setLocked(false); if (nudge.status !== 'ended') setEnding(true) }} />
  const s = Math.floor((now - timerStart(r.record)) * 60)
  const { running } = r, page = open === 'yesterday' || open === 'today'
  const show = (v: typeof open, all = false) => { clearTimeout(soon.current); r.reset(); setHello(false); setDetails(all); setOpen(v) }
  const close = () => {
    show(null)
    if (open === 'today' || open === 'invite') dispatch({ type: 'seen', by: 'phone' })
    else if (!r.todaySeen) later('invite', 500)
  }
  const check = (k: Key) => { show('yesterday'); r.pick(k) }
  const endTimer = () => { show('yesterday', !!r.record.timer); if (r.record.timer) r.go('timer') }
  const notice = state.notice.phone && <NoticeCard key={JSON.stringify(state.notice.phone)} notice={state.notice.phone} device="phone" state={state}
    onUndo={() => r.act({ type: 'undo', by: 'phone', at })} onRedo={() => r.act({ type: 'redo', by: 'phone', at })} onDismiss={() => dispatch({ type: 'dismiss', device: 'phone' })} />
  const offline = !online && <p className="ph-offline"><IconCloudOff size={16} aria-hidden="true" />{unsent.length ? 'No connection. Changes are saved on this device and will sync when it reconnects.' : 'No connection. This data may be out of date.'}</p>
  const clockText = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  return (
    <section className="phone" aria-label="Phone" inert={idle}>
      <StatusBar time={time} online={online} />
      <div className="ph-app" inert={page || locked} aria-hidden={page || locked}>
        <div className="ph-head">
          <div><small>Freelancer</small><b>My workspace <IconChevronDown size={16} /></b></div><IconPlus size={24} /><IconSettings size={22} />
          <div className="ph-seg"><b>List</b><span>Pomodoro</span></div>
        </div>
        <div className="ph-scroll" tabIndex={0}>
          {offline}
          <Alerts r={r} now={now} onOpen={check} />
          {nudge && nudge.status !== 'ended' && (
            <div className="ph-card">
              <p>{nudge.block.label}, since {clock(nudge.block.start)}</p>
              <div className="ph-timer" role="timer">{elapsed(nudge, late)}</div>
              <Button fullWidth size="md" variant="default" leftSection={<IconPlayerStopFilled size={16} />} onClick={() => setEnding(true)}>End timer</Button>
            </div>
          )}
          {running && !nudge && !waitingFor(r).includes('timer') && (
            <div className="ph-card">
              <p>{nameOf(r.record, 'timer')}, since {clock(timerStart(r.record))} yesterday</p>
              <div className="ph-timer" role="timer">{clockText}</div>
              <Button fullWidth size="md" variant="default" leftSection={<IconPlayerStopFilled size={16} />} onClick={endTimer}>End timer</Button>
            </div>
          )}
          <div className="ph-card">
            <div className="ph-day"><h2>Today</h2><strong>{dur(planned(r.today))} planned</strong></div>
            {r.today.length > 0 && <ul className="ph-list" aria-label="Planned today">{[...r.today].sort((a, b) => a.start - b.start).map((b) => <li key={b.id}><span><b>{b.label}</b><small>{clock(b.start)} to {clock(b.end)}</small></span><span>{dur(b.end - b.start)}</span></li>)}</ul>}
            <Button fullWidth size="md" variant="default" onClick={() => show('today')}>Check today</Button>
          </div>
          <div className="ph-card">
            <div className="ph-day"><h2>Yesterday</h2><strong>{dur(r.saved)}</strong></div>
            <DayList r={r} />
            {!r.left && !r.clean && <Button fullWidth size="md" variant="default" onClick={() => show('yesterday', true)}>See what changed</Button>}
            {!r.left && <Sync on={online} here={online} />}
          </div>
        </div>
        <div className="ph-tabs">
          <b><IconClockFilled size={22} />{nudge && nudge.status !== 'ended' ? dur(late - nudge.block.start) : running ? dur(now - timerStart(r.record)) : 'Timer'}</b><span><IconCalendar size={22} />Calendar</span><span><IconChecklist size={22} />Tasks</span><span><IconChartBar size={22} />Reports</span><span><IconSparkles size={22} />Ask</span>
        </div>
      </div>
      {open === 'invite' && !r.todaySeen && <Invite r={r} onOpen={() => show('today')} onClose={close} />}
      {open === 'yesterday' && <YesterdayPage key={details ? 'details' : 'check'} hello={hello} endHello={() => setHello(false)} r={r} online={online} offline={offline} details={details} onClose={close} />}
      {open === 'today' && <TodayPage r={r} offline={offline} onClose={close} />}
      {greet && !locked || !greet ? activity(true) : null}
      {ending && nudge && nudge.status !== 'ended' && <EndSheet nudge={nudge} at={late} device="phone" dispatch={dispatch} onClose={() => setEnding(false)} />}
      {(!greet || !locked) && state.notice.phone && (open === 'yesterday' ? !aboutToday(state.notice.phone) && r.asking !== 'conflict' : open !== 'today' || aboutToday(state.notice.phone)) && notice}
      {/* The lock screen belongs to the system: nothing about sync shows there. */}
      {(!greet || !locked) && sync}
      {greet && <Lock gone={!locked} left={r.left} running={r.open.includes('timer')} first={r.today[0]} ahead={planned(r.today)} showToday={!r.todaySeen} online={online} activity={locked && activity(false)} time={time} onOpen={() => setLocked(false)} />}
    </section>
  )
}
