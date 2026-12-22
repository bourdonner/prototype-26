import { useEffect, useRef, useState } from 'react'
import { Button } from '@mantine/core'
import { IconAntennaBars5, IconAntennaBarsOff, IconCalendar, IconChartBar, IconChecklist, IconChevronDown, IconClockFilled, IconCloudOff, IconPlayerStopFilled, IconPlus, IconSettings, IconSparkles } from '@tabler/icons-react'
import { aboutToday, NoticeCard } from './Notice'
import { TodayPage } from './Today'
import { Lock } from './Lock'
import { Invite } from './Invite'
import { elapsed, EndSheet, LiveActivity } from './Nudge'
import { YesterdayPage } from './YesterdayPage'
import { HomeSimple, TodaySimple, YesterdaySimple } from './PhoneSimple'
import { Sync, type ReviewState } from './Review'
import { clock, dur, GAP, nameOf, planned, TIMER_START, when, type Entry } from './model'

/** Yesterday on the home screen, as a list */
function DayList({ r }: { r: ReviewState }) {
  const rows: (Entry | 'hole')[] = [...r.list]
  if (!r.list.some((e) => e.id === 'gap')) rows.splice(2, 0, 'hole')
  const hole = r.day.gap?.kind === 'off' ? 'Not worked' : r.day.gap?.kind === 'unsure' ? 'Not sure, not counted' : 'Nothing recorded'
  return (
    <ul className="ph-list" aria-label="Entries">
      {rows.reverse().map((e) => e === 'hole'
        ? <li key="hole" className={r.day.gap ? '' : 'warn'}><span><b>{hole}</b><small>{clock(GAP.from)} to {clock(GAP.to)}</small></span><span>{r.day.gap ? '0m' : '?'}</span></li>
        : <li key={e.id} className={e.running || e.disputed ? 'warn' : ''}><span><b>{e.label}</b><small>{e.disputed ? 'Not counted until you select one' : e.running ? '16:30, still running' : `${clock(e.start)} to ${when(e.end)}`}</small></span><span>{e.disputed ? '?' : dur(e.end - e.start)}</span></li>)}
    </ul>
  )
}

