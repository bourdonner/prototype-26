import { useEffect, useRef, useState } from 'react'
import { Button } from '@mantine/core'
import { IconArrowsHorizontal, IconChevronLeft, IconChevronRight, IconSparkles, IconX } from '@tabler/icons-react'
import { Toast } from './Toast'
import { alerts, Ask, calendar, ConflictAlert, OfflineNote, Review, waitingFor, type ReviewState } from './Review'
import { Checked } from './Checked'
import { Hello } from './Hello'
import { handles, withLive, type Live } from './Adjust'
import { Total } from './Total'
import { Form, Nothing, Speak, TodayHello, useToday, type TodayPhase } from './Today'
import { CLIENT, clock, dur, fit, GAP, KEYS, MIDNIGHT, money, planned, when, type Key } from './model'
import { focusQuestion } from './focus'

// The two checks on the phone: one thing at a time. The same record, questions and rules as the laptop, with less on each screen.

const ROOM: Record<Key, [number, number]> = { overlap: [13 * 60, 14 * 60 + 30], gap: [14 * 60, 17 * 60], timer: [16 * 60, MIDNIGHT] }

/** The part of the day the question is about, and nothing else. It follows the answer before it is saved. */
function Strip({ r, k }: { r: ReviewState; k: Key }) {
  const [from, to] = ROOM[k], at = (m: number) => ((Math.max(from, Math.min(to, m)) - from) / (to - from)) * 100
  const bar = (a: number, b: number) => ({ left: `${at(a)}%`, width: `${at(b) - at(a)}%` })
  /** The time being dragged with the finger. The form gets it when it is released. */
  const [live, setLive] = useState<Live>(null), list = live ? withLive(r.list, live).map((e) => ({ ...e, disputed: false })) : r.list
  const of = (id: string) => list.find((e) => e.id === id)
  const ids = k === 'overlap' ? ['a', 'b'] : k === 'gap' ? ['gap'] : ['timer']
  /** Two devices disagree and nothing is chosen yet. */
  const open = !r.current && !live && r.disputed.includes(k), both = (calendar(r).disputedText as Partial<Record<Key, string>>)[k]?.replace(/^Ends |, not counted$/g, '') ?? 'Two answers'
  const a = of('a'), b = of('b'), twice = k === 'overlap' && a && b && a.end > b.start ? [b.start, a.end] : null
  // Only the overlap can be answered here with a finger, for now.
  const grip = k === 'overlap' && a && b ? handles(k, r.list).find((h) => h.edge === 'switch') : undefined
  const drag = useRef<{ x: number; at: number; perPx: number } | null>(null), sure = !!live || !!grip?.set
  const now = live?.at ?? grip?.at ?? 0, cut = grip && sure && <s style={{ left: `${at(now)}%` }} />
  const commit = (m: number) => r.adjust({ key: 'overlap', switchAt: m })
  const snap = (m: number) => fit(Math.round(m / 5) * 5, Math.max(grip!.min, from), Math.min(grip!.max, to))
  const touch = grip && {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button) return
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { x: e.clientX, at: grip.at, perPx: (to - from) / e.currentTarget.querySelector('.strip-row > div')!.getBoundingClientRect().width }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag.current
      if (d && (live || Math.abs(e.clientX - d.x) >= 4)) setLive({ edge: 'switch', at: snap(d.at + (e.clientX - d.x) * d.perPx) })
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag.current; drag.current = null
      if (live) { commit(live.at); setLive(null); return }
      // A tap on a bar takes that time.
      const hit = d && [...e.currentTarget.querySelectorAll('.strip-row > div')].map((el) => el.getBoundingClientRect()).find((q) => e.clientY >= q.top && e.clientY <= q.bottom && e.clientX >= q.left && e.clientX <= q.right)
      if (hit) commit(snap(from + ((e.clientX - hit.left) / hit.width) * (to - from)))
    },
    onPointerCancel: () => { drag.current = null; setLive(null) },
  }
  return (
    <div className={`strip${grip ? ' touch' : ''}${live ? ' live' : ''}`} {...touch}>
      <div className="strip-in" aria-hidden="true">
      {ids.map((id) => {
        const e = of(id), none = k === 'gap' ? r.day.gap?.kind === 'off' ? 'Not worked' : r.day.gap?.kind === 'unsure' ? 'Not sure' : 'Nothing recorded' : 'Removed'
        return <div key={id} className="strip-row"><p><b>{e ? e.label : none}</b><span>{open && k !== 'overlap' ? both : e ? e.running ? `${clock(e.start)}, still running` : `${clock(e.start)} to ${when(e.end)}` : k === 'gap' ? `${clock(GAP.from)} to ${clock(GAP.to)}` : ''}</span></p>
          <div>{k === 'gap' && r.day.gap?.kind !== 'off' && <i className="hollow" style={bar(GAP.from, GAP.to)} />}{open && e && <i className="hollow" style={bar(e.start, e.end)} />}{e && !e.disputed && <i className={`${e.running ? 'open' : ''}${r.current || live ? ' draft' : ''}`} style={bar(e.start, e.end)} />}{twice && <i className="twice" style={bar(twice[0], twice[1])} />}{cut}</div></div>
      })}
      </div>
      {grip && <div className={sure ? 'strip-grip' : 'strip-grip unset'}>
        <div role="slider" tabIndex={0} aria-label={grip.label} aria-valuemin={grip.min} aria-valuemax={grip.max} aria-valuenow={now} aria-valuetext={sure ? clock(now) : 'Not set'} style={{ left: `${at(now)}%` }}
          onKeyDown={(e) => { const m = { ArrowRight: now + 1, ArrowUp: now + 1, ArrowLeft: now - 1, ArrowDown: now - 1, PageUp: now + 15, PageDown: now - 15, Home: grip.min, End: grip.max }[e.key]; if (m !== undefined) { e.preventDefault(); commit(fit(m, grip.min, grip.max)) } }}>
          <span><IconArrowsHorizontal size={18} aria-hidden="true" />{sure && clock(now)}</span>
        </div>
      </div>}
      <p className="strip-ends" aria-hidden="true"><span>{clock(from)}</span>{twice && <b>20m counted twice</b>}<span>{clock(to)}</span></p>
    </div>
  )
}

