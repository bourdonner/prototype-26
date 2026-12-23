import { useEffect, useReducer, useRef, useState } from 'react'
import { Button, SegmentedControl, Select, Switch } from '@mantine/core'
import { IconRefresh } from '@tabler/icons-react'
import { Desktop, type Check } from './Desktop'
import { Phone } from './Phone'
import { useReview } from './Review'
import { useSync } from './Syncing'
import { PileLaptop, PilePhone, usePile } from './Pile'
import { BrowserNudge, useOverrun } from './Nudge'
import { initial, meets, MORNING, reduce, scenario, type Scenario } from './model'

/** Each subject has its plain case, and what happens when two devices answered it apart. */
const SITUATIONS = [
  { group: 'Whole day', items: [{ value: 'online', label: '3 alerts' }, { value: 'clean', label: 'No problems yesterday' }, { value: 'all-merged', label: '3 alerts, same answer: merged' }, { value: 'all-conflict', label: '3 alerts, different answers: conflict' }] },
  { group: 'Overlapping entries', items: [{ value: 'pile', label: 'Overlap, 3 and 4 entries at once' }, { value: 'overlap-merged', label: 'Overlap, same answer: merged' }, { value: 'overlap-conflict', label: 'Overlap, different answers: conflict' }] },
  { group: 'Planned time not recorded', items: [{ value: 'gap-merged', label: 'Empty time, same answer: merged' }, { value: 'gap-conflict', label: 'Empty time, different answers: conflict' }] },
  { group: 'Timer', items: [{ value: 'over', label: 'Timer past its planned end' }, { value: 'timer-merged', label: 'Timer, same answer: merged' }, { value: 'timer-conflict', label: 'Timer, different answers: conflict' }] },
]

type View = 'both' | 'laptop' | 'phone'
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
  const [kind, setKind] = useState<Scenario | 'pile'>('online')
  // Several entries at the same time: a test apart from the main flow
  const pile = usePile(), apart = kind === 'pile'
  const [run, setRun] = useState(0)
  const [view, setView] = useState<View>('both')
  const [open, setNowOpen] = useState<Check | null>(null)
  const [hello, setHello] = useState(false)
  const soon = useRef(0)
  /** Opens a check on the laptop, now or after a pause. The last call wins. */
  const setOpen = (v: Check | null, wait = 0) => { clearTimeout(soon.current); if (wait) soon.current = window.setTimeout(() => setNowOpen(v), wait); else setNowOpen(v) }
  const narrow = useNarrow()
  const shown = narrow && view === 'both' ? 'laptop' : view
  const screen = useScreen(narrow)
  useEffect(() => { const t = setInterval(() => setNow(MORNING + (Date.now() - started) / 60000), 1000); return () => clearInterval(t) }, [started])
  // The page is seen first, then the check opens on top of it, as it would after signing in.
  // Check yesterday only opens when something was flagged. Check today is offered once a day.
  useEffect(() => { if (kind === 'over' || kind === 'pile') return; setHello(kind !== 'clean' && !meets(kind)); setOpen(kind === 'clean' ? 'invite' : 'yesterday', 700); return () => clearTimeout(soon.current) }, [run])
  // The offline device comes back by itself, so the meeting of the two answers is seen.
  const latest = useRef(dispatch)
  useEffect(() => { latest.current = dispatch })
  useEffect(() => { if (!meets(kind)) return; const t = setTimeout(() => latest.current({ type: 'online', online: true, at: MORNING }), 3500); return () => clearTimeout(t) }, [run])
  const laptop = useReview(sync.see('laptop'), dispatch, now, 'laptop')
  const phone = useReview(sync.see('phone'), dispatch, now, 'phone')
  const start = (k: Scenario | 'pile') => { setKind(k); pile.reset(); dispatch({ type: 'load', state: scenario(k === 'pile' ? 'clean' : k) }); laptop.reset(); phone.reset(); setStarted(Date.now()); setNow(MORNING); setOpen(null); setRun(run + 1) }

  const seen = sync.see('laptop').nudge

  return (
    <>
      <header className="demo" aria-label="Prototype controls">
        <h1>Prototype controls</h1>
        <Select aria-label="Situation" size="xs" w={340} allowDeselect={false} value={kind} onChange={(v) => v && start(v as Scenario | 'pile')}
          data={SITUATIONS} maxDropdownHeight={480} />
        <Switch size="sm" label="Phone has signal" disabled={apart} checked={state.phone.online} onChange={(e) => dispatch({ type: 'online', online: e.currentTarget.checked, at: Math.floor(now) })} />
        <Button size="xs" variant="default" leftSection={<IconRefresh size={14} />} onClick={() => start(kind)}>Start over</Button>
        <SegmentedControl className="tabs" size="xs" aria-label="Screens" value={shown} onChange={(v) => setView(v as View)} data={[...(narrow ? [] : [{ value: 'both', label: 'Both' }]), { value: 'laptop', label: 'Laptop' }, { value: 'phone', label: 'Phone' }]} />
      </header>
      <main className={`stage${narrow ? ' narrow' : ''}`} data-view={shown} data-syncing={sync.busy || undefined}>
        <section className="laptop" aria-label="Laptop" ref={screen.ref} style={screen.box}>
          <div className="screen" style={screen.inner}>{apart ? <PileLaptop key={run} p={pile} /> : <><Desktop hello={hello} endHello={() => setHello(false)} r={laptop} now={now} open={open} setOpen={setOpen} late={late} />{seen && <BrowserNudge nudge={seen} at={late} device="laptop" dispatch={dispatch} />}{sync.card('laptop')}</>}</div>
        </section>
        {apart ? <PilePhone key={run} p={pile} /> : <Phone key={run} late={late} greet={kind === 'online' || kind === 'clean' || kind === 'over'} r={phone} now={now} sync={sync.card('phone')} />}
      </main>
    </>
  )
}