export function Phone({ simple, r, now, greet, sync, late }: { simple: boolean; late: number; sync: React.ReactNode; r: ReviewState; now: number; greet: boolean }) {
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
  const s = Math.floor((now - TIMER_START) * 60)
  const { running } = r, page = open === 'yesterday' || open === 'today'
  const show = (v: typeof open, all = false) => { clearTimeout(soon.current); r.reset(); setHello(false); setDetails(all); setOpen(v) }
  const close = () => {
    show(null)
    if (open === 'today' || open === 'invite') dispatch({ type: 'seen', by: 'phone' })
    else if (!r.todaySeen) later('invite', 500)
  }
  const endTimer = () => { show('yesterday', !!r.record.timer); if (r.record.timer) r.go('timer') }
  const notice = state.notice.phone && <NoticeCard key={state.notice.phone.kind} notice={state.notice.phone} device="phone" state={state}
    onUndo={() => r.act({ type: 'undo', by: 'phone', at })} onRedo={() => r.act({ type: 'redo', by: 'phone', at })} onDismiss={() => dispatch({ type: 'dismiss', device: 'phone' })} />
  const offline = !online && <p className="ph-offline"><IconCloudOff size={16} aria-hidden="true" />{unsent.length ? 'No connection. Changes are saved on this device and will sync when it reconnects.' : 'No connection. This data may be out of date.'}</p>
  const clockText = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  return (
    <section className={simple ? 'phone b' : 'phone'} aria-label="Phone">
      <div className="ph-status"><span>{time}</span><i aria-hidden="true" />{online ? <IconAntennaBars5 size={18} aria-label="Signal" /> : <IconAntennaBarsOff size={18} aria-label="No signal" />}</div>
      <div className="ph-app" inert={page || locked} aria-hidden={page || locked}>
        {simple ? <HomeSimple r={r} offline={offline} notice={!page && notice} onToday={() => show('today')} onYesterday={(all) => show('yesterday', all)}
          timer={nudge ? nudge.status !== 'ended' ? { name: nudge.block.label, time: elapsed(nudge, late), onEnd: () => setEnding(true) } : null : running ? { name: nameOf(r.record, 'timer'), time: clockText, onEnd: endTimer } : null} /> : <>
        <div className="ph-head">
          <div><small>Freelancer</small><b>My workspace <IconChevronDown size={16} /></b></div><IconPlus size={24} /><IconSettings size={22} />
          <div className="ph-seg"><b>List</b><span>Pomodoro</span></div>
        </div>
        <div className="ph-scroll" tabIndex={0}>
          {offline}
          {!page && notice}
          {nudge && nudge.status !== 'ended' && (
            <div className="ph-card">
              <p>{nudge.block.label}, since {clock(nudge.block.start)}</p>
              <div className="ph-timer" role="timer">{elapsed(nudge, late)}</div>
              <Button fullWidth size="md" variant="default" leftSection={<IconPlayerStopFilled size={16} />} onClick={() => setEnding(true)}>End timer</Button>
            </div>
          )}
          {running && !nudge && (
            <div className="ph-card">
              <p>{nameOf(r.record, 'timer')}, since 16:30 yesterday</p>
              <div className="ph-timer" role="timer">{clockText}</div>
              <Button fullWidth size="md" variant="default" leftSection={<IconPlayerStopFilled size={16} />} onClick={endTimer}>End timer</Button>
            </div>
          )}
          <div className="ph-card">
            <div className="ph-day"><h2>Today</h2><strong>{dur(planned(r.today))} planned</strong></div>
            <Button fullWidth size="md" variant="default" onClick={() => show('today')}>Check today</Button>
          </div>
          <div className="ph-card">
            <div className="ph-day"><h2>Yesterday</h2><strong>{dur(r.saved)}</strong></div>
            {r.left > 0 ? <Button fullWidth size="md" onClick={() => show('yesterday')}>Check yesterday, {r.left} left</Button> : !r.clean && <Button fullWidth size="md" variant="default" onClick={() => show('yesterday', true)}>See what changed</Button>}
            <DayList r={r} />
            {!r.left && <Sync on={online} here={online} />}
          </div>
        </div>
        </>}
        <div className="ph-tabs">
          <b><IconClockFilled size={22} />{nudge && nudge.status !== 'ended' ? dur(late - nudge.block.start) : running ? dur(now - TIMER_START) : 'Timer'}</b><span><IconCalendar size={22} />Calendar</span><span><IconChecklist size={22} />Tasks</span><span><IconChartBar size={22} />Reports</span><span><IconSparkles size={22} />Ask</span>
        </div>
      </div>
      {open === 'invite' && !r.todaySeen && <Invite r={r} onOpen={() => show('today')} onClose={close} />}
      {simple && open === 'yesterday' && <YesterdaySimple key={details ? 'details' : 'check'} hello={hello} endHello={() => setHello(false)} r={r} online={online} offline={offline} notice={state.notice.phone && !aboutToday(state.notice.phone) && notice} details={details} onClose={close} />}
      {simple && open === 'today' && <TodaySimple r={r} offline={offline} notice={state.notice.phone && aboutToday(state.notice.phone) && notice} onClose={close} />}
      {!simple && open === 'yesterday' && <YesterdayPage key={details ? 'details' : 'check'} hello={hello} endHello={() => setHello(false)} r={r} now={now} online={online} offline={offline} notice={state.notice.phone && !aboutToday(state.notice.phone) && notice} details={details} setDetails={setDetails} onClose={close} />}
      {!simple && open === 'today' && <TodayPage r={r} offline={offline} notice={state.notice.phone && aboutToday(state.notice.phone) && notice} onClose={close} />}
      {greet && !locked || !greet ? activity(true) : null}
      {ending && nudge && nudge.status !== 'ended' && <EndSheet nudge={nudge} at={late} device="phone" dispatch={dispatch} onClose={() => setEnding(false)} />}
      {sync}
      {greet && <Lock gone={!locked} left={r.left} running={r.open.includes('timer')} first={r.today[0]} ahead={planned(r.today)} showToday={!r.todaySeen} online={online} activity={locked && activity(false)} time={time} onOpen={() => setLocked(false)} />}
    </section>
  )
}
