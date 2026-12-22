import { useEffect, useRef } from 'react'
import { items } from './Review'

const WORDS = 'You have changes to make to yesterday’s work'.split(' ')
const STAY = 2000

/** The first thing Check yesterday says, before it opens in full. A click, a tap or Enter goes straight on. */
export function Hello({ left, onDone }: { left: number; onDone: () => void }) {
  const root = useRef<HTMLButtonElement>(null), done = useRef(onDone)
  useEffect(() => { done.current = onDone })
  useEffect(() => {
    // Takes the focus only when nobody is using it, for example on the other screen.
    const at = document.activeElement
    if (!at || at === document.body) root.current?.focus({ preventScroll: true })
    const t = setTimeout(() => done.current(), STAY)
    return () => clearTimeout(t)
  }, [])
  return (
    <button className="hello" ref={root} onClick={onDone}>
      <b>{WORDS.map((w, i) => <span key={i} style={{ animationDelay: `${120 + i * 55}ms` }}>{w} </span>)}</b>
      <small style={{ animationDelay: `${220 + WORDS.length * 55}ms` }}>{items(left)} to check</small>
    </button>
  )
}
