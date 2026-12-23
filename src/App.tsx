import { useEffect, useReducer, useRef, useState } from 'react'
import { IconPlayerPlayFilled } from '@tabler/icons-react'
import { Controls, type Situation, type View } from './Controls'
import { Notes, NotesMenu, useNotes } from './Notes'
import { More } from './More'
import { Desktop, type Check } from './Desktop'
import { Phone } from './Phone'
import { useReview } from './Review'
import { useSync } from './Syncing'
import { SyncPhase } from './Toast'
import { PileLaptop, PilePhone, usePile } from './Pile'
import { BrowserNudge, useOverrun } from './Nudge'
import { initial, meets, MORNING, reduce, scenario } from './model'

/** The laptop is a 1920 × 1080 screen. It scales to fit, and gets narrower instead of unreadable. */
const SCREEN = { width: 1920, height: 1080, smallest: 0.75 }

function useScreen(narrow: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(SCREEN.width)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => e.contentRect.width && setRoom(e.contentRect.width))
    if (ref.current) o.observe(ref.current)
    return () => o.disconnect()
  }, [])
  const scale = Math.min(1, Math.max(SCREEN.smallest, room / SCREEN.width))
  const width = Math.min(SCREEN.width, room / scale)
  return { ref, box: narrow ? {} : { height: SCREEN.height * scale }, inner: narrow ? {} : { width, height: SCREEN.height, transform: `scale(${scale})` } }
}
const useNarrow = () => {
  const [narrow, set] = useState(() => innerWidth < 1100)
  useEffect(() => { const f = () => set(innerWidth < 1100); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  return narrow
}

export default function App() {
  const [state, send] = useReducer(reduce, undefined, initial)
  const sync = useSync(state, send), { dispatch } = sync
  const late = useOverrun(state.nudge, dispatch)
  const [started, setStarted] = useState(() => Date.now())
  const [now, setNow] = useState(MORNING)
  const [kind, setKind] = useState<Situation>('online')
  // Several entries at the same time: a test apart from the main flow
  const pile = usePile(), apart = kind === 'pile'
  const [run, setRun] = useState(0)
  /** Nothing happens on the screens until Start prototype, so there is time to talk first. */
  const [waiting, setWaiting] = useState(true)
  const [view, setView] = useState<View>('both')
  const [open, setNowOpen] = useState<Check | null>(null)
  const [hello, setHello] = useState(false)
  const soon = useRef(0)
  /** Opens a check on the laptop, now or after a pause. The last call wins. */
  const setOpen = (v: Check | null, wait = 0) => { clearTimeout(soon.current); if (wait) soon.current = window.setTimeout(() => setNowOpen(v), wait); else setNowOpen(v) }
  const narrow = useNarrow(), notes = useNotes()
  const shown = narrow && view === 'both' ? 'laptop' : view
  const screen = useScreen(narrow)
  // Notes only fit next to a single device.
  const noted = notes.on && notes.left.length > 0 && shown !== 'both' && !waiting ? shown : null
  useEffect(() => { const t = setInterval(() => setNow(MORNING + (Date.now() - started) / 60000), 1000); return () => clearInterval(t) }, [started])
  // The page is seen first, then the check opens on top of it, as it would after signing in.
  // Check yesterday only opens when something was flagged. Check today is offered once a day.
  useEffect(() => { if (waiting || kind === 'over' || kind === 'pile') return; setHello(kind !== 'clean' && !meets(kind)); setOpen(kind === 'clean' ? 'invite' : 'yesterday', 700); return () => clearTimeout(soon.current) }, [run])
  // The offline device comes back by itself, so the meeting of the two answers is seen.
  const latest = useRef(dispatch)
  useEffect(() => { latest.current = dispatch })
  useEffect(() => { if (waiting || !meets(kind)) return; const t = setTimeout(() => latest.current({ type: 'online', online: true, at: MORNING }), 3500); return () => clearTimeout(t) }, [run])
  const laptop = useReview(sync.see('laptop'), dispatch, now, 'laptop')
  const phone = useReview(sync.see('phone'), dispatch, now, 'phone')
  const start = (k: Situation) => { setKind(k); pile.reset(); dispatch({ type: 'load', state: scenario(k === 'pile' ? 'clean' : k) }); laptop.reset(); phone.reset(); setStarted(Date.now()); setNow(MORNING); setOpen(null); setRun(run + 1) }

  const seen = sync.see('laptop').nudge

  return (
    <>
      <Controls kind={kind} onStart={start} onAgain={() => { setWaiting(true); start(kind) }} view={shown} onView={setView} narrow={narrow} signal={state.phone.online}
        onSignal={apart ? undefined : (online) => dispatch({ type: 'online', online, at: Math.floor(now) })}
        notes={<NotesMenu state={notes} onOpen={(n) => { notes.show(true); setWaiting(false); start(n.at); setView(n.on[0]) }} />} />
      <main className={`stage${narrow ? ' narrow' : ''}${waiting ? ' waiting' : ''}`} data-view={shown} data-notes={noted ? '' : undefined} data-syncing={sync.busy || undefined}>
        <section className="laptop" aria-label="Laptop" inert={waiting} ref={screen.ref} style={screen.box}>
          <div className="screen" style={screen.inner}>{apart ? <PileLaptop key={run} p={pile} behind={<Desktop hello={false} endHello={() => {}} r={laptop} now={now} open={null} setOpen={() => {}} late={late} />} /> : <><Desktop hello={hello} endHello={() => setHello(false)} r={laptop} now={now} open={open} setOpen={setOpen} late={late} />{seen && <BrowserNudge nudge={seen} at={late} device="laptop" dispatch={dispatch} />}{sync.card('laptop')}</>}</div>
        </section>
        {apart ? <PilePhone key={run} p={pile} /> : <SyncPhase.Provider value={sync.phase}><Phone key={run} idle={waiting} late={late} greet={kind === 'online' || kind === 'clean' || kind === 'over'} r={phone} now={now} sync={sync.card('phone')} /></SyncPhase.Provider>}
        {noted && <Notes key={`${noted}${run}`} device={noted} state={notes} flat={narrow} />}
      </main>
      {!waiting && <More kind={kind} onOpen={(k) => { setView('both'); start(k) }} />}
      {waiting && <div className="gate"><button autoFocus onClick={() => { setWaiting(false); start(kind) }}><IconPlayerPlayFilled size={22} aria-hidden="true" />Start prototype</button></div>}
    </>
  )
}
