import { useEffect, useState } from 'react'
import { Button } from '@mantine/core'
import { IconCheck, IconChevronDown, IconChevronLeft, IconChevronRight, IconClockFilled, IconPlayerStopFilled, IconSettings, IconSparkles, IconX } from '@tabler/icons-react'
import { alerts, Ask, Review, waitingFor, type ReviewState } from './Review'
import { Checked } from './Checked'
import { Hello } from './Hello'
import { Total } from './Total'
import { Form, Nothing, Speak, TodayHello, Undo, useToday, type TodayPhase } from './Today'
import { CLIENT, clock, dur, GAP, KEYS, MIDNIGHT, money, planned, when, type Key } from './model'
import { focusQuestion } from './focus'

// Layout B of the phone: one thing at a time. The same record, questions and rules as layout A, with less on each screen.

const ROOM: Record<Key, [number, number]> = { overlap: [13 * 60, 14 * 60 + 30], gap: [14 * 60, 17 * 60], timer: [16 * 60, MIDNIGHT] }

/** The part of the day the question is about, and nothing else. It follows the answer before it is saved. */
function Strip({ r, k }: { r: ReviewState; k: Key }) {
  const [from, to] = ROOM[k], at = (m: number) => ((Math.max(from, Math.min(to, m)) - from) / (to - from)) * 100
  const bar = (a: number, b: number) => ({ left: `${at(a)}%`, width: `${at(b) - at(a)}%` })
  const of = (id: string) => r.list.find((e) => e.id === id)
  const ids = k === 'overlap' ? ['a', 'b'] : k === 'gap' ? ['gap'] : ['timer']
  const a = of('a'), b = of('b'), twice = k === 'overlap' && a && b && a.end > b.start ? [b.start, a.end] : null
  return (
    <div className="strip" aria-hidden="true">
      {ids.map((id) => {
        const e = of(id), none = k === 'gap' ? r.day.gap?.kind === 'off' ? 'Not worked' : r.day.gap?.kind === 'unsure' ? 'Not sure' : 'Nothing recorded' : 'Removed'
        return <div key={id} className="strip-row"><p><b>{e ? e.label : none}</b><span>{e ? e.running ? `${clock(e.start)}, still running` : `${clock(e.start)} to ${when(e.end)}` : k === 'gap' ? `${clock(GAP.from)} to ${clock(GAP.to)}` : ''}</span></p>
          <div>{k === 'gap' && <i className="hollow" style={bar(GAP.from, GAP.to)} />}{e && <i className={`${e.running ? 'open' : ''}${r.current ? ' draft' : ''}`} style={bar(e.start, e.end)} />}{twice && <i className="twice" style={bar(twice[0], twice[1])} />}</div></div>
      })}
      <p className="strip-ends"><span>{clock(from)}</span>{twice && <b>20m counted twice</b>}<span>{clock(to)}</span></p>
    </div>
  )
}

type Page = { r: ReviewState; online: boolean; offline: React.ReactNode; notice: React.ReactNode; onClose: () => void }

export function YesterdaySimple({ r, online, offline, notice, details, onClose, hello, endHello }: Page & { details: boolean; hello: boolean; endHello: () => void }) {
  const { active } = r, waiting = waitingFor(r), done = !active && !details
  const next = () => r.pick(waiting[(waiting.indexOf(active!) + 1) % waiting.length])
  useEffect(() => { if (done) focusQuestion(r.root.current) }, [done])
  return (
    <section className="day-page simple" aria-label="Check yesterday" ref={r.root} onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
      {hello && r.left > 0 && <Hello text="Yesterday’s work needs a review" note={<em className="pill">{alerts(r.left)}</em>} turn="yesterday" onDone={() => { endHello(); setTimeout(() => focusQuestion(r.root.current)) }} />}
      {done && <Checked r={r} online={online} linked={online} notice={notice} onDone={onClose} />}
      <header className="s-top" inert={done}>
        <button className="s-x" aria-label={r.left ? 'Close and finish later' : 'Close'} onClick={onClose}><IconX size={24} /></button>
        {!details && <div className="steps-bar" role="img" aria-label={`${KEYS.length - r.left} of ${KEYS.length} checked`}>{KEYS.map((k) => <i key={k} className={!waiting.includes(k) ? 'past' : k === active ? 'here' : ''} />)}</div>}
        <Total value={dur(r.next)} className="hours" />
      </header>
      {offline}
      <div className="ph-scroll s-body" inert={done} tabIndex={-1}>
        {!done && notice}
        {active && <Strip r={r} k={active} />}
        {details ? <Review r={r} /> : active && <div key={active} className="s-ask"><Ask r={r} onLater={waiting.length > 1 ? next : undefined} /></div>}
      </div>
    </section>
  )
}

