import { useEffect, useRef, useState } from 'react'
import { Button } from '@mantine/core'
import { IconAntennaBars5, IconAntennaBarsOff, IconCalendar, IconChartBar, IconCheck, IconChecklist, IconChevronDown, IconClockFilled, IconCloudOff, IconPlayerStopFilled, IconPlus, IconSettings, IconSparkles, IconX } from '@tabler/icons-react'
import { aboutToday, NoticeCard } from './Notice'
import { Lock } from './Lock'
import { YesterdayPage } from './YesterdayPage'
import { Reminder, Sync, TodayPlan, type ReviewState } from './Review'
import { clock, dur, GAP, planned, split, TIMER_START, when, type Entry } from './model'

/** A bar for an entry that crossed midnight, cut where the day changes. */
function Days({ entry }: { entry: Entry }) {
  const { yesterday, today } = split(entry)
  if (!today) return null
  return <div className="days"><div style={{ flexGrow: yesterday }}><i />{dur(yesterday)} yesterday</div><div style={{ flexGrow: today }}><i />{dur(today)} today</div></div>
}

/** Yesterday on the home screen, as a list */
function DayList({ r }: { r: ReviewState }) {
  const rows: (Entry | 'hole')[] = [...r.list]
  if (!r.list.some((e) => e.id === 'gap')) rows.splice(2, 0, 'hole')
  const hole = r.day.gap?.kind === 'off' ? 'Not worked' : r.day.gap?.kind === 'unsure' ? 'Not sure, not counted' : 'Nothing recorded'
  return (
    <ul className="ph-list" aria-label="Entries">
      {rows.reverse().map((e) => e === 'hole'
        ? <li key="hole" className={r.day.gap ? '' : 'warn'}><span><b>{hole}</b><small>{clock(GAP.from)} to {clock(GAP.to)}</small></span><span>{r.day.gap ? '0m' : '?'}</span></li>
        : <li key={e.id} className={e.running || e.disputed ? 'warn' : ''}><span><b>{e.label}</b><small>{e.disputed ? 'Not counted until you select one' : e.running ? '16:30, still running' : `${clock(e.start)} to ${when(e.end)}`}</small></span><span>{e.disputed ? '?' : dur(e.end - e.start)}</span>{!e.disputed && <Days entry={e} />}</li>)}
    </ul>
  )
}

export function Phone({ r, now, greet }: { r: ReviewState; now: number; greet: boolean }) {
  const [open, setOpen] = useState<'yesterday' | 'today' | null>(null)
  const [details, setDetails] = useState(false)
  const [locked, setLocked] = useState(greet)
  // From the notification to the app, then the check opens.
  const [pending, setPending] = useState(false)
  const soon = useRef(0)
  const later = (v: 'yesterday' | 'today', wait: number) => { clearTimeout(soon.current); soon.current = window.setTimeout(() => setOpen(v), wait) }
  useEffect(() => { if (!greet || locked) return; if (r.left) later('yesterday', 800); else if (!r.todaySeen) later('today', 800); return () => clearTimeout(soon.current) }, [greet, locked])
  const { state, dispatch, at } = r
  const { online, pending: unsent } = state.phone
  const s = Math.floor((now - TIMER_START) * 60)
  const { running } = r
  const show = (v: typeof open, all = false) => { clearTimeout(soon.current); r.reset(); setDetails(all); setOpen(v) }
  const close = () => {
    show(null)
    if (open === 'today') dispatch({ type: 'seen', by: 'phone' })
    else if (!r.todaySeen) later('today', 500)
  }
  const notice = state.notice.phone && <NoticeCard key={state.notice.phone.kind} notice={state.notice.phone} device="phone" state={state}
    onUndo={() => r.act({ type: 'undo', by: 'phone', at })} onRedo={() => r.act({ type: 'redo', by: 'phone', at })} onDismiss={() => dispatch({ type: 'dismiss', device: 'phone' })} />
  const offline = !online && <p className="ph-offline"><IconCloudOff size={16} aria-hidden="true" />{unsent.length ? 'No connection. Changes are saved on this device and will sync when it reconnects.' : 'No connection. This data may be out of date.'}</p>
  const clockText = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  return (
    <section className="phone" aria-label="Phone">
      <div className="ph-status"><span>{clock(now)}</span><i aria-hidden="true" />{online ? <IconAntennaBars5 size={18} aria-label="Signal" /> : <IconAntennaBarsOff size={18} aria-label="No signal" />}</div>
      <div className="ph-app" inert={!!open || locked} aria-hidden={!!open || locked}>
        <div className="ph-head">
          <div><small>Freelancer</small><b>My workspace <IconChevronDown size={16} /></b></div><IconPlus size={24} /><IconSettings size={22} />
          <div className="ph-seg"><b>List</b><span>Pomodoro</span></div>
        </div>
        <div className="ph-scroll" tabIndex={0}>
          {offline}
          {!open && notice}
          {running && (
            <div className="ph-card">
              <p>Client call, since 16:30 yesterday</p>
              <div className="ph-timer" role="timer">{clockText}</div>
              <Button fullWidth size="md" variant="default" leftSection={<IconPlayerStopFilled size={16} />} onClick={() => { show('yesterday', !!r.record.timer); if (r.record.timer) r.go('timer') }}>End timer</Button>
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
        <div className="ph-tabs">
          <b><IconClockFilled size={22} />{running ? dur(now - TIMER_START) : 'Timer'}</b><span><IconCalendar size={22} />Calendar</span><span><IconChecklist size={22} />Tasks</span><span><IconChartBar size={22} />Reports</span><span><IconSparkles size={22} />Ask</span>
        </div>
      </div>
      {open === 'yesterday' && <YesterdayPage key={details ? 'details' : 'check'} r={r} now={now} online={online} offline={offline} notice={state.notice.phone && !aboutToday(state.notice.phone) && notice} details={details} setDetails={setDetails} onClose={close} />}
      {open === 'today' && (
        <div className="ph-veil">
          <div className="ph-sheet" role="dialog" aria-label="Check today" onKeyDown={(e) => e.key === 'Escape' && close()}>
            <div className="ph-bar">
              <button className="round" aria-label="Close" onClick={close}><IconX size={20} /></button>
              <h2>Check today</h2>
              <button className="round go-on" aria-label="Done" disabled={pending} onClick={close}><IconCheck size={24} /></button>
            </div>
            <div className="ph-scroll" tabIndex={0}>
              {offline}
              {state.notice.phone && aboutToday(state.notice.phone) && notice}
              <TodayPlan r={r} onPending={setPending} />
              <Reminder r={r} onPreview={() => {}} />
            </div>
          </div>
        </div>
      )}
      {greet && <Lock gone={!locked} left={r.left} running={r.open.includes('timer')} first={r.today[0]} ahead={planned(r.today)} showToday={!r.todaySeen} online={online} reminder={state.notice.phone?.kind === 'reminder'} onOpen={() => setLocked(false)} />}
    </section>
  )
}
