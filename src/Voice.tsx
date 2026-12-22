import { useEffect, useRef, useState } from 'react'
import { Button, Group, TextInput } from '@mantine/core'
import { IconArrowRight, IconMicrophone, IconPlayerStopFilled } from '@tabler/icons-react'
import { dur, planned, type Block } from './model'
import { interpret, type Reading } from './plan'

type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }>> }
type Listener = { lang: string; interimResults: boolean; onresult: (e: Heard) => void; onerror: (e: { error: string }) => void; onend: () => void; start: () => void; stop: () => void; abort: () => void }
const engine = (): (new () => Listener) | undefined => { const w = window as unknown as Record<string, new () => Listener>; return w.SpeechRecognition ?? w.webkitSpeechRecognition }
const PROBLEM: Record<string, string> = { 'not-allowed': 'Microphone blocked. Type the change or allow the microphone in the browser.', 'service-not-allowed': 'Voice is not available in this browser. Type the change.', 'audio-capture': 'No microphone found. Type the change.', 'no-speech': 'No speech detected.', network: 'Voice service not available. Type the change.' }

/** Talking to the AI where the plan is, not in a separate tab. It proposes, and only Apply changes the plan. */
export function Voice({ plan, online, onApply, onPending }: { onPending?: (next: Block[] | null) => void; plan: Block[]; online: boolean; onApply: (next: Block[], text: string) => void }) {
  const [mode, setMode] = useState<'idle' | 'listening' | 'typing'>('idle')
  const [text, setText] = useState('')
  const [reading, setReading] = useState<Reading | null>(null)
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState<{ before: Block[]; after: Block[] } | null>(null)
  const ear = useRef<Listener | null>(null)
  useEffect(() => () => ear.current?.abort(), [])
  // A proposal belongs to the plan it was made from. If the plan changes elsewhere, it goes away.
  useEffect(() => setReading(null), [plan])

  const read = (said: string) => { setMode('idle'); const r = interpret(said, plan); setReading(r); if (!r.ok) setProblem(r.message) }
  const clear = () => { setReading(null); setProblem(''); setText(''); setDone(null) }
  const listen = () => {
    clear()
    const Engine = engine()
    if (!Engine) { setProblem(PROBLEM['service-not-allowed']); setMode('typing'); return }
    const e = new Engine()
    let said = '', failed = ''
    e.lang = 'en-US'; e.interimResults = true
    e.onresult = (ev) => { said = Array.from(ev.results, (r) => r[0].transcript).join(' ').trim(); setText(said) }
    e.onerror = (ev) => { failed = ev.error }
    e.onend = () => {
      if (ear.current !== e) return
      ear.current = null
      if (said) read(said)
      else if (failed === 'aborted') setMode('idle')
      else { setProblem(PROBLEM[failed || 'no-speech'] ?? PROBLEM.network); setMode(failed && failed !== 'no-speech' ? 'typing' : 'idle') }
    }
    ear.current = e; setMode('listening')
    try { e.start() } catch { ear.current = null; setProblem(PROBLEM.network); setMode('typing') }
  }
  // The calendar shows the proposal while it waits.
  const pending = reading?.ok ? reading.next : null
  useEffect(() => { onPending?.(pending); return () => onPending?.(null) }, [pending])
  const applied = done && done.after === plan
  const proposal = reading?.ok ? reading : null

  return (
    <div className="voice" role="group" aria-label="Change the plan with AI">
      {!proposal && (
        <div className="voice-top">
          <button className={mode === 'listening' ? 'mic on' : 'mic'} disabled={!online} aria-label={mode === 'listening' ? 'Stop listening' : 'Speak to the AI'} onClick={() => (mode === 'listening' ? ear.current?.stop() : listen())}>
            {mode === 'listening' ? <IconPlayerStopFilled size={22} /> : <IconMicrophone size={26} />}
          </button>
          <div role="status">
            <b>{mode === 'listening' ? 'Listening' : applied ? 'Plan updated' : 'Speak to the AI to change today’s plan'}</b>
            <p>{!online ? 'Not available offline.' : mode === 'listening' ? text || 'Say what to change.' : applied ? `${dur(planned(plan))} planned today.` : problem || '“Add invoice review at 4 pm for 1 hour.”'}</p>
          </div>
          {applied && <Button size="xs" variant="default" onClick={() => { onApply(done.before, 'Plan change undone'); clear() }}>Undo</Button>}
        </div>
      )}
      {!proposal && online && mode === 'typing' && (
        <form className="voice-type" onSubmit={(e) => { e.preventDefault(); setProblem(''); read(text) }}>
          <TextInput aria-label="Change to today’s plan" placeholder="Remove homepage revisions" value={text} maxLength={160} onChange={(e) => setText(e.currentTarget.value)} />
          <Button type="submit">Send</Button>
        </form>
      )}
      {!proposal && online && mode === 'idle' && !applied && <Button className="voice-alt" size="compact-md" variant="subtle" onClick={() => { setMode('typing'); setProblem('') }}>Type instead</Button>}
      {proposal && (
        <div className="voice-plan" role="status">
          <b>Proposed change, not applied</b>
          <p>Request: “{text}”</p>
          <ul>{proposal.changes.map((c) => <li key={c.id}>{c.before && <s>{c.before}</s>}<b>{c.after ?? 'Removed'}</b></li>)}</ul>
          <p className="effect">Planned today {planned(plan) === planned(proposal.next) ? <b className="same">{dur(planned(plan))}, no change</b> : <><span>{dur(planned(plan))}</span><IconArrowRight size={16} aria-label="becomes" /><b>{dur(planned(proposal.next))}</b></>}</p>
          {proposal.overlap && <p className="voice-warn">{proposal.overlap}</p>}
          <Group gap={8} mt={12}><Button variant="default" onClick={clear}>Discard</Button><Button flex={1} onClick={() => { const before = plan; onApply(proposal.next, 'Plan changed with AI'); clear(); setDone({ before, after: proposal.next }) }}>Apply</Button></Group>
        </div>
      )}
    </div>
  )
}
