import { useEffect, useRef, useState } from 'react'
import { Button } from '@mantine/core'
import { IconAlertTriangleFilled, IconChevronDown, IconChevronLeft, IconChevronUp } from '@tabler/icons-react'
import { Ask, calendar, items, Review, Sync, waitingFor, type ReviewState } from './Review'
import { CONFLICT, TITLE } from './Question'
import { Timeline } from './Timeline'
import { Hello } from './Hello'
import { CLIENT, describe, dur, GAP, KEYS, MIDNIGHT, money, PLANNED, TIMER_START, type Key } from './model'
import { focusQuestion } from './focus'

/** Wide enough to hold every flagged item at once, the way a map opens on all its pins. */
const ALL: [number, number] = [12 * 60 + 50, 17 * 60 + 50]

export function problem(k: Key, conflict: boolean, now: number) {
  if (conflict) return { title: CONFLICT[k], text: { timer: 'Client call', overlap: 'Homepage layout, Homepage copy', gap: '14:30 to 16:30' }[k] }
  if (k === 'timer') return { title: TITLE.timer, text: `Client call, ${dur(now - TIMER_START)}` }
  if (k === 'gap') return { title: TITLE.gap, text: '14:30 to 16:30, 2h' }
  return { title: TITLE.overlap, text: '20m counted twice' }
}

/** Check yesterday on the phone. The calendar fills the page, and the item being checked sits in a sheet below it. */
export function YesterdayPage({ r, now, online, offline, notice, details, setDetails, onClose, hello, endHello }: { hello: boolean; endHello: () => void; r: ReviewState; now: number; online: boolean; offline: React.ReactNode; notice: React.ReactNode; details: boolean; setDetails: (v: boolean) => void; onClose: () => void }) {
  const [up, setUp] = useState(details)
  const [last, setLast] = useState<Key | null>(null)
  const { active } = r
  const waiting = waitingFor(r)
  const saved = last && r.record[last]?.by === 'phone' && !r.disputed.includes(last) ? last : null
  const asking = !!active && !details
  const zoomed = up && !!active && (asking || !!r.editing)
  const end = r.current?.key === 'timer' ? r.current.end : null
  const center: [number, number] = !zoomed ? ALL
    : active === 'gap' ? [GAP.from - 5, GAP.to + 5] : active === 'overlap' ? [13 * 60 + 35, 14 * 60 + 25]
    : typeof end === 'number' ? [Math.min(end, MIDNIGHT) - 75, Math.min(end + 45, MIDNIGHT)] : r.disputed.includes('timer') ? [16 * 60 + 15, 17 * 60 + 15] : [TIMER_START, MIDNIGHT]
  const open = (k: Key) => { setLast(null); r.pick(k); setDetails(false); setUp(true) }
  const fold = () => { r.pick(active); r.go(null); setDetails(false); setUp(false) }
  const next = () => { setLast(null); setUp(false); r.pick(waiting[(waiting.indexOf(active!) + 1) % waiting.length]) }
  const card = active && problem(active, r.disputed.includes(active) && !r.editing, now)
  const sheet = r.root
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    focusQuestion(sheet.current)
  }, [up, details, active])

  return (
    <section className={zoomed ? 'day-page zoomed' : 'day-page'} aria-label="Check yesterday" onKeyDown={(e) => { if (e.key === 'Escape') { if (up) fold(); else onClose() } }}>
      {hello && r.left > 0 && <Hello left={r.left} onDone={() => { endHello(); setTimeout(() => focusQuestion(sheet.current)) }} />}
      <header className="day-top">
        <button className="round" aria-label={r.left ? 'Close and finish later' : 'Close'} onClick={onClose}><IconChevronLeft size={22} /></button>
        <div><h2>{r.left ? 'Check yesterday' : 'Yesterday is checked'}</h2><p>{r.left > 0 && `${items(r.left)} · `}<strong key={dur(r.saved)} className="hours roll">{dur(r.saved)}</strong> recorded</p></div>
        {r.left > 0 && <Button className="day-skip" size="xs" variant="default" onClick={onClose}>Skip</Button>}
      </header>
      {offline}
      <div className="day-map">
        {!up && notice}
        <Timeline tabs {...calendar(r)} center={center} fill={zoomed ? 0.72 : 0.96} active={zoomed ? { timer: ['timer', 'p2'], overlap: ['a', 'b'], gap: ['gap', 'p1', 'p2'] }[active!] : null}
          flags={waiting.filter((k) => !zoomed || (k !== active || !r.adjusting) && active !== 'timer')} picked={active} onPick={open} settled={zoomed && active === 'timer' ? [] : r.settled} onChange={(k) => { setLast(null); setDetails(true); setUp(true); r.go(k) }} adjust={zoomed ? r.adjusting : null} onAdjust={r.adjust} pinLabel={(k) => problem(k, r.disputed.includes(k), now).title} />
      </div>
      <div className={up ? 'day-sheet up' : 'day-sheet'} ref={sheet} role={up ? 'dialog' : undefined} aria-label={up ? (details ? 'Changes' : card?.title) : undefined}>
        <div className="day-grip">
        {details ? <h2 tabIndex={-1} data-question>Changes</h2> : <div className="steps-bar" role="img" aria-label={`${KEYS.length - r.left} of ${KEYS.length} checked`}>{KEYS.map((k) => <i key={k} className={!waiting.includes(k) ? 'past' : k === active ? 'here' : ''} />)}</div>}
        {up && <button className="fold" aria-label="Back to the calendar" onClick={fold}><IconChevronDown size={22} /></button>}
        </div>
        {!up && saved && <div className="saved"><p role="status">Saved. {describe(saved, r.record).after}.</p><Button variant="default" size="xs" onClick={() => { setLast(null); r.clear(saved) }}>Undo</Button></div>}
        {details ? <div className="ph-scroll"><Review r={r} /></div>
          : up && asking ? <div className="ph-scroll" key={active}><Ask r={r} onSave={(k) => { setLast(k); setUp(false) }} onLater={waiting.length > 1 ? next : undefined} /></div>
          : card ? (
            <button className="peek" data-question aria-expanded={false} onClick={() => open(active!)}>
              <IconAlertTriangleFilled size={22} aria-hidden="true" /><span><b>{card.title}</b><small>{card.text}</small></span><IconChevronUp size={20} aria-hidden="true" />
            </button>
          ) : (
            <div className="result">
              <div className="big" tabIndex={-1} data-question>{dur(r.saved)}<span>Recorded yesterday, {dur(PLANNED)} planned</span><span>{money(r.saved)} for {CLIENT}</span></div>
              <Sync on={online} here={online} />
              <div className="two"><Button size="md" variant="default" onClick={() => { setLast(null); setDetails(true); setUp(true) }}>View changes</Button><Button size="md" onClick={onClose}>Done</Button></div>
            </div>
          )}
      </div>
    </section>
  )
}
