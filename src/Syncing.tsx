import { useEffect, useRef, useState } from 'react'
import { Loader } from '@mantine/core'
import { IconAlertTriangleFilled, IconCloudCheck, IconCloudOff } from '@tabler/icons-react'
import { conflictKeys, type Action, type Device, type State } from './model'
import { offlineText, SAVED_OFFLINE, SYNC_CONFLICT } from './Review'

export type Phase = 'syncing' | 'done' | 'offline' | 'conflict'
/** Long enough to be seen on both screens, short enough not to be waited for. */
const TRIP = 1200, REST = 1800

/** Who made a change that has to travel. Reading, closing and reminders stay on their own device. */
function origin(a: Action): Device | 'phone back' | null {
  if (a.type === 'fix') return a.fix.by
  if (a.type === 'choose' || a.type === 'plan' || a.type === 'clear' || a.type === 'rename' || a.type === 'undo' || a.type === 'redo') return a.by
  if (a.type === 'nudge') return a.by ?? null
  return a.type === 'online' && a.online ? 'phone back' : null
}

/**
 * The device that saves sees its own change at once. The others keep what they had until the change arrives.
 * `see` gives each device the record as it knows it.
 */
export function useSync(state: State, send: (a: Action) => void) {
  const [phase, setPhase] = useState<Phase | null>(null)
  const [held, setHeld] = useState<Partial<Record<Device, State>>>({})
  const [from, setFrom] = useState<Device>('laptop')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const see = (d: Device) => held[d] ?? state
  const dispatch = (a: Action) => {
    send(a)
    if (a.type === 'load' || (a.type === 'online' && !a.online)) { clearTimeout(timer.current); setHeld({}); setPhase(null); return }
    const by = origin(a)
    if (!by || (by === 'phone back' && state.phone.online)) return
    clearTimeout(timer.current)
    const back = by === 'phone back', me: Device = back ? 'phone' : by
    setFrom(me)
    if (!back && !state.phone.online) { setPhase('offline'); timer.current = window.setTimeout(() => setPhase(null), 5000); return }
    const other: Device = me === 'phone' ? 'laptop' : 'phone'
    // Coming back online moves changes both ways, so both screens wait for the result.
    setHeld(back ? { laptop: state, phone: { ...state, phone: { ...state.phone, online: true } } } : { [other]: see(other) })
    setPhase('syncing')
    timer.current = window.setTimeout(() => { setHeld({}); setPhase('done'); timer.current = window.setTimeout(() => setPhase(null), REST) }, TRIP)
  }
  /** Offline, only the device that saved has something to say. */
  const card = (d: Device) => phase && (phase !== 'offline' || d === from) ? <SyncCard phase={phase === 'done' && conflictKeys(state.conflicts).length ? 'conflict' : phase} here={d === 'laptop' || state.phone.online} /> : null
  return { see, dispatch, card, phase, busy: phase === 'syncing' }
}

/** A small panel over the page. It blocks nothing and closes by itself. */
function SyncCard({ phase, here }: { phase: Phase; here: boolean }) {
  return (
    <div className={`sync-card ${phase}`} role="status">
      {phase === 'syncing' ? <Loader size={20} aria-hidden="true" /> : phase === 'done' ? <IconCloudCheck size={22} aria-hidden="true" /> : phase === 'conflict' ? <IconAlertTriangleFilled size={22} aria-hidden="true" /> : <IconCloudOff size={22} aria-hidden="true" />}
      <div><b>{phase === 'syncing' ? 'Syncing devices' : phase === 'done' ? 'All devices synced' : phase === 'conflict' ? SYNC_CONFLICT : offlineText(here)}</b>{phase === 'offline' && here && <small>{SAVED_OFFLINE}</small>}</div>
      {phase === 'syncing' && <i aria-hidden="true" />}
    </div>
  )
}
