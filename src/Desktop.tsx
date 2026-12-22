import { Button, CloseButton } from '@mantine/core'
import { IconBell, IconCalendar, IconCalendarStats, IconChartBar, IconCheck, IconChecklist, IconChevronDown, IconChevronLeft, IconChevronRight, IconCircleCheck, IconClock, IconDots, IconFileInvoice, IconFolder, IconLayoutSidebar, IconList, IconPlayerPlayFilled, IconPlayerStopFilled, IconPlus, IconReceipt, IconSettings, IconSparkles, IconTag, IconTimeline, IconUmbrella, IconUser, IconUsers } from '@tabler/icons-react'
import { aboutToday, NoticeCard } from './Notice'
import { ENTRIES, Reminder, Review, TodayPlan, type ReviewState } from './Review'
import { Timeline } from './Timeline'
import { CLIENT, clock, dur, GAP, money, planned, RATE, settled, split, TIMER_START, when, type Key } from './model'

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
function Tracker({ r, now, onReview, onToday, onStop, covered }: { onToday: () => void; onStop: () => void; r: ReviewState; now: number; onReview: () => void; covered: boolean }) {
  const running = r.running
  const late = r.list.find((e) => !e.disputed && split(e).today > 0)
  const time = hms(Math.floor((now - TIMER_START) * 60))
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
          <span className={running ? 'what' : 'what idle'}>{running ? 'Client call' : 'What are you working on?'}</span>
          <span className="chip"><IconPlus size={14} />Project or task</span><span className="chip"><IconTag size={14} />Tags</span>
          <span className="clock">{running ? time : '0:00:00'}</span>
          {running ? <button className="go stop" aria-label="Stop timer" onClick={onStop}><IconPlayerStopFilled size={16} /></button> : <span className="go"><IconPlayerPlayFilled size={16} /></span>}
          <IconDots size={18} />
        </div>
        <div className="bar2"><span className="week"><IconChevronLeft size={16} /><IconCalendar size={18} />This week · W52<IconChevronRight size={16} /></span><span className="views"><IconCalendar size={18} /><b><IconList size={18} />List</b></span></div>
        <div className="bar3">Tracked<i><b style={{ width: `${Math.min(100, ((r.saved + r.savedToday) / 1440) * 100)}%` }} /></i><span>{dur(r.saved + r.savedToday)}</span></div>
        <div className="cols">
          <div className="log">
            <div className="day"><h2>Today</h2><span>Wed, Dec 23</span><Button size="xs" variant="subtle" onClick={onToday}>Check today, {dur(planned(r.today))} planned</Button><b>{dur(r.savedToday)}</b></div>
            {late ? <ul><li className={late.running ? 'warn' : ''}><strong>{late.label}</strong><em><IconFolder size={14} />{CLIENT}</em><span>Since yesterday, {late.running ? 'still running' : `until ${clock(late.end)}`}</span><b>{dur(split(late).today)}</b></li></ul> : <p className="none">No time recorded.</p>}
            <div className="day"><h2>Yesterday</h2><span>Tue, Dec 22</span>
              {r.left ? <Button size="xs" onClick={onReview}>Check yesterday, {r.left} left</Button> : <><span className="pill ok"><IconCheck size={14} aria-hidden="true" />{r.clean ? 'No items to check' : 'Checked'}</span>{!r.clean && <Button size="xs" variant="subtle" onClick={onReview}>See what changed</Button>}</>}
              <b>{dur(r.saved)}</b></div>
            <ul>{[...r.list].reverse().map((e) => (
              <li key={e.id} className={e.running || e.disputed ? 'warn' : ''}><strong>{e.label}</strong><em><IconFolder size={14} />{CLIENT}</em><span>{clock(e.start)} – {e.disputed ? '?' : clock(Math.min(e.end, 1440))}</span><b>{e.disputed ? '?' : dur(split(e).yesterday)}</b></li>
            ))}</ul>
          </div>
          <aside className="goals" aria-label="Goals and tasks">
            <h2>Goals</h2><div className="ghost">Work 5 hours every day<small>Example</small></div>
            <h2>Tasks</h2><div className="task"><b>Homepage design</b><em><IconFolder size={14} />{CLIENT}</em></div><div className="ghost">Add a task</div>
          </aside>
        </div>
      </div>
    </div>
  )
}

