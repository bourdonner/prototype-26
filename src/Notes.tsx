import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActionIcon, Button, Popover, Switch } from '@mantine/core'
import { IconCheck, IconCopy, IconDeviceLaptop, IconDeviceMobile, IconEye, IconMessage2, IconRestore, IconTrash } from '@tabler/icons-react'
import { NOTES, REVIEW, type Note } from './noteList'
import type { Device } from './model'

type Choice = 'kept' | 'deleted'
const KEY = 'prototype-notes'
const read = (): { choices: Record<string, Choice>; on: boolean } => { try { return { choices: {}, on: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return { choices: {}, on: true } } }

/** Which notes stay. It is remembered in this browser. */
export function useNotes() {
  const [{ choices, on }, set] = useState(read)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ choices, on })) } catch { /* private window */ } }, [choices, on])
  return {
    choices, on, left: NOTES.filter((n) => choices[n.id] !== 'deleted'),
    show: (v: boolean) => set((s) => ({ ...s, on: v })),
    choose: (id: string, c?: Choice) => set((s) => { const next = { ...s.choices }; if (c) next[id] = c; else delete next[id]; return { ...s, choices: next } }),
  }
}
export type NotesState = ReturnType<typeof useNotes>

type Seen = { note: Note; since: number; live: boolean; y: number; side: 'left' | 'right' }
/** A note stays long enough to be read, even when its subject comes and goes. */
const STAY = 4500, MOST = { laptop: 5, phone: 6 }

/** Follows the screen of one device, and lists what is on it. */
function useSeen(device: Device, notes: Note[], box: React.RefObject<HTMLDivElement | null>) {
  const [seen, setSeen] = useState<Seen[]>([])
  const latest = useRef(notes), first = useRef<Record<string, number>>({})
  useEffect(() => { latest.current = notes })
  useEffect(() => {
    const look = () => setSeen((was) => {
      const root = document.querySelector(`.${device}`), frame = root?.getBoundingClientRect(), top = box.current?.getBoundingClientRect().top ?? 0, now = Date.now()
      if (!root || !frame) return was
      const found = latest.current.flatMap((note): Seen[] => {
        if (!note.on.includes(device)) return []
        const e = note.find(root, device), r = e?.checkVisibility({ visibilityProperty: true }) ? e.getBoundingClientRect() : null, old = was.find((s) => s.note.id === note.id)
        const live = !!r && r.width > 0 && r.bottom > frame.top && r.top < frame.bottom && r.right > frame.left && r.left < frame.right
        if (!live) delete first.current[note.id]
        else if (now - (first.current[note.id] ??= now) < (note.wait ?? 0)) return []
        if (live) return [{ note, since: old?.since ?? now, live, y: Math.round(Math.max(frame.top, r.top) + Math.min(r.height, 56) / 2 - top), side: old?.side ?? 'right' }]
        return old && now - old.since < STAY ? [{ ...old, live: false }] : []
      })
      // What is on the screen now comes before what just left, and the main story before the rest.
      const next = found.sort((a, b) => Number(b.live) - Number(a.live) || Number(!!b.note.main) - Number(!!a.note.main)).slice(0, MOST[device])
      if (device === 'phone') for (const s of next) if (!was.some((w) => w.note.id === s.note.id)) { const n = (side: string) => next.filter((x) => x !== s && x.side === side && (was.some((w) => w.note.id === x.note.id) || next.indexOf(x) < next.indexOf(s))).length; s.side = n('left') < n('right') ? 'left' : 'right' }
      const same = next.length === was.length && next.every((s, i) => s.note === was[i].note && s.live === was[i].live && Math.abs(s.y - was[i].y) < 3 && s.side === was[i].side)
      return same ? was : next
    })
    look(); const t = setInterval(look, 200)
    return () => clearInterval(t)
  }, [device])
  return seen.filter((s) => notes.includes(s.note))
}

