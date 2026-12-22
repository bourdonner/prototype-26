import { useEffect, useRef, useState } from 'react'
import { Button, CloseButton, Group } from '@mantine/core'
import { IconCheck, IconClockFilled } from '@tabler/icons-react'
import { clock, dur, MIDNIGHT as DAY, OVER, type Action, type Device, type Nudge } from './model'
import { TimeWheel } from './Wheel'

/** The time while a planned task runs over. It goes fast up to the planned end and past it, then follows the real clock. */
export function useOverrun(nudge: Nudge | null, dispatch: (a: Action) => void) {
  const [at, setAt] = useState(0)
  const began = useRef(0), soon = nudge?.status === 'soon', answered = nudge && !nudge.quiet && (nudge.status === 'still' || nudge.status === 'ended')
  useEffect(() => {
    if (!nudge) return
    const late = nudge.block.end + OVER
    if (!soon) { const t = setInterval(() => setAt(late + (Date.now() - began.current) / 60000), 1000); return () => clearInterval(t) }
    const ask = () => { began.current = Date.now(); setAt(late); dispatch({ type: 'nudge', status: 'ask' }) }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { ask(); return }
    let min = nudge.block.end - 6
    setAt(min)
    let t = 0
    const wait = window.setTimeout(() => { t = window.setInterval(() => { min += 1; setAt(min); if (min >= late) { clearInterval(t); ask() } }, 110) }, 1200)
    return () => { clearTimeout(wait); clearInterval(t) }
  }, [soon ? nudge : !!nudge])
  // The result stays long enough to be read and undone, then leaves by itself.
  useEffect(() => { if (!answered) return; const t = setTimeout(() => dispatch({ type: 'nudge', status: 'quiet' }), 7000); return () => clearTimeout(t) }, [answered, nudge])
  return at
}

