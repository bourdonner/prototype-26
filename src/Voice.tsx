import { useEffect, useRef, useState } from 'react'
import { ActionIcon, Button, CloseButton, Group, TextInput } from '@mantine/core'
import { IconArrowRight, IconArrowUp, IconMicrophone, IconPlayerStopFilled, IconSparkles } from '@tabler/icons-react'
import { CheckMark } from './Check'
import { VoiceBeam } from 'voice-glow'
import { dur, planned, type Block } from './model'
import { interpret, type Reading } from './plan'
import { useSuggestion } from './suggest'

type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }>> }
type Listener = { lang: string; interimResults: boolean; onresult: (e: Heard) => void; onerror: (e: { error: string }) => void; onend: () => void; start: () => void; stop: () => void; abort: () => void }
const engine = (): (new () => Listener) | undefined => { const w = window as unknown as Record<string, new () => Listener>; return w.SpeechRecognition ?? w.webkitSpeechRecognition }
const PROBLEM: Record<string, string> = { 'not-allowed': 'Microphone blocked. Type the change or allow the microphone in the browser.', 'service-not-allowed': 'Voice is not available in this browser. Type the change.', 'audio-capture': 'No microphone found. Type the change.', 'no-speech': 'No speech detected.', network: 'Voice service not available. Type the change.' }
const IDEAS = ['Move blog images to 2 pm', 'Add invoice review at 4 pm for 1 hour', 'I can only work 3 hours today']
const THINK = 900

type Proposal = Extract<Reading, { ok: true }> & { before: Block[] }
type Message = { id: number; mine?: boolean; text?: string; proposal?: Proposal; state?: 'open' | 'applied' | 'discarded' | 'undone' | 'stale' }
const ENDED = { discarded: 'Discarded', undone: 'Change undone', stale: 'Plan changed since this proposal' }

