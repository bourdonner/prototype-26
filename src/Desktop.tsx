import { useEffect, useRef, useState } from 'react'
import { Button, CloseButton } from '@mantine/core'
import { IconBell, IconCalendar, IconCalendarStats, IconChartBar, IconChecklist, IconChevronDown, IconChevronLeft, IconChevronRight, IconCircleCheck, IconClock, IconDots, IconFileInvoice, IconFolder, IconLayoutSidebar, IconList, IconPlayerPlayFilled, IconPlayerStopFilled, IconPlus, IconReceipt, IconSettings, IconSparkles, IconTag, IconTimeline, IconUmbrella, IconUser, IconUsers } from '@tabler/icons-react'
import { CheckMark } from './Check'
import { aboutToday, NoticeCard } from './Notice'
import { TodayHello, TodayWork, type TodayPhase } from './Today'
import { problem } from './Question'
import { ConflictAlert, OfflineNote, SYNC_CONFLICT, alerts, calendar, waitingFor, Review, type ReviewState } from './Review'
import { Timeline } from './Timeline'
import { focusQuestion } from './focus'
import { Invite } from './Invite'
import { elapsed } from './Nudge'
import { Checked } from './Checked'
import { Total } from './Total'
import { Hello } from './Hello'
import { Week } from './Week'
import { CLIENT, clock, dur, GAP, money, nameOf, planned, RATE, settled, timerStart, MIDNIGHT, TIMER_START, when, type Key } from './model'

const NAV = [
  ['Analyze', [[IconChartBar, 'Reports']]],
  ['Plan', [[IconFolder, 'Projects'], [IconChecklist, 'Tasks'], [IconTimeline, 'Timeline']]],
  ['Manage', [[IconUsers, 'Members'], [IconCircleCheck, 'Approvals'], [IconUmbrella, 'Time off'], [IconCalendarStats, 'Capacity']]],
  ['Billing', [[IconUser, 'Clients'], [IconFileInvoice, 'Invoices'], [IconReceipt, 'Expenses']]],
] as const
const FOCUS: Record<Key, string[]> = { timer: ['timer', 'p2'], overlap: ['a', 'b'], gap: ['gap', 'p1', 'p2'] }
/** Where the timeline looks for each question */
const CENTER: Record<Key, [number, number]> = { timer: [TIMER_START - 30, TIMER_START + 60], gap: [GAP.from, GAP.to], overlap: [13 * 60, GAP.from] }
const hms = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/** The time tracker behind the review, rebuilt from a real account. Only what the task needs is interactive. */
function Tracker({ late, r, now, onReview, onToday, onStop, covered, noPlan, setNoPlan }: { late: number; noPlan: boolean; setNoPlan: (v: boolean) => void; onToday: () => void; onStop: () => void; r: ReviewState; now: number; onReview: () => void; covered: boolean }) {
  const nudge = r.state.nudge, task = nudge && nudge.status !== 'ended' ? nudge : null, running = r.running || !!task
  const goals = (
    <aside className="goals" aria-label="Goals and tasks">
      <h2>Goals</h2><div className="ghost">Work 5 hours every day<small>Example</small></div>
      <h2>Tasks</h2><div className="task"><b>Homepage design</b><em><IconFolder size={14} />{CLIENT}</em></div><div className="ghost">Add a task</div>
    </aside>
  )
  const [view, setView] = useState<'calendar' | 'list'>('calendar')
  const time = task ? elapsed(task, late) : hms(Math.floor((now - timerStart(r.record)) * 60))
  return (
    <div className="app" inert={covered}>
      <aside className="side" aria-label="Main menu">
        <div className="ws"><b>My workspace</b><IconChevronDown size={16} /><IconLayoutSidebar size={18} /></div>
        <div className="ask"><IconSparkles size={18} />Ask anything<kbd>Ctrl K</kbd></div>
        <div className="nav on"><IconClock size={20} />{running ? time : 'Timer'}{running && <i className="stop"><IconPlayerStopFilled size={10} /></i>}</div>
        {NAV.map(([title, items]) => (
          <div key={title}><p>{title} <IconChevronDown size={12} /></p>{items.map(([Icon, name]) => <div className="nav" key={name}><Icon size={20} />{name}</div>)}</div>
        ))}
        <div className="side-end"><div className="nav"><IconSettings size={20} />Settings</div><div className="nav me"><i>F</i>Freelancer<IconBell size={18} /></div></div>
      </aside>
      <div className="main">
        <div className="bar1">
          <span className={running ? 'what' : 'what idle'}>{task ? task.block.label : running ? nameOf(r.record, 'timer') : 'What are you working on?'}</span>
          <span className="chip"><IconPlus size={14} />Project or task</span><span className="chip"><IconTag size={14} />Tags</span>
          <span className="clock">{running ? time : '0:00:00'}</span>
          {running ? <button className="go stop" aria-label="Stop timer" onClick={task ? () => r.dispatch({ type: 'nudge', status: 'ended', end: Math.floor(late), by: 'laptop' }) : onStop}><IconPlayerStopFilled size={16} /></button> : <span className="go"><IconPlayerPlayFilled size={16} /></span>}
          <IconDots size={18} />
        </div>
        <div className="bar2"><span className="week"><IconChevronLeft size={16} /><IconCalendar size={18} />This week · W52<IconChevronRight size={16} /></span><span className="views" role="group" aria-label="View"><button aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}><IconCalendar size={18} aria-hidden="true" />Calendar</button><button aria-pressed={view === 'list'} onClick={() => setView('list')}><IconList size={18} aria-hidden="true" />List</button></span></div>
        <div className="bar3">Tracked<i><b style={{ width: `${Math.min(100, (r.saved / 1440) * 100)}%` }} /></i><span>{dur(r.saved)}</span></div>
        <div className="cols">
          {view === 'calendar' ? <Week late={late} r={r} now={now} covered={covered} onReview={onReview} onToday={onToday} noPlan={noPlan} setNoPlan={setNoPlan} /> : <div className="log">
            <div className="day"><h2>Today</h2><span>Wed, Dec 23</span><Button size="xs" variant="subtle" onClick={onToday}>Check today, {dur(planned(r.today))} planned</Button><b>0m</b></div>
            <p className="none">No time recorded.</p>
            <div className="day"><h2>Yesterday</h2><span>Tue, Dec 22</span>
              {r.left ? <Button size="xs" onClick={onReview}>Check yesterday, {r.left} left</Button> : <span className="pill ok"><CheckMark size={16} />{r.clean ? 'No alerts' : 'Checked'}</span>}
              <b>{dur(r.saved)}</b></div>
            <ul>{[...r.list].reverse().map((e) => (
              <li key={e.id} className={e.running || e.disputed ? 'warn' : ''}><strong>{e.label}</strong><em><IconFolder size={14} />{CLIENT}</em><span>{clock(e.start)} – {e.disputed ? '?' : e.running ? 'still running' : when(e.end)}</span><b>{e.disputed ? '?' : dur(e.end - e.start)}</b></li>
            ))}</ul>
          </div>}
          {goals}
        </div>
      </div>
    </div>
  )
}

