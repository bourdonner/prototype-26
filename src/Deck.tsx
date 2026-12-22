import { useEffect, useRef, useState } from 'react'
import { Button } from '@mantine/core'
import { IconArrowRight } from '@tabler/icons-react'
import { Ask, items, Sync, TodayPlan, type ReviewState } from './Review'
import { CLIENT, describe, dur, KEYS, money, PLANNED, type Key } from './model'

const FAR = 90

/** One thing at a time, as cards. Right always settles the card and left always leaves it for later, so a swipe never picks an answer. */
export function Deck({ r, online, entry, list, onDetails, onEnd }: { r: ReviewState; online: boolean; entry: React.ReactNode; list: React.ReactNode; onDetails: () => void; onEnd: () => void }) {
  const [seen, setSeen] = useState(0)
  const [last, setLast] = useState<Key | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const drag = useRef({ x: 0, y: 0, on: false, moved: false, id: -1 })
  const question = r.asking !== 'done'
  const waiting = r.left - r.skipped.filter((k) => r.open.includes(k) || r.disputed.includes(k)).length
  const count = (r.clean ? 0 : KEYS.length) + 2
  const at = Math.min(count - 1, r.clean ? seen : question ? KEYS.length - Math.max(1, waiting) : KEYS.length + seen)
  const saved = last && r.record[last]?.by === 'phone' && !r.disputed.includes(last) ? last : null

  /** The card that leaves is only a picture. The record has already changed, so nothing waits for the animation. */
  const fly = (side: 1 | -1) => {
    const el = card.current
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = el.getBoundingClientRect(), home = el.closest('.ph-sheet')!, from = home.getBoundingClientRect()
    const ghost = el.cloneNode(true) as HTMLElement
    ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); ghost.classList.add('gone')
    Object.assign(ghost.style, { left: `${box.left - from.left}px`, top: `${el.parentElement!.offsetTop + home.querySelector<HTMLElement>('.ph-bar')!.offsetHeight - el.closest('.ph-scroll')!.scrollTop}px`, width: `${el.offsetWidth}px`, transform: 'none' })
    home.append(ghost)
    const start = el.style.transform || 'none'
    ghost.animate([{ transform: start }, { transform: `translateX(${side * 420}px) rotate(${side * 14}deg)`, opacity: 0.6 }], { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' }).onfinish = () => ghost.remove()
  }
  const settle = () => { const el = card.current; if (el) { el.style.transform = ''; el.style.setProperty('--pull', '0'); el.classList.remove('held') } }
  const next = (side: 1 | -1 = 1) => { fly(side); setLast(null); if (seen) onEnd(); else setSeen(1) }
  const later = () => { fly(-1); setLast(null); r.skip(r.active!) }
  const swipe = (side: 1 | -1) => {
    if (!question) next(side)
    else if (side === 1) card.current!.querySelector('form')!.requestSubmit()
    else if (!r.editing) later()
    settle()
  }
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } card.current?.querySelector<HTMLElement>('[data-question]')?.focus() }, [seen])
  const id = question ? `${r.asking}-${r.active}` : seen ? 'today' : 'yesterday'

  useEffect(() => { card.current?.closest('.ph-scroll')?.scrollTo({ top: 0 }) }, [id])

  return (
    <div className="deck" ref={r.root}>
      <div className="deck-steps" role="img" aria-label={`Card ${at + 1} of ${count}`}>{Array.from({ length: count }, (_, i) => <i key={i} className={i < at ? 'past' : i === at ? 'here' : ''} />)}</div>
      {(question || saved) && <div className="ph-sum">
        <div>{question && <strong>{dur(r.saved)}</strong>}<p role="status">{saved ? `Saved. ${describe(saved, r.record).after}.` : `Recorded yesterday. ${items(r.left)} to check.`}</p></div>
        {saved && <Button variant="default" size="xs" onClick={() => { setLast(null); setSeen(0); r.clear(saved) }}>Undo</Button>}
      </div>}
      <div className={`stack left-${Math.min(2, count - 1 - at)}`}>
      <div className={at ? 'card' : 'card hint'} key={id} ref={card}
        onPointerDown={(e) => { if (e.button || (e.target as Element).closest('.wheel, input')) return; drag.current = { x: e.clientX, y: e.clientY, on: false, moved: false, id: e.pointerId } }}
        onPointerMove={(e) => {
          const d = drag.current
          if (d.id !== e.pointerId) return
          const dx = e.clientX - d.x
          if (!d.on) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return; d.on = d.moved = true; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.classList.add('held') }
          e.currentTarget.style.transform = `translateX(${dx}px) rotate(${dx / 28}deg)`
          e.currentTarget.style.setProperty('--pull', String(Math.max(-1, Math.min(1, dx / FAR))))
        }}
        onPointerUp={(e) => { const d = drag.current; if (d.id !== e.pointerId) return; d.id = -1; if (!d.on) return; const dx = e.clientX - d.x; if (Math.abs(dx) > FAR) swipe(dx > 0 ? 1 : -1); else settle() }}
        onPointerCancel={() => { drag.current.id = -1; settle() }}
        onClickCapture={(e) => { if (drag.current.moved) { e.stopPropagation(); e.preventDefault(); drag.current.moved = false } }}>
        <b className="stamp yes" aria-hidden="true">{question ? 'Save' : seen ? 'Done' : 'Next'}</b><b className="stamp no" aria-hidden="true">{question ? 'Later' : seen ? 'Done' : 'Next'}</b>
        {question ? <>{entry}<Ask r={r} onSave={(k) => { fly(1); setLast(k) }} onLater={later} /></> : seen === 0 ? (
          <div className="info">
            <h2 tabIndex={-1} data-question>{r.clean ? 'No items to check' : r.left ? `${items(r.left)} left to check` : 'Yesterday is checked'}</h2>
            <div className="big">{dur(r.saved)}<span>Recorded yesterday, {dur(PLANNED)} planned</span><span>{money(r.saved)} for {CLIENT}</span></div>
            <Sync on={online} here={online} />
            {list}
            <div className={r.clean ? 'actions' : 'actions two'}>{!r.clean && <Button size="md" variant="default" onClick={() => { setLast(null); if (r.left) r.reset(); else onDetails() }}>{r.left ? 'Check now' : 'View changes'}</Button>}<Button size="md" fullWidth rightSection={<IconArrowRight size={18} />} onClick={() => next()}>Next</Button></div>
          </div>
        ) : (
          <div className="info"><TodayPlan r={r} /><div className="actions"><Button size="md" fullWidth onClick={() => next()}>Done</Button></div></div>
        )}
      </div>
      </div>
    </div>
  )
}