type Props = { nudge: Nudge; at: number; device: Device; dispatch: (a: Action) => void }
export const elapsed = (nudge: Nudge, at: number) => { const s = Math.max(0, Math.floor(((nudge.end ?? at) - nudge.block.start) * 60)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
const over = (n: Nudge, at: number) => Math.floor(at - n.block.end)

/** The same sun as in the checks, coming up */
const Sun = () => <svg className="nd-sun" viewBox="0 0 48 48" aria-hidden="true">{[0, 1, 2].map((i) => <circle key={i} className="wave" cx="24" cy="24" r="12" style={{ animationDelay: `${i * -1.4}s` }} />)}<circle cx="24" cy="24" r="12" /></svg>

/** What an answer did. The timer only stops when someone says so. */
function Result({ nudge, onUndo }: { nudge: Nudge; onUndo: () => void }) {
  const still = nudge.status === 'still'
  return (
    <div className="nd-result" role="status">
      {still ? <Sun /> : <i className="nd-ok"><IconCheck size={20} stroke={3} aria-hidden="true" /></i>}
      <p><b>{still ? 'Keep going!' : `Ended at ${clock(nudge.end!)}`}</b><span>{still ? `${nudge.block.label}, timer running` : `${dur(nudge.end! - nudge.block.start)} recorded`}</span></p>
      {!still && <Button size="xs" variant="subtle" onClick={onUndo}>Undo</Button>}
    </div>
  )
}

/** The end that was planned, the end now, or any other time. */
function End({ nudge, at, device, dispatch }: Props) {
  const { start, end } = nudge.block, last = Math.floor(at)
  const [other, setOther] = useState<number | null>(null)
  const save = (v: number) => dispatch({ type: 'nudge', status: 'ended', end: v, by: device })
  return (
    <div className="nd-end">
      <h2 tabIndex={-1} ref={(e) => { if (e && !e.dataset.seen) { e.dataset.seen = '1'; e.focus({ preventScroll: true }) } }}>End time</h2>
      {other === null ? <>
        <button onClick={() => save(end)}><b>{clock(end)}</b><span>Planned end</span></button>
        <button onClick={() => save(last)}><b>{clock(last)}</b><span>Now</span></button>
        <button onClick={() => setOther(end)}><b>Another time</b></button>
      </> : <>
        <TimeWheel label="End" value={other - DAY} min={start - DAY + 1} max={last - DAY} onChange={(v) => setOther(v + DAY)} />
        <Group gap={8} mt={4}><Button variant="default" onClick={() => setOther(null)}>Back</Button><Button flex={1} onClick={() => save(other)}>Save</Button></Group>
      </>}
    </div>
  )
}

/** Laptop: a notification from the browser, over whatever is open. */
export function BrowserNudge({ nudge, at, device, dispatch }: Props) {
  const [ending, setEnding] = useState(false)
  const { block, status } = nudge
  useEffect(() => { if (status !== 'ask') setEnding(false) }, [status])
  if (nudge.quiet) return null
  const answer = status === 'still' || status === 'ended'
  return (
    <section className={`nd nd-${status}`} aria-label="Browser notification">
      <header><IconClockFilled size={16} aria-hidden="true" /><span>Time tracker</span><time>{clock(at)}</time>
        {status !== 'soon' && <CloseButton size="sm" aria-label="Close notification" onClick={() => dispatch({ type: 'nudge', status: 'quiet' })} />}</header>
      {answer ? <Result nudge={nudge} onUndo={() => dispatch({ type: 'nudge', status: 'ask', by: device })} />
        : status === 'soon' ? <div className="nd-soon"><b>{block.label}</b><span>Planned until {clock(block.end)}</span><Bar nudge={nudge} at={at} /></div>
        : ending ? <End nudge={nudge} at={at} device={device} dispatch={dispatch} />
        : <div className="nd-ask" role="alert"><b>Still working on {block.label}?</b><span>Planned until {clock(block.end)}, {dur(over(nudge, at))} over.</span>
            <Group gap={8} mt={12} grow><Button variant="default" onClick={() => setEnding(true)}>Finished</Button><Button onClick={() => dispatch({ type: 'nudge', status: 'still', by: device })}>Still working</Button></Group></div>}
    </section>
  )
}

const Bar = ({ nudge, at }: { nudge: Nudge; at: number }) => <i className={at > nudge.block.end ? 'nd-bar over' : 'nd-bar'} aria-hidden="true"><i style={{ width: `${Math.min(100, ((at - nudge.block.start) / (nudge.block.end - nudge.block.start)) * 100)}%` }} /></i>

/** Phone: a Live Activity. A card on the lock screen, or the Dynamic Island once unlocked. It opens up when there is something to answer. */
export function LiveActivity({ nudge, at, device, dispatch, island, onOpen }: Props & { island?: boolean; onOpen: () => void }) {
  const { block, status, quiet } = nudge, late = over(nudge, at)
  if (status === 'ended' && quiet) return null
  const small = island && (status === 'soon' || quiet), answer = !quiet && (status === 'still' || status === 'ended')
  return (
    <section className={`la${island ? ' island' : ''}${small ? ' small' : ''}`} aria-label="Live Activity">
      {small ? <button className="la-pill" onClick={onOpen} aria-label={`${block.label}, ${elapsed(nudge, at).slice(0, -3)}`}><IconClockFilled size={18} aria-hidden="true" /><b className={late > 0 ? 'late' : ''}>{elapsed(nudge, at).slice(0, -3)}</b></button>
        : answer ? <Result nudge={nudge} onUndo={() => dispatch({ type: 'nudge', status: 'ask', by: device })} />
        : <>
            <button className="la-main" onClick={onOpen}>
              <i><IconClockFilled size={22} aria-hidden="true" /></i>
              <span><b>{block.label}</b><span>{late > 0 ? `${dur(late)} over plan` : `Planned until ${clock(block.end)}`}</span></span>
              <time className={late > 0 ? 'late' : ''}>{elapsed(nudge, at)}</time>
            </button>
            <Bar nudge={nudge} at={at} />
            {status === 'ask' && <div className="la-act"><button onClick={() => dispatch({ type: 'nudge', status: 'ended', end: block.end, by: device })}>Ended at {clock(block.end)}</button><button className="go-on" onClick={() => dispatch({ type: 'nudge', status: 'still', by: device })}>Still working</button></div>}
          </>}
    </section>
  )
}

/** Phone: opened from the Live Activity, to end the timer at any time. */
export function EndSheet({ onClose, ...p }: Props & { onClose: () => void }) {
  return (
    <div className="ph-veil nd-veil" onClick={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <section className="nd-sheet" role="dialog" aria-label="End timer"><CloseButton size="lg" aria-label="Close" onClick={onClose} /><p>{p.nudge.block.label}</p><End {...p} dispatch={(a) => { p.dispatch(a); onClose() }} /></section>
    </div>
  )
}