type Page = { r: ReviewState; online: boolean; offline: React.ReactNode; onClose: () => void }

/** Check yesterday: the part of the day in question on top, its answers below. */
export function YesterdayPage({ r, online, offline, details, onClose, hello, endHello }: Page & { details: boolean; hello: boolean; endHello: () => void }) {
  const { active } = r, waiting = waitingFor(r), done = !active && !details
  // The last answer saved here can be taken back on its own.
  const [last, setLast] = useState<Key | null>(null), saved = last && r.record[last]?.by === 'phone' && !r.disputed.includes(last) ? last : null
  const next = () => { setLast(null); r.pick(waiting[(waiting.indexOf(active!) + 1) % waiting.length]) }
  useEffect(() => { if (done || details) focusQuestion(r.root.current) }, [done])
  return (
    <section className="day-page" aria-label="Check yesterday" ref={r.root} onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
      {hello && r.left > 0 && <Hello text="Yesterday’s work needs a review" note={<em className="pill">{alerts(r.left)}</em>} turn="yesterday" onDone={() => { endHello(); setTimeout(() => focusQuestion(r.root.current)) }} />}
      {done && <Checked r={r} onDone={onClose} />}
      {done && !online && <OfflineNote here={false} />}
      <header className="s-top" inert={done}>
        <button className="s-x" aria-label={r.left ? 'Close and finish later' : 'Close'} onClick={onClose}><IconX size={24} /></button>
        {!details && <div className="steps-bar" role="img" aria-label={`${KEYS.length - r.left} of ${KEYS.length} checked`}>{KEYS.map((k) => <i key={k} className={!waiting.includes(k) ? 'past' : k === active ? 'here' : ''} />)}</div>}
        <Total value={dur(r.next)} className="hours" />
      </header>
      {offline}
      <div className="ph-scroll s-body" inert={done} tabIndex={-1}>
        {r.asking === 'conflict' && <ConflictAlert k={r.active} titled />}
        {details && !active && <h2 tabIndex={-1} data-question>Changes</h2>}
        {active && r.asking !== 'conflict' && <Strip r={r} k={active} />}
        {details ? <Review r={r} /> : active && <div key={active} className="s-ask"><Ask r={r} onSave={setLast} onLater={waiting.length > 1 ? next : undefined} /></div>}
      </div>
      {!done && !details && saved && !r.current && <Toast key={saved} onUndo={() => { setLast(null); r.clear(saved) }} onEnd={() => setLast(null)} />}
    </section>
  )
}