/** A click outside a dialog closes it. The press must start outside too, so a drag that ends there does not. */
const outside = (close: () => void) => {
  return {
    onPointerDown: (e: React.PointerEvent) => { (e.currentTarget as HTMLElement).dataset.pressed = String(e.target === e.currentTarget) },
    onClick: (e: React.MouseEvent) => { if (e.target === e.currentTarget && (e.currentTarget as HTMLElement).dataset.pressed === 'true') close() },
  }
}

/** invite: Check today is offered, and the page behind it can still be used */
export type Check = 'yesterday' | 'today' | 'invite'

function TodayModal({ r, onClose }: { r: ReviewState; onClose: () => void }) {
  const [phase, setPhase] = useState<TodayPhase>('work')
  const root = useRef<HTMLDivElement>(null), still = phase !== 'work'
  const [shown, setShown] = useState(planned(r.today))
  useEffect(() => focusQuestion(root.current), [])
  return (
    <div className="veil" {...outside(onClose)}>
      <div className={still ? 'modal opening float' : 'modal'} ref={root} role="dialog" aria-label="Check today" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <TodayHello r={r} phase={phase} onClose={onClose} />
        <div className="top" inert={still}>
          <div><h2>Check today</h2><p>Wednesday, December 23 · {CLIENT}, ${RATE}/h</p></div>
          <div className="sum"><div className="total"><Total value={`${dur(shown)} planned`} /><i className="dot" aria-hidden="true" /><Total tag="span" className="money" value={money(shown)} /></div><CloseButton size="lg" aria-label="Close" onClick={onClose} /></div>
        </div>
        <TodayWork r={r} onTotal={setShown} still={still} onDone={() => (r.today.length ? setPhase('planned') : onClose())} />
      </div>
    </div>
  )
}

