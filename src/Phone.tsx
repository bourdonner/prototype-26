import { useEffect, useRef, useState } from 'react'
import { Button } from '@mantine/core'
import { IconAntennaBars5, IconAntennaBarsOff, IconCalendar, IconChartBar, IconCheck, IconChecklist, IconChevronDown, IconClockFilled, IconCloudOff, IconPlayerStopFilled, IconPlus, IconSettings, IconSparkles, IconX } from '@tabler/icons-react'
import { aboutToday, NoticeCard } from './Notice'
import { Lock } from './Lock'
import { Steps } from './Steps'
import { ENTRIES, Reminder, Review, Sync, TodayPlan, type ReviewState } from './Review'
import { clock, dur, GAP, planned, plannedIn, split, TIMER_START, when, type Entry } from './model'

/** A bar for an entry that crossed midnight, cut where the day changes. */
function Days({ entry }: { entry: Entry }) {
  const { yesterday, today } = split(entry)
  if (!today) return null
  return <div className="days"><div style={{ flexGrow: yesterday }}><i />{dur(yesterday)} yesterday</div><div style={{ flexGrow: today }}><i />{dur(today)} today</div></div>
}

/** The day as a list. While a question is open, the entries it is about stand out and the rest step back. */
function DayList({ r, part }: { r: ReviewState; part?: 'now' | 'away' }) {
  const focus = r.active ? ENTRIES[r.active] : null
  const rows: (Entry | 'hole')[] = [...r.list]
  if (!r.list.some((e) => e.id === 'gap')) rows.splice(2, 0, 'hole')
  const idOf = (e: Entry | 'hole') => (e === 'hole' ? 'gap' : e.id)
  const shown = part && focus ? rows.filter((e) => focus.includes(idOf(e)) === (part === 'now')) : part === 'now' ? [] : rows
  if (!shown.length) return null
  shown.reverse()
  const hole = r.day.gap?.kind === 'off' ? 'Not worked' : r.day.gap?.kind === 'unsure' ? 'Not sure, not counted' : 'Nothing recorded'
  return (
    <ul className="ph-list" aria-label={part === 'now' ? 'About this' : 'Entries'}>
      {shown.map((e) => {
        const id = idOf(e)
        const cls = [focus && (focus.includes(id) ? 'now' : 'away'), e !== 'hole' && (e.running || e.disputed) && 'warn', e === 'hole' && !r.day.gap && 'warn'].filter(Boolean).join(' ')
        return e === 'hole'
          ? <li key="hole" className={cls}><span><b>{hole}</b><small>{clock(GAP.from)} to {clock(GAP.to)}{part === 'now' && !r.day.gap && '. 2h planned:'}</small></span><span>{r.day.gap ? '0m' : '?'}</span>{part === 'now' && !r.day.gap && <div className="ph-plan">{plannedIn(GAP.from, GAP.to).map((p) => <div key={p.id}><b>{p.label}</b><small>{clock(p.start)} to {clock(p.end)}</small></div>)}</div>}</li>
          : <li key={id} className={cls}><span><b>{e.label}</b><small>{e.disputed ? 'Not counted until you select one' : e.running ? '16:30, still running' : `${clock(e.start)} to ${when(e.end)}`}</small></span><span>{e.disputed ? '?' : dur(e.end - e.start)}</span>{!e.disputed && <Days entry={e} />}</li>
      })}
    </ul>
  )
}

export function Phone({ r, now, greet }: { r: ReviewState; now: number; greet: boolean }) {
  const [open, setOpen] = useState<'yesterday' | 'today' | null>(null)
  const [details, setDetails] = useState(false)
  const [locked, setLocked] = useState(greet)
  // From the notification to the app, then the check comes up over it.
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
  const ready = !r.left && !r.editing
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
            <DayList r={{ ...r, active: null }} />
            {!r.left && <Sync on={online} here={online} />}
          </div>
        </div>
        <div className="ph-tabs">
          <b><IconClockFilled size={22} />{running ? dur(now - TIMER_START) : 'Timer'}</b><span><IconCalendar size={22} />Calendar</span><span><IconChecklist size={22} />Tasks</span><span><IconChartBar size={22} />Reports</span><span><IconSparkles size={22} />Ask</span>
        </div>
      </div>
      {open && (
        <div className="ph-veil">
          <div className="ph-sheet" role="dialog" aria-label={`Check ${open}`} onKeyDown={(e) => e.key === 'Escape' && close()}>
            <div className="ph-bar">
              <button className="round" aria-label={open === 'yesterday' && r.left ? 'Close and finish later' : 'Close'} onClick={close}><IconX size={20} /></button>
              <h2>Check {open}</h2>
              <button className="round go-on" aria-label="Done" disabled={open === 'yesterday' ? !ready : pending} onClick={close}><IconCheck size={24} /></button>
            </div>
            <div className="ph-scroll" tabIndex={0}>
              {offline}
              {state.notice.phone && aboutToday(state.notice.phone) === (open === 'today') && notice}
              {open === 'today' ? <><TodayPlan r={r} onPending={setPending} /><Reminder r={r} onPreview={() => {}} /></> : details
                ? <Review r={r} before={<DayList r={r} part="now" />}><DayList r={r} part="away" /></Review>
                : <Steps r={r} online={online} entry={<DayList r={r} part="now" />} list={<DayList r={{ ...r, active: null }} />} onDetails={() => setDetails(true)} onEnd={close} />}
            </div>
          </div>
        </div>
      )}
      {greet && <Lock gone={!locked} left={r.left} running={r.open.includes('timer')} first={r.today[0]} ahead={planned(r.today)} showToday={!r.todaySeen} online={online} reminder={state.notice.phone?.kind === 'reminder'} onOpen={() => setLocked(false)} />}
    </section>
  )
}