/** Talking to the AI where the plan is, not in a separate tab. A floating button opens the conversation. The AI proposes, and only Apply changes the plan. */
export function Voice({ plan, online, open, at, onOpen, hidden, onApply, onPending }: { at: number; open: boolean; onOpen: (open: boolean) => void; hidden?: boolean; onPending: (next: Block[] | null) => void; plan: Block[]; online: boolean; onApply: (next: Block[], text: string) => void }) {
  const [log, setLog] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [said, setSaid] = useState<string | null>(null)
  const [thinking, setThinking] = useState(false)
  const ear = useRef<Listener | null>(null), now = useRef(plan), minute = useRef(at), next = useRef(0), wait = useRef(0), loud = useRef(0)
  const end = useRef<HTMLDivElement>(null), fab = useRef<HTMLButtonElement>(null), title = useRef<HTMLHeadingElement>(null), was = useRef(open)
  now.current = plan; minute.current = at
  const tip = useSuggestion(text, IDEAS[0], setText)
  const listening = said !== null
  const add = (m: Omit<Message, 'id'>) => setLog((l) => [...l, { ...m, id: next.current++ }])
  const settle = (from: Message['state'], to: Message['state']) => setLog((l) => (l.some((m) => m.state === from) ? l.map((m) => (m.state === from ? { ...m, state: to } : m)) : l))
  const quiet = () => { ear.current?.abort(); ear.current = null; setSaid(null) }
  useEffect(() => () => { ear.current?.abort(); clearTimeout(wait.current) }, [])
  // A proposal belongs to the plan it was made from. If the plan changes elsewhere, it can no longer be applied.
  useEffect(() => settle('open', 'stale'), [plan])
  const waiting = log.find((m) => m.state === 'open')?.proposal?.next ?? null
  useEffect(() => { onPending(waiting); return () => onPending(null) }, [waiting])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }) }, [log, thinking, said, open])
  useEffect(() => {
    if (open === was.current) return
    was.current = open
    if (open) { title.current?.focus({ preventScroll: true }); return }
    quiet(); clearTimeout(wait.current); setThinking(false); settle('open', 'discarded'); fab.current?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => { if (!online) quiet() }, [online])

  const ask = (request: string) => {
    if (!request.trim() || thinking) return
    settle('open', 'discarded'); add({ mine: true, text: request.trim() }); setText(''); setThinking(true)
    wait.current = window.setTimeout(() => {
      const r = interpret(request, now.current, minute.current)
      setThinking(false)
      add(r.ok ? { proposal: { ...r, before: now.current }, state: 'open' } : { text: r.message })
    }, THINK)
  }
  const listen = () => {
    const Engine = engine()
    if (!Engine) { add({ text: PROBLEM['service-not-allowed'] }); return }
    const e = new Engine()
    let heard = '', failed = ''
    e.lang = 'en-US'; e.interimResults = true
    e.onresult = (ev) => { heard = Array.from(ev.results, (r) => r[0].transcript).join(' ').trim(); loud.current = Date.now(); setSaid(heard) }
    e.onerror = (ev) => { failed = ev.error }
    e.onend = () => {
      if (ear.current !== e) return
      ear.current = null; setSaid(null)
      if (heard) ask(heard)
      else if (failed !== 'aborted') add({ text: PROBLEM[failed || 'no-speech'] ?? PROBLEM.network })
    }
    ear.current = e; setSaid('')
    try { e.start() } catch { ear.current = null; setSaid(null); add({ text: PROBLEM.network }) }
  }
  /** The glow follows the words as they arrive. It does not open the microphone a second time. */
  const level = () => { const t = (Date.now() - loud.current) / 900; return t < 1 ? 0.25 + 0.65 * (1 - t) : 0.18 }

  if (hidden) return null
  if (!open) return <div className="ai-slot"><button className="ai-fab" ref={fab} disabled={!online} onClick={() => onOpen(true)}><IconMicrophone size={22} aria-hidden="true" /><span>Tell me today’s plan{!online && <small>Not available offline</small>}</span></button></div>
  return (
    <section className="chat" aria-label="Tell me today’s plan" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onOpen(false) } }}>
      <header><IconSparkles size={20} aria-hidden="true" /><h2 tabIndex={-1} ref={title}>Change today’s plan</h2><CloseButton size="lg" aria-label="Close chat" onClick={() => onOpen(false)} /></header>
      <div className="chat-log" role="log" aria-label="Conversation" tabIndex={0}>
        {!log.length && !listening && <div className="ideas"><p className="msg">Say or type a change to today’s plan.</p>{IDEAS.map((i) => <button key={i} disabled={!online} onClick={() => ask(i)}>{i}</button>)}</div>}
        {log.map((m) => (m.proposal ? <Card key={m.id} m={m} p={m.proposal} current={plan}
          onDiscard={() => settle('open', 'discarded')}
          onApply={() => { settle('applied', undefined); setLog((l) => l.map((x) => (x.id === m.id ? { ...x, state: 'applied' } : x))); onApply(m.proposal!.next, 'Plan changed with AI') }}
          onUndo={() => { settle('applied', 'undone'); onApply(m.proposal!.before, 'Plan change undone') }} />
          : <p key={m.id} className={m.mine ? 'msg mine' : 'msg'}>{m.text}</p>))}
        {listening && <p className="msg mine live">{said || 'Listening'}</p>}
        {thinking && <p className="msg thinking"><span>Reading the request</span></p>}
        <div ref={end} />
      </div>
      <VoiceBeam className="chat-beam" theme="light" colorVariant="candy" active={listening} level={level}>
        <form className={listening ? 'composer on' : 'composer'} onSubmit={(e) => { e.preventDefault(); ask(text) }}>
          {listening ? <span className="hearing" role="status">Listening</span>
            : <TextInput variant="unstyled" aria-label="Change to today’s plan" {...(online ? tip : { placeholder: 'Not available offline' })} disabled={!online} value={text} maxLength={160} onChange={(e) => setText(e.currentTarget.value)} />}
          {text && !listening ? <ActionIcon type="submit" size={44} radius="xl" aria-label="Send" disabled={!online || thinking}><IconArrowUp size={22} /></ActionIcon>
            : <ActionIcon size={44} radius="xl" color={listening ? 'dark' : undefined} aria-label={listening ? 'Stop listening' : 'Start listening'} disabled={!online || thinking} onClick={() => (listening ? ear.current?.stop() : listen())}>{listening ? <IconPlayerStopFilled size={18} /> : <IconMicrophone size={22} />}</ActionIcon>}
        </form>
      </VoiceBeam>
    </section>
  )
}

/** The answer of the AI: what would change, and nothing more until Apply. */
function Card({ m, p, current, onApply, onDiscard, onUndo }: { m: Message; p: Proposal; current: Block[]; onApply: () => void; onDiscard: () => void; onUndo: () => void }) {
  const before = planned(p.before), after = planned(p.next), over = m.state && m.state !== 'open' && m.state !== 'applied' ? ENDED[m.state] : ''
  return (
    <div className={over ? 'msg voice-plan past' : 'msg voice-plan'} role="group" aria-label="Proposed change">
      <b>{m.state === 'open' ? 'Proposed change, not applied' : over || <><CheckMark size={22} />Plan updated</>}</b>
      <ul>{p.changes.map((c) => <li key={c.id}>{c.before && <s>{c.before}</s>}<b>{c.after ?? 'Removed'}</b></li>)}</ul>
      <p className="effect">Planned today {before === after ? <b className="same">{dur(before)}, no change</b> : <><span>{dur(before)}</span><IconArrowRight size={16} aria-label="becomes" /><b>{dur(after)}</b></>}</p>
      {p.overlap && !over && <p className="voice-warn">{p.overlap}</p>}
      {m.state === 'open' && <Group gap={8} mt={12}><Button variant="default" onClick={onDiscard}>Discard</Button><Button flex={1} onClick={onApply}>Apply</Button></Group>}
      {m.state === 'applied' && current === p.next && <Button mt={12} variant="default" onClick={onUndo}>Undo</Button>}
    </div>
  )
}
