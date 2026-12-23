import { createContext, useContext, useEffect, useState } from 'react'
import { Loader } from '@mantine/core'
import { CheckMark } from './Check'
import type { Phase } from './Syncing'

/** Where the last change is on its way to the other devices, for the message that is already on the screen. */
export const SyncPhase = createContext<Phase | null>(null)

/** Says that the answer was saved, follows it to the other devices, and takes it back. It leaves by itself, but not while it holds the focus. */
export function Toast({ text = 'Saved', onUndo, onEnd }: { text?: string; onUndo: () => void; onEnd: () => void }) {
  const phase = useContext(SyncPhase), [synced, setSynced] = useState(false), [held, setHeld] = useState(false)
  useEffect(() => { if (phase === 'done') setSynced(true) }, [phase])
  useEffect(() => { if (held) return; const t = setTimeout(onEnd, 6000); return () => clearTimeout(t) }, [held])
  const busy = phase === 'syncing'
  return (
    <div className="day-toast" role="status" onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      {busy ? <Loader size={20} color="#f0b4e7" aria-hidden="true" /> : <CheckMark size={24} />}{busy ? 'Syncing devices' : synced ? 'All devices synced' : text}<button onClick={onUndo}>Undo</button>
    </div>
  )
}
