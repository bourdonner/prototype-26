import { useEffect, useRef } from 'react'
import { Sky } from './Sky'

const STAY = 5000

/** One sentence before a check opens in full, or after the plan is done. A click, a tap or Enter goes straight on. */
export function Hello({ text, note, turn, done: checked, float, onDone }: { float?: boolean; text: string; note: React.ReactNode; turn: React.ComponentProps<typeof Sky>['turn']; done?: boolean; onDone: () => void }) {
  const root = useRef<HTMLButtonElement>(null), done = useRef(onDone), words = text.split(' ')
  useEffect(() => { done.current = onDone })
  useEffect(() => {
    // Never takes the focus from the other screen.
    const side = (n?: Element | null) => n?.closest('.laptop, .phone'), at = side(document.activeElement)
    if (!at || at === side(root.current)) root.current?.focus({ preventScroll: true })
    const t = setTimeout(() => done.current(), STAY)
    return () => clearTimeout(t)
  }, [])
  return (
    <button className={float ? 'hello float' : 'hello'} ref={root} onClick={onDone}>
      <div className="scene">
      <Sky turn={turn} done={checked} />
      <div className="say">
      <b>{words.map((w, i) => <span key={i} style={{ animationDelay: `${500 + i * 110}ms` }}>{w} </span>)}</b>
      <small style={{ animationDelay: `${800 + words.length * 110}ms` }}>{note}</small>
      </div></div>
    </button>
  )
}
