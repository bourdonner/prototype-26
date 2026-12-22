import { useEffect, useRef, useState } from 'react'
import { Button } from '@mantine/core'
import { Ask, items, Sync, type ReviewState } from './Review'
import { CLIENT, describe, dur, KEYS, money, PLANNED, type Key } from './model'

/** Check yesterday on the phone: one flagged item at a time, then the result. */
export function Steps({ r, online, entry, list, onDetails, onEnd }: { r: ReviewState; online: boolean; entry: React.ReactNode; list: React.ReactNode; onDetails: () => void; onEnd: () => void }) {
  const [last, setLast] = useState<Key | null>(null)
  const question = r.asking !== 'done'
  const waiting = r.left - r.skipped.filter((k) => r.open.includes(k) || r.disputed.includes(k)).length
  const count = KEYS.length
  const at = question ? count - Math.max(1, waiting) : count - 1
  const saved = last && r.record[last]?.by === 'phone' && !r.disputed.includes(last) ? last : null
  const id = question ? `${r.asking}-${r.active}` : 'result'
  const box = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  useEffect(() => {
    box.current?.closest('.ph-scroll')?.scrollTo({ top: 0 })
    if (first.current) { first.current = false; return }
    if (!question) box.current?.querySelector<HTMLElement>('[data-question]')?.focus()
  }, [id, question])

  return (
    <div className="steps" ref={r.root}>
      <div className="steps-bar" role="img" aria-label={`Step ${at + 1} of ${count}`}>{Array.from({ length: count }, (_, i) => <i key={i} className={i <= at ? 'past' : ''} />)}</div>
      {(question || saved) && <div className="ph-sum">
        <div>{question && <strong>{dur(r.saved)}</strong>}<p role="status">{saved ? `Saved. ${describe(saved, r.record).after}.` : `Recorded yesterday. ${items(r.left)} to check.`}</p></div>
        {saved && <Button variant="default" size="xs" onClick={() => { setLast(null); r.clear(saved) }}>Undo</Button>}
      </div>}
      <div className="step-now" key={id} ref={box}>
        {question ? <>{entry}<Ask r={r} onSave={setLast} onLater={() => { setLast(null); r.skip(r.active!) }} /></> : (
          <div className="info">
            <h2 tabIndex={-1} data-question>{r.left ? `${items(r.left)} left to check` : 'Yesterday is checked'}</h2>
            <div className="big">{dur(r.saved)}<span>Recorded yesterday, {dur(PLANNED)} planned</span><span>{money(r.saved)} for {CLIENT}</span></div>
            <Sync on={online} here={online} />
            {list}
            <div className="actions two"><Button size="md" variant="default" onClick={() => { setLast(null); if (r.left) r.reset(); else onDetails() }}>{r.left ? 'Check now' : 'View changes'}</Button><Button size="md" fullWidth onClick={onEnd}>Done</Button></div>
          </div>
        )}
      </div>
    </div>
  )
}