export function TodaySimple({ r, offline, notice, onClose }: Omit<Page, 'online'>) {
  const t = useToday(r, false)
  const [phase, setPhase] = useState<TodayPhase>('work'), still = phase !== 'work'
  const draft = [...t.draft()].sort((a, b) => a.start - b.start), sum = planned(draft)
  useEffect(() => { if (t.block) focusQuestion(r.root.current) }, [t.block?.id])
  return (
    <section className="day-page simple" role="dialog" aria-label="Check today" ref={r.root} onKeyDown={(e) => { if (e.key === 'Escape') { if (t.block) t.pick(null); else onClose() } }}>
      <TodayHello r={r} phase={phase} onClose={onClose} />
      <header className="s-top" inert={still}>
        {t.block ? <button className="s-x" aria-label="Back to today" onClick={() => t.pick(null)}><IconChevronLeft size={24} /></button> : <button className="s-x" aria-label="Close" onClick={onClose}><IconX size={24} /></button>}
        {t.block && <Total value={dur(sum)} className="hours" />}
      </header>
      {offline}
      <div className="ph-scroll s-body" inert={still} tabIndex={-1}>
        {t.block ? <Form key={t.block.id} t={t} /> : <>
          {notice}
          <div className="s-title"><h2 tabIndex={-1} data-question>Today</h2><p>{dur(sum)} planned, {money(sum)} for {CLIENT}</p></div>
          <Undo t={t} /><Nothing t={t} />
          <ul className="agenda" aria-label="Planned today">{draft.map((b) => {
            const saved = t.plan.some((p) => p.id === b.id && p.start === b.start && p.end === b.end)
            return <li key={b.id}><button className={saved ? '' : 'preview'} disabled={!!t.proposal || !r.linked} onClick={() => t.pick(b.id)}><time>{clock(b.start)}</time><span><b>{b.label}</b>{t.hint?.id === b.id && !t.proposal ? <small className="tip"><IconSparkles size={15} aria-hidden="true" />2 tasks in one block</small> : <small>until {clock(b.end)}</small>}</span><em>{dur(b.end - b.start)}</em></button></li>
          })}</ul>
        </>}
      </div>
      {!still && <Speak t={t} hidden={!!t.block} />}
      {!t.block && !t.chat && <div className="s-foot" inert={still}><Button size="md" fullWidth onClick={() => (t.plan.length ? setPhase('planned') : onClose())}>Done</Button></div>}
    </section>
  )
}

/** Home: what needs an answer first, then one line for each other thing. */
export function HomeSimple({ r, offline, notice, timer, onYesterday, onToday }: { r: ReviewState; offline: React.ReactNode; notice: React.ReactNode; timer: { name: string; time: string; onEnd: () => void } | null; onYesterday: (all: boolean) => void; onToday: () => void }) {
  return (
    <>
      <div className="s-home"><b>My workspace <IconChevronDown size={16} aria-hidden="true" /></b><IconSettings size={24} aria-hidden="true" /></div>
      <div className="ph-scroll s-body" tabIndex={0}>
        {offline}{notice}
        {r.left > 0 && <div className="s-hero"><h2>Yesterday</h2><strong>{dur(r.saved)}</strong><p>{alerts(r.left)}</p><Button fullWidth size="lg" onClick={() => onYesterday(false)}>Check yesterday</Button></div>}
        <ul className="s-rows">
          {timer && <li><i><IconClockFilled size={20} aria-hidden="true" /></i><span><b>{timer.name}</b><small role="timer">{timer.time}</small></span><button className="s-stop" aria-label="End timer" onClick={timer.onEnd}><IconPlayerStopFilled size={18} /></button></li>}
          <li><button onClick={onToday}><span><b>Today</b><small>{r.today.length ? `${dur(planned(r.today))} planned` : 'Nothing planned'}</small></span><IconChevronRight size={20} aria-hidden="true" /></button></li>
          {!r.left && <li><button disabled={r.clean} onClick={() => onYesterday(true)}><span><b>Yesterday</b><small>{dur(r.saved)} recorded</small></span><IconCheck size={20} className="s-ok" aria-hidden="true" /></button></li>}
        </ul>
      </div>
    </>
  )
}