/** Notes next to the device, each one level with what it is about. */
export function Notes({ device, state, flat }: { device: Device; state: NotesState; flat: boolean }) {
  const box = useRef<HTMLDivElement>(null), seen = useSeen(device, state.left, box)
  const [ring, setRing] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [tops, setTops] = useState<Record<string, number>>({})
  // Level with the subject when there is room, and never one over another.
  useLayoutEffect(() => {
    if (flat || !box.current) return
    const next: Record<string, number> = {}, room = box.current.clientHeight
    for (const side of ['left', 'right']) {
      const list = seen.filter((s) => s.side === side).sort((a, b) => a.y - b.y).map((s) => ({ id: s.note.id, top: Math.max(0, s.y - 34), h: (box.current!.querySelector(`[data-note="${s.note.id}"]`) as HTMLElement | null)?.offsetHeight ?? 120 }))
      let end = 0; for (const c of list) { c.top = Math.max(c.top, end); end = c.top + c.h + 12 }
      let max = room; for (const c of [...list].reverse()) { c.top = Math.max(0, Math.min(c.top, max - c.h)); max = c.top - 12 }
      for (const c of list) next[c.id] = c.top
    }
    setTops((was) => (Object.keys(next).length === Object.keys(was).length && Object.keys(next).every((k) => was[k] === next[k]) ? was : next))
  }, [seen, flat])
  const point = (n: Note | null) => {
    const root = document.querySelector(`.${device}`), e = n && root && n.find(root, device), r = e?.getBoundingClientRect(), o = box.current?.getBoundingClientRect()
    setRing(r && o ? { left: r.left - o.left - 6, top: r.top - o.top - 6, width: r.width + 12, height: r.height + 12 } : null)
  }
  return (
    <div className={flat ? 'notes flat' : 'notes'} ref={box} data-device={device}>
      {ring && !flat && <i className="note-ring" style={ring} aria-hidden="true" />}
      {seen.map(({ note: n, side }) => (
        <article key={n.id} data-note={n.id} className={`note ${side}`} style={flat ? undefined : { top: tops[n.id] ?? 0, visibility: n.id in tops ? undefined : 'hidden' }} onMouseEnter={() => point(n)} onMouseLeave={() => point(null)}>
          <h2>{n.title}</h2><p>{n.text}</p>
          {REVIEW && !state.choices[n.id] && <div className="note-act">
            <button onClick={() => state.choose(n.id, 'kept')} aria-label={`Keep: ${n.title}`}><IconCheck size={15} aria-hidden="true" />Keep</button>
            <button onClick={() => { setRing(null); state.choose(n.id, 'deleted') }} aria-label={`Delete: ${n.title}`}><IconTrash size={15} aria-hidden="true" />Delete</button>
          </div>}
        </article>
      ))}
    </div>
  )
}

/** All the notes in one list: keep, delete, restore, or go to where one shows. */
export function NotesMenu({ state, onOpen }: { state: NotesState; onOpen: (n: Note) => void }) {
  const [open, setOpen] = useState(false), [copied, setCopied] = useState(false)
  const { choices } = state, waiting = NOTES.filter((n) => !choices[n.id]).length
  if (!REVIEW) return <Switch size="sm" label="Notes" checked={state.on} onChange={(e) => state.show(e.currentTarget.checked)} />
  const copy = async () => {
    const of = (c?: Choice) => NOTES.filter((n) => choices[n.id] === c).map((n) => `- ${n.title} (${n.id})`).join('\n') || '- none'
    try { await navigator.clipboard.writeText(`Kept\n${of('kept')}\n\nDeleted\n${of('deleted')}\n\nNot decided\n${of()}`); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) }
  }
  const row = (n: Note) => { const c = choices[n.id]; return (
    <li key={n.id} className={c}>
      <div><b>{n.title}</b><p>{n.text}</p><span>{n.on.map((d) => d === 'laptop' ? <IconDeviceLaptop key={d} size={15} aria-label="Laptop" /> : <IconDeviceMobile key={d} size={15} aria-label="Phone" />)}<button onClick={() => { onOpen(n); setOpen(false) }} aria-label={`Open screen: ${n.title}`}><IconEye size={14} aria-hidden="true" />Open screen</button></span></div>
      {c === 'deleted' ? <ActionIcon variant="default" size={34} radius="xl" aria-label={`Restore: ${n.title}`} onClick={() => state.choose(n.id)}><IconRestore size={17} /></ActionIcon> : <>
        <ActionIcon variant={c === 'kept' ? 'filled' : 'default'} size={34} radius="xl" aria-pressed={c === 'kept'} aria-label={`Keep: ${n.title}`} onClick={() => state.choose(n.id, c === 'kept' ? undefined : 'kept')}><IconCheck size={17} /></ActionIcon>
        <ActionIcon variant="default" size={34} radius="xl" aria-label={`Delete: ${n.title}`} onClick={() => state.choose(n.id, 'deleted')}><IconTrash size={17} /></ActionIcon></>}
    </li>) }
  return (
    <Popover opened={open} onChange={setOpen} position="bottom-end" width={400} radius={18} shadow="xl" offset={14} trapFocus transitionProps={{ transition: 'pop-top-right', duration: 200 }}>
      <Popover.Target><button className="ctl" aria-expanded={open} onClick={() => setOpen(!open)}><IconMessage2 size={18} aria-hidden="true" />Notes{waiting > 0 && <em>{waiting}</em>}</button></Popover.Target>
      <Popover.Dropdown className="notes-menu" aria-label="Notes">
        <div className="notes-top"><div><b>Notes</b><p>{waiting ? `${waiting} of ${NOTES.length} to review` : `${state.left.length} kept, ${NOTES.length - state.left.length} deleted`}</p></div><Switch size="sm" label="Show" checked={state.on} onChange={(e) => state.show(e.currentTarget.checked)} /></div>
        <div className="notes-list" tabIndex={0} role="group" aria-label="All notes">
          <h3>In the video</h3><ul>{NOTES.filter((n) => n.main).map(row)}</ul>
          <h3>Other features</h3><ul>{NOTES.filter((n) => !n.main).map(row)}</ul>
        </div>
        <div className="notes-end"><Button fullWidth variant="light" leftSection={copied ? <IconCheck size={16} /> : <IconCopy size={16} />} onClick={copy}>{copied ? 'Copied' : 'Copy decisions'}</Button></div>
      </Popover.Dropdown>
    </Popover>
  )
}