export type Check = 'yesterday' | 'today'

export function Desktop({ r, now, open, setOpen, onPreview }: { r: ReviewState; now: number; open: Check | null; setOpen: (v: Check | null, wait?: number) => void; onPreview: () => void }) {
  const { state, dispatch, at } = r
  const n = state.notice.laptop
  const notice = n && <NoticeCard key={n.kind} notice={n} device="laptop" state={state} onUndo={() => r.act({ type: 'undo', by: 'laptop', at })} onRedo={() => r.act({ type: 'redo', by: 'laptop', at })} onDismiss={() => dispatch({ type: 'dismiss', device: 'laptop' })} />
  /** Check yesterday comes first, because it is about a problem. Check today follows, unless it was already seen. */
  const close = () => {
    if (open === 'yesterday' && !r.todaySeen) { r.reset(); setOpen(null); setOpen('today', 500); return }
    if (open === 'today') dispatch({ type: 'seen', by: 'laptop' })
    r.reset(); setOpen(null)
  }
  const ends = state.conflicts.timer && [state.conflicts.timer.laptop.end, state.conflicts.timer.phone.end].map((e) => (e === null ? 'removed' : e === 'running' ? 'still running' : when(e))).join(' or ')
  const fixed = settled(state)
  const call = r.list.find((e) => e.id === 'timer')
  const asksTimer = r.active === 'timer' && r.asking === 'question'
  return (
    <>
      <Tracker r={r} now={now} covered={!!open} onToday={() => setOpen('today')} onReview={() => { r.reset(); setOpen('yesterday') }} onStop={() => { setOpen('yesterday'); if (r.record.timer) r.go('timer') }} />
      {!open && notice && <div className="toast">{notice}</div>}
      {open === 'today' && (
        <div className="veil">
          <div className="modal small" role="dialog" aria-label="Check today" onKeyDown={(e) => e.key === 'Escape' && close()}>
            <div className="top"><div><h2 tabIndex={-1} data-question>Check today</h2><p>Wednesday, December 23 · {CLIENT}, ${RATE}/h</p></div><CloseButton size="lg" aria-label="Close" onClick={close} /></div>
            <div className="panel">{n && aboutToday(n) && notice}<TodayPlan r={r} /><Reminder r={r} onPreview={onPreview} /><Button size="md" className="finish" onClick={close}>Done</Button></div>
          </div>
        </div>
      )}
      {open === 'yesterday' && (
        <div className="veil">
          <div className="modal" role="dialog" aria-label="Check yesterday" onKeyDown={(e) => e.key === 'Escape' && close()}>
            <div className="top">
              <div><h2>{fixed ? 'Yesterday' : 'Check yesterday'}</h2><p>Tuesday, December 22 · {CLIENT}, ${RATE}/h</p></div>
              <div className="sum">
                {fixed ? <span className="pill ok"><IconCheck size={14} aria-hidden="true" />Checked</span> : <span className="pill">{r.left} to check</span>}
                <div><strong className={fixed ? '' : 'off'}>{dur(r.saved)}</strong><small>{money(r.saved)}</small></div>
                <CloseButton size="lg" aria-label={fixed ? 'Close' : 'Close and finish later'} onClick={close} />
              </div>
            </div>
            <div className="work">
              <Timeline now={now} center={asksTimer ? [TIMER_START, now] : r.active && CENTER[r.active]} dropped={asksTimer && !call?.running ? [call?.end ?? TIMER_START, now] : null} entries={r.list} active={r.active ? FOCUS[r.active] : null} preview={r.current ? ENTRIES[r.current.key] : []} disputedText={{ timer: `Ends ${ends}, not counted`, gap: 'Two answers, not counted' }}
                focus={r.day.gap?.kind === 'worked' || r.disputed.includes('gap') ? null : { ...GAP, text: r.day.gap?.kind === 'off' ? 'Not worked' : r.day.gap?.kind === 'unsure' ? 'Not sure, not counted' : 'Nothing recorded' }} />
              <div className="panel">{n && !aboutToday(n) && notice}<Review r={r} />{fixed && !r.editing && <Button size="md" className="finish" onClick={close}>Done</Button>}</div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