/** The block of the suggestion, alone. It follows the answer, like the one of Check yesterday. */
function SplitStrip({ t }: { t: ReturnType<typeof useToday> }) {
  const b = t.block!, from = b.start, to = b.end, parts = t.choice && t.choice !== 'one' ? t.draft().filter((p) => p.id === b.id || p.id === `${b.id}-2`) : [b]
  return (
    <div className="strip" aria-hidden="true">
      {parts.map((p) => <div key={p.id} className="strip-row"><p><b>{p.label}</b><span>{clock(p.start)} to {clock(p.end)}</span></p><div><i className={t.choice ? 'draft' : ''} style={{ left: `${((p.start - from) / (to - from)) * 100}%`, width: `${((p.end - p.start) / (to - from)) * 100}%` }} /></div></div>)}
      <p className="strip-ends"><span>{clock(from)}</span><span>{clock(to)}</span></p>
    </div>
  )
}

/** Check today: the plan as a list. A task opens on its own page. */
export function TodayPage({ r, offline, onClose }: Omit<Page, 'online'>) {
  const t = useToday(r, false)
  const [phase, setPhase] = useState<TodayPhase>('work'), still = phase !== 'work'
  const draft = [...t.draft()].sort((a, b) => a.start - b.start), sum = planned(draft)
  useEffect(() => { if (t.block) focusQuestion(r.root.current) }, [t.block?.id])
  return (
    <section className="day-page" role="dialog" aria-label="Check today" ref={r.root} onKeyDown={(e) => { if (e.key === 'Escape') { if (t.block) t.pick(null); else onClose() } }}>
      <TodayHello r={r} phase={phase} onClose={onClose} />
      <header className="s-top" inert={still}>
        {t.block ? <button className="s-x" aria-label="Back to today" onClick={() => t.pick(null)}><IconChevronLeft size={24} /></button> : <button className="s-x" aria-label="Close" onClick={onClose}><IconX size={24} /></button>}
        {t.block && <Total value={dur(sum)} className="hours" />}
      </header>
      {offline}
      <div className="ph-scroll s-body" inert={still} tabIndex={-1}>
        {t.block ? <>{t.mode === 'split' && <SplitStrip t={t} />}<div className="s-ask"><Form key={t.block.id} t={t} /></div></> : <>
          <div className="s-title"><h2 tabIndex={-1} data-question>Today</h2><p>{dur(sum)} planned, {money(sum)} for {CLIENT}</p></div>
          <Nothing t={t} />
          <ul className="agenda" aria-label="Planned today">{draft.map((b) => {
            const saved = t.plan.some((p) => p.id === b.id && p.start === b.start && p.end === b.end)
            const tip = t.hint?.id === b.id && !t.proposal
            return <li key={b.id} className={tip ? 'suggested' : undefined}><button className={saved ? '' : 'preview'} disabled={!!t.proposal || !r.linked} onClick={() => t.pick(b.id)}><time>{clock(b.start)}</time><span><b>{b.label}</b><small>until {clock(b.end)}</small></span><em>{dur(b.end - b.start)}</em>{tip && <span className="tip"><i aria-hidden="true"><IconSparkles size={20} /></i><span><small>AI suggestion</small><b>2 tasks planned in one block</b></span><IconChevronRight size={20} aria-hidden="true" /></span>}</button></li>
          })}</ul>
        </>}
      </div>
      {!still && !t.block && !t.chat && t.undo && <Toast key={JSON.stringify(t.plan)} text="Plan updated" onUndo={t.undo} onEnd={t.forget} />}
      {!still && <Speak t={t} hidden={!!t.block} />}
      {!t.block && !t.chat && <div className="s-foot" inert={still}><Button size="md" fullWidth onClick={() => (t.plan.length ? setPhase('planned') : onClose())}>Done</Button></div>}
    </section>
  )
}
