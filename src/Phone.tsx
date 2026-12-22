import { useEffect, useState } from 'react'
import { Button, CloseButton } from '@mantine/core'
import { IconAntennaBars5, IconAntennaBarsOff, IconCloudCheck, IconCloudOff, IconPlayerStopFilled } from '@tabler/icons-react'
import { NoticeCard } from './Notice'
import { ENTRIES, Review, type ReviewState } from './Review'
import { clock, dur, GAP, split, TIMER_START, when, type Entry } from './model'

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
  const hole = r.day.gap?.kind === 'off' ? 'Not working' : r.day.gap?.kind === 'unsure' ? 'Left out, not sure' : 'Nothing recorded'
  return (
    <ul className="ph-list" aria-label={part === 'now' ? 'About this' : 'Entries'}>
      {shown.map((e) => {
        const id = idOf(e)
        const cls = [focus && (focus.includes(id) ? 'now' : 'away'), e !== 'hole' && (e.running || e.disputed) && 'warn', e === 'hole' && !r.day.gap && 'warn'].filter(Boolean).join(' ')
        return e === 'hole'
          ? <li key="hole" className={cls}><span><b>{hole}</b><small>{clock(GAP.from)} to {clock(GAP.to)}</small></span><span>{r.day.gap ? '0m' : '?'}</span></li>
          : <li key={id} className={cls}><span><b>{e.label}</b><small>{e.disputed ? 'Not counted until you choose' : e.running ? '16:30, still running' : `${clock(e.start)} to ${when(e.end)}`}</small></span><span>{e.disputed ? '?' : dur(e.end - e.start)}</span>{!e.disputed && <Days entry={e} />}</li>
      })}
    </ul>
  )
}

export function Phone({ r, now, greet }: { r: ReviewState; now: number; greet: boolean }) {
  const [open, setOpen] = useState(false)
  // Like the laptop: the app is seen first, then the check comes up over it.
  useEffect(() => { if (!greet) return; const t = setTimeout(() => setOpen(true), 1000); return () => clearTimeout(t) }, [greet])
  const { state, dispatch, at } = r
  const { online, pending } = state.phone
  const s = Math.floor((now - TIMER_START) * 60)
  const { running } = r
  const show = (v: boolean) => { r.reset(); setOpen(v) }
  const notice = state.notice.phone && <NoticeCard key={state.notice.phone.kind} notice={state.notice.phone} device="phone" state={state}
    onUndo={() => r.act({ type: 'undo', by: 'phone', at })} onRedo={() => r.act({ type: 'redo', by: 'phone', at })} onDismiss={() => dispatch({ type: 'dismiss', device: 'phone' })} />
  const offline = !online && <p className="ph-offline"><IconCloudOff size={16} aria-hidden="true" />{pending.length ? 'You’re offline. Your changes are saved here and will sync later.' : 'You’re offline. This may be out of date.'}</p>
  return (
    <section className="phone" aria-label="Phone">
      <div className="ph-status"><span>{clock(now)}</span>{online ? <IconAntennaBars5 size={18} aria-label="Signal" /> : <IconAntennaBarsOff size={18} aria-label="No signal" />}</div>
      <div className="ph-scroll" tabIndex={0} inert={open} aria-hidden={open}>
        {offline}
        {!open && notice}
            {running && (
              <div className="ph-card">
                <p>Client call, since 16:30 yesterday</p>
                <div className="ph-timer" role="timer">{Math.floor(s / 3600)}:{String(Math.floor(s / 60) % 60).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</div>
                <Button fullWidth size="md" variant="default" leftSection={<IconPlayerStopFilled size={16} />} onClick={() => { show(true); if (r.record.timer) r.go('timer') }}>End timer</Button>
              </div>
            )}
            <div className="ph-day"><h2>Yesterday</h2><strong>{dur(r.saved)}</strong></div>
            {r.left > 0 ? <Button size="md" onClick={() => show(true)}>Fix yesterday, {r.left} to check</Button> : <Button size="md" variant="default" onClick={() => show(true)}>See what changed</Button>}
            <DayList r={{ ...r, active: null }} />
            {online && !r.left && <p className="ph-foot ok"><IconCloudCheck size={16} aria-hidden="true" />Same as your laptop</p>}
      </div>
      {open && (
        <div className="ph-veil">
          <div className="ph-sheet" role="dialog" aria-label="Fix yesterday" onKeyDown={(e) => e.key === 'Escape' && show(false)}>
            <div className="ph-bar">
              <div><h2>{r.left ? 'Welcome back' : 'Yesterday'}</h2><p>{r.left ? `${r.left} to check from yesterday` : 'Tue, Dec 22'}</p></div>
              <strong className={r.left ? 'off' : ''}>{dur(r.saved)}</strong>
              <CloseButton size={44} aria-label={r.left ? 'Close and finish later' : 'Close'} onClick={() => show(false)} />
            </div>
            <div className="ph-scroll" tabIndex={0}>
              {offline}
              {notice}
              <Review r={r} onPreview={() => {}} before={<DayList r={r} part="now" />}><DayList r={r} part="away" /></Review>
              {!r.left && !r.editing && <Button size="md" className="finish" onClick={() => show(false)}>Done</Button>}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