export function Desktop({ r, now, open, setOpen, late, hello, endHello }: { hello: boolean; endHello: () => void; r: ReviewState; now: number; open: Check | null; setOpen: (v: Check | null, wait?: number) => void; late: number }) {
  const { state, dispatch, at } = r
  const [noPlan, setNoPlan] = useState(false)
  // The header of the check follows the open answer, before it is saved. The week behind it only shows what is saved.
  const [live, setLive] = useState<number | null>(null), shown = live ?? r.next
  const box = useRef<HTMLDivElement>(null)
  const n = state.notice.laptop
  const notice = n && <NoticeCard key={n.kind} notice={n} device="laptop" state={state} onUndo={() => r.act({ type: 'undo', by: 'laptop', at })} onRedo={() => r.act({ type: 'redo', by: 'laptop', at })} onDismiss={() => dispatch({ type: 'dismiss', device: 'laptop' })} />
  /** Check yesterday comes first, because it is about a problem. Check today follows, unless it was already seen. */
  const close = () => {
    endHello()
    if (open === 'yesterday' && !r.todaySeen) { r.reset(); setOpen(null); setOpen('invite', 500); return }
    if (open === 'today' || open === 'invite') dispatch({ type: 'seen', by: 'laptop' })
    r.reset(); setOpen(null)
  }
  const fixed = settled(state)
  const finished = fixed && !r.editing
  useEffect(() => { if (finished && open === 'yesterday') focusQuestion(box.current) }, [finished, open])
  const clash = r.asking === 'conflict'
  const asksTimer = r.active === 'timer' && r.asking === 'question'
  return (
    <>
      <Tracker late={late} noPlan={noPlan} setNoPlan={setNoPlan} r={r} now={now} covered={!!open && open !== 'invite'} onToday={() => setOpen('today')} onReview={() => { r.reset(); setOpen('yesterday') }} onStop={() => { r.reset(); setOpen('yesterday'); if (r.record.timer) r.go('timer') }} />
      {notice && (open === 'yesterday' ? !aboutToday(n) && !clash : open !== 'today' || aboutToday(n)) && <div className="toast">{notice}</div>}
      {open === 'invite' && !r.todaySeen && <Invite r={r} onOpen={() => setOpen('today')} onClose={close} />}
      {open === 'today' && <TodayModal r={r} onClose={close} />}
      {open === 'yesterday' && (
        <div className="veil" {...outside(close)}>
          <div className={hello ? 'modal opening' : finished ? 'modal opening finished' : 'modal'} ref={box} role="dialog" aria-label={clash ? SYNC_CONFLICT : 'Check yesterday'} onKeyDown={(e) => e.key === 'Escape' && close()}>
            {hello && <Hello text="Yesterday’s work needs a review" note={<em className="pill">{alerts(r.left)}</em>} turn="yesterday" onDone={() => { endHello(); setTimeout(() => focusQuestion(r.root.current)) }} />}
            {finished && <Checked r={r} onDone={close} />}
            <div className="top" inert={hello || finished}>
              <div><h2>{clash ? SYNC_CONFLICT : fixed ? 'Yesterday' : 'Check yesterday'}</h2><p>Tuesday, December 22 · {CLIENT}, ${RATE}/h</p></div>
              <div className="sum">
                {fixed && <span className="pill ok"><CheckMark size={16} />Checked</span>}
                <div className="total"><Total value={dur(shown)} className={fixed ? '' : 'off'} /><i className="dot" aria-hidden="true" /><Total tag="span" value={money(shown)} className={fixed ? 'money' : 'money off'} /></div>
                <CloseButton size="lg" aria-label={fixed ? 'Close' : 'Close and finish later'} onClick={close} />
              </div>
            </div>
            <div className="work" inert={hello || finished}>
              <Timeline onSide={r.setSide} noPlan={noPlan} onPlan={setNoPlan} onLive={setLive} {...calendar(r)} center={asksTimer ? [TIMER_START, MIDNIGHT] : r.active && CENTER[r.active]} active={r.active ? FOCUS[r.active] : null}
                flags={waitingFor(r).filter((k) => k !== r.active)} picked={null} onPick={r.pick} pinLabel={(k) => problem(k, r.disputed.includes(k), now, r.record).title} pinWhy={(k) => problem(k, r.disputed.includes(k), now, r.record).text} settled={r.settled} onChange={r.go} adjust={r.adjusting} onAdjust={r.adjust} onEdge={r.move} />
              <div className="panel">{clash && <ConflictAlert k={r.active} />}{!finished && <Review r={r} />}{!fixed && <Button className="skip" variant="default" onClick={close}>Skip</Button>}</div>
            </div>
          </div>
          {finished && !state.phone.online && <OfflineNote here />}
        </div>
      )}
    </>
  )
}
