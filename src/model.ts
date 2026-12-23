// The whole record lives here, as pure functions. The UI never does its own maths.
export type Device = 'laptop' | 'phone'
export type Key = 'timer' | 'overlap' | 'gap'
type Stamp = { by: Device; at: number; offline?: boolean }
/** null removes the entry. "running" means the person confirmed the long time is right, so it keeps going. */
export type TimerFix = Stamp & { end: number | null | 'running' }
/** next is when the second task started, if that was not the moment the first one ended. */
export type OverlapFix = Stamp & { switchAt: number; next?: number }
export type GapFix = Stamp & ({ kind: 'worked'; from: number; to: number; note: string } | { kind: 'off' } | { kind: 'unsure' })
export type Day = { timer: TimerFix | null; overlap: OverlapFix | null; gap: GapFix | null; /** Entries that were renamed */ names?: Record<string, string>; /** Outer times that were moved: the start of a, the end of b, the start of the timer. They answer no question. */ edges?: Edges; /** Deleted entries. The timer has its own answer for that. */ removed?: string[] }
export type Edges = { a?: number; b?: number; timer?: number }
export type Fix = TimerFix | OverlapFix | GapFix
export type Conflicts = { [K in Key]?: { laptop: NonNullable<Day[K]>; phone: NonNullable<Day[K]> } }
export type Notice =
  | { kind: 'updated'; from: Device; keys: Key[] }
  | { kind: 'match'; matched: Key[]; keys: Key[] }
  | { kind: 'combined'; keys: Key[] }
  | { kind: 'chosen'; from: Device; key: Key }
  | { kind: 'undone'; from: Device }
  | { kind: 'redone'; from: Device }
  | { kind: 'plan'; from: Device }
export type Event = Stamp & { text: string; plan?: true }
export type State = {
  cloud: Day
  conflicts: Conflicts
  /** base is what the phone last received. pending lists what it changed since, while offline. */
  phone: { online: boolean; view: Day; base: Day; pending: Key[]; today: Block[]; todaySeen: boolean }
  /** What is planned for today */
  today: Block[]
  /** Check today opens once a day, on whichever device comes first. */
  todaySeen: boolean
  notice: { laptop: Notice | null; phone: Notice | null }
  undone: Day | null
  history: Event[]
  reminder: boolean
  /** A planned task whose timer reached its planned end. It is asked about, and never stopped on its own. */
  nudge: Nudge | null
  /** Nothing was flagged. The day was already right. */
  clean?: boolean
}
/** soon: close to the planned end. ask: past it. quiet: answered or closed, with nothing more to say. A sample leaves no trace. */
export type Nudge = { block: Block; status: 'soon' | 'ask' | 'still' | 'ended'; end?: number; quiet?: boolean; sample: boolean }
/** How long past the planned end the question comes */
export const OVER = 20
export type Entry = { id: string; start: number; end: number; label: string; source: 'laptop' | 'phone' | 'added'; running?: boolean; disputed?: boolean }

const h = (hours: number, minutes = 0) => hours * 60 + minutes
export const CLIENT = 'Luma Studio'
export const RATE = 60
/** Minutes are counted from midnight yesterday, so this morning is 24h + 9:12 */
export const MORNING = h(24 + 9, 12)
export const PLAN = [
  { id: 'p1', start: h(13), end: h(15), label: 'Homepage design' },
  { id: 'p2', start: h(15), end: h(17), label: 'Homepage design and call' },
]
export const PLANNED = PLAN.reduce((sum, p) => sum + p.end - p.start, 0)
export type Block = { id: string; start: number; end: number; label: string }
export const TODAY: Block[] = [
  { id: 't1', start: h(24 + 10), end: h(24 + 12), label: 'Homepage revisions' },
  { id: 't2', start: h(24 + 13), end: h(24 + 16), label: 'Blog images and newsletter' },
]
export const planned = (list: Block[]) => list.reduce((sum, p) => sum + p.end - p.start, 0)
/** What was planned during a stretch. It is a reminder of what may be missing, never an answer. */
export const plannedIn = (from: number, to: number) => PLAN.map((p) => ({ ...p, start: Math.max(p.start, from), end: Math.min(p.end, to) })).filter((p) => p.end > p.start)
/** A timer running for longer than this is flagged, because it may have been left on. */
export const LONG_TIMER = 8 * 60
export const TIMER_START = h(16, 30)
export const PLANNED_END = h(17)
export const OVERLAP = { from: h(13, 50), to: h(14, 10) }
export const GAP = { from: h(14, 30), to: h(16, 30) }
export const MIDNIGHT = h(24)
/** Newest first: the freshest memory helps with the older ones. */
/** In the order of the day, which is also the order of the questions */
export const KEYS: Key[] = ['overlap', 'gap', 'timer']
const EMPTY: Day = { timer: null, overlap: null, gap: null }

export const initial = (): State => ({
  cloud: EMPTY, conflicts: {}, phone: { online: true, view: EMPTY, base: EMPTY, pending: [], today: TODAY, todaySeen: false }, today: TODAY, todaySeen: false,
  notice: { laptop: null, phone: null }, undone: null, history: [], reminder: false, nudge: null,
})

const NAMES: Record<string, string> = { a: 'Homepage layout', b: 'Homepage copy', timer: 'Client call' }
export const nameOf = (day: Day, id: string) => day.names?.[id] ?? NAMES[id]
const gone = (day: Day, id: string) => !!day.removed?.includes(id)
export const bothTasks = (day: Day) => !gone(day, 'a') && !gone(day, 'b')
/** The two tasks. A deleted one takes no time, next to the other. */
export function tasksOf(list: Entry[]): [Entry, Entry] {
  const a = list.find((e) => e.id === 'a'), b = list.find((e) => e.id === 'b'), none = (id: string, at: number): Entry => ({ id, start: at, end: at, label: NAMES[id], source: 'laptop' })
  return [a ?? none('a', b?.start ?? h(13)), b ?? none('b', a?.end ?? h(13))]
}
export const timerStart = (day: Day) => day.edges?.timer ?? TIMER_START
const span = (g: { from: number; to: number } | null) => ({ start: (g ?? GAP).from, end: (g ?? GAP).to })
/** The time with nothing recorded between the tasks and the call. It is only what is left: it holds no place, and nothing stops at it. */
export function emptyIn(day: Day): { from: number; to: number } | null {
  const from = !gone(day, 'b') ? day.edges?.b ?? GAP.from : !gone(day, 'a') ? day.overlap?.switchAt ?? OVERLAP.to : h(13), to = day.timer?.end === null ? GAP.to : timerStart(day)
  return to > from ? { from, to } : null
}
const ORDER = ['a', 'b', 'gap', 'timer']
/** How far an entry can go: up to the next real entry on each side, or to the end of the day. */
export function limits(list: Entry[], id: string): [number, number] {
  const at = ORDER.indexOf(id)
  return [Math.max(0, ...list.filter((e) => ORDER.indexOf(e.id) < at).map((e) => e.end)), Math.min(MIDNIGHT, ...list.filter((e) => ORDER.indexOf(e.id) > at).map((e) => e.start))]
}
/** Answers from two devices, or one taken back, can end up on the same time. Nothing is counted twice: the moved times go back, or the question is asked again. */
function tidy(day: Day): Day {
  const read = (d: Day) => { const list = entries(d, 2 * MIDNIGHT), [a, b] = tasksOf(list); return { a, b, t: list.find((e) => e.id === 'timer') } }
  let d = day
  const { a, b, t } = read(d)
  if (d.edges && ((bothTasks(d) && (a.start >= a.end || b.start >= b.end || a.start >= b.start)) || (t && b.end > t.start) || (t && t.start >= t.end))) d = { ...d, edges: undefined }
  if (d.gap?.kind === 'worked') { const now = read(d); if (d.gap.from < now.b.end || (now.t && d.gap.to > now.t.start)) d = { ...d, gap: null } }
  return d
}
export function entries(day: Day, now: number, disputed: Key[] = []): Entry[] {
  const list: Entry[] = [
    { id: 'a', start: day.edges?.a ?? h(13), end: day.overlap ? day.overlap.switchAt : h(14, 10), label: nameOf(day, 'a'), source: 'laptop' },
    { id: 'b', start: day.overlap ? day.overlap.next ?? day.overlap.switchAt : h(13, 50), end: day.edges?.b ?? h(14, 30), label: nameOf(day, 'b'), source: 'laptop' },
  ].filter((e) => !gone(day, e.id)) as Entry[]
  const start = timerStart(day)
  if (disputed.includes('gap')) list.push({ id: 'gap', ...span(emptyIn(day)), label: 'Empty time', source: 'added', disputed: true })
  else if (day.gap?.kind === 'worked') list.push({ id: 'gap', start: day.gap.from, end: day.gap.to, label: day.gap.note || 'Client work', source: day.gap.at < MIDNIGHT ? 'laptop' : 'added' })
  if (disputed.includes('timer')) list.push({ id: 'timer', start, end: Math.max(PLANNED_END, start + 30), label: nameOf(day, 'timer'), source: 'phone', disputed: true })
  else if (!day.timer || day.timer.end === 'running') list.push({ id: 'timer', start, end: now, label: nameOf(day, 'timer'), source: 'phone', running: true })
  else if (day.timer.end !== null) list.push({ id: 'timer', start, end: day.timer.end, label: nameOf(day, 'timer'), source: 'phone' })
  return list
}
/** Adds yesterday up. An entry belongs to the day it started, with all its hours, even past midnight. A disputed entry never counts. */
export const total = (list: Entry[]) => list.filter((e) => !e.disputed).reduce((sum, e) => sum + e.end - e.start, 0)
export const openKeys = (day: Day) => KEYS.filter((k) => !day[k] && (k !== 'gap' || emptyIn(day)) && (k !== 'overlap' || bothTasks(day)))
export const conflictKeys = (c: Conflicts) => KEYS.filter((k) => c[k])
export const settled = (s: State) => !conflictKeys(s.conflicts).length && openKeys(s.cloud).length === 0

export function clock(min: number) {
  const m = ((Math.floor(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
/** Same as clock, but says so when the time is after midnight. */
export const when = (min: number) => clock(min) + (min >= MIDNIGHT ? ' next day' : '')
export function dur(min: number) {
  const m = Math.floor(min), hours = Math.floor(m / 60), rest = m % 60
  return hours && rest ? `${hours}h ${rest}m` : hours ? `${hours}h` : `${rest}m`
}
export const money = (min: number) => `$${((Math.floor(min) * RATE) / 60).toFixed(0).replace(/\B(?=(\d{3})+$)/g, ',')}`

/** Times are picked, not typed, and only from the ones that can be true. */
export const fit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
/** Hours count on past 24 when the range crosses midnight. */
export const hoursIn = (min: number, max: number) => range(Math.floor(min / 60), Math.floor(max / 60))
export const minutesIn = (hour: number, min: number, max: number) => range(Math.max(min, hour * 60) % 60, Math.min(max, hour * 60 + 59) % 60)

/** The same change in short, for a list that shows before and after side by side. */
export function change(key: Key, day: Day): { name: string; before: string; after: string } {
  const { after } = describe(key, day)
  if (key === 'timer') return { name: nameOf(day, 'timer'), before: `Running since ${clock(timerStart(day))}`, after }
  if (key === 'overlap') return { name: 'Overlapping entries', before: '20m counted twice', after: day.overlap && !day.overlap.next && bothTasks(day) ? `Switched at ${clock(day.overlap.switchAt)}` : after }
  return { name: '14:30 to 16:30', before: 'Nothing recorded', after: day.gap?.kind === 'worked' && day.gap.from === GAP.from && day.gap.to === GAP.to ? `${dur(GAP.to - GAP.from)} added` : after }
}
export function describe(key: Key, day: Day): { before: string; after: string } {
  if (key === 'timer') {
    const before = 'Timer running since 16:30'
    if (!day.timer) return { before, after: 'Not checked' }
    return { before, after: day.timer.end === 'running' ? 'Still running, confirmed' : day.timer.end === null ? 'Entry removed' : `Ended at ${when(day.timer.end)}, ${dur(day.timer.end - timerStart(day))}` }
  }
  if (key === 'overlap' && !bothTasks(day)) return { before: '20m counted twice', after: `${day.removed!.map((id) => nameOf(day, id)).join(' and ')} removed` }
  if (key === 'overlap') return { before: '20m counted twice', after: day.overlap?.next ? `${nameOf(day, 'a')} until ${clock(day.overlap.switchAt)}, ${nameOf(day, 'b')} from ${clock(day.overlap.next)}` : day.overlap ? `Switched tasks at ${clock(day.overlap.switchAt)}` : 'Not checked' }
  const before = '14:30 to 16:30, nothing recorded'
  if (!day.gap) return { before, after: 'Not checked' }
  if (day.gap.kind === 'worked') return { before, after: `Added ${clock(day.gap.from)} to ${clock(day.gap.to)}, ${dur(day.gap.to - day.gap.from)}` }
  return { before, after: day.gap.kind === 'off' ? 'Not worked, 0m added' : 'Not sure, not added to the total' }
}

const eventText = (key: Key, fix: Fix) => {
  if (key === 'timer') { const { end } = fix as TimerFix; return end === 'running' ? 'Timer confirmed as running' : end === null ? 'Entry removed' : `Timer ended at ${when(end)}` }
  return describe(key, { ...EMPTY, [key]: fix }).after
}
const union = (a: Key[], b: Key[]) => KEYS.filter((k) => a.includes(k) || b.includes(k))
/** Two edits match when they leave the same record, whoever made them and whenever. */
export function same(a: Fix, b: Fix): boolean {
  if ('end' in a && 'end' in b) return a.end === b.end
  if ('switchAt' in a && 'switchAt' in b) return a.switchAt === b.switchAt && (a.next ?? a.switchAt) === (b.next ?? b.switchAt)
  if (!('kind' in a) || !('kind' in b)) return false
  if (a.kind !== 'worked' || b.kind !== 'worked') return a.kind === b.kind
  return a.from === b.from && a.to === b.to && a.note === b.note
}

/** Copies the cloud to the phone while it is online. Offline, the phone keeps its own view. */
const mirror = (s: State): State => (s.phone.online ? { ...s, phone: { online: true, view: s.cloud, base: s.cloud, pending: [], today: s.today, todaySeen: s.todaySeen } } : s)
const without = (c: Conflicts, keys: Key[]): Conflicts => Object.fromEntries(Object.entries(c).filter(([k]) => !keys.includes(k as Key)))

export type Action =
  | { type: 'fix'; key: Key; fix: Fix }
  | { type: 'choose'; key: Key; from: Device; by: Device; at: number }
  | { type: 'online'; online: boolean; at: number }
  | { type: 'seen'; by: Device }
  | { type: 'plan'; today: Block[]; text: string; by: Device; at: number }
  | { type: 'rename'; id: string; name: string; by: Device; at: number }
  | { type: 'edges'; edges: Edges | undefined; by: Device; at: number }
  | { type: 'removed'; removed: string[] | undefined; by: Device; at: number }
  | { type: 'clear'; key: Key; by: Device; at: number }
  | { type: 'undo' | 'redo'; by: Device; at: number }
  | { type: 'dismiss'; device: Device }
  | { type: 'reminder'; on: boolean }
  | { type: 'preview' }
  | { type: 'nudge'; status: 'ask' | 'still' | 'ended' | 'quiet'; end?: number; by?: Device }
  | { type: 'load'; state: State }

export function reduce(s: State, a: Action): State {
  /** Tells the other device, unless it is a phone that cannot hear us yet. */
  const tell = (by: Device, notice: Notice): State['notice'] => {
    const other: Device = by === 'phone' ? 'laptop' : 'phone'
    return { ...s.notice, [by]: null, ...(other === 'laptop' || s.phone.online ? { [other]: notice } : {}) }
  }
  switch (a.type) {
    case 'load': return a.state
    case 'fix': {
      const { by, at } = a.fix
      if (by === 'phone' && !s.phone.online) {
        return { ...s, phone: { ...s.phone, pending: union(s.phone.pending, [a.key]), view: { ...s.phone.view, [a.key]: { ...a.fix, offline: true } } } }
      }
      const old = s.notice[by === 'phone' ? 'laptop' : 'phone']
      const keys = union(old?.kind === 'updated' && old.from === by ? old.keys : [], [a.key])
      return mirror({
        ...s, cloud: tidy({ ...s.cloud, [a.key]: a.fix }), conflicts: without(s.conflicts, [a.key]), undone: null,
        notice: tell(by, { kind: 'updated', from: by, keys }), history: [...s.history, { by, at, text: eventText(a.key, a.fix) }],
      })
    }
    case 'online': {
      if (a.online === s.phone.online) return s
      if (!a.online) return { ...s, phone: { ...s.phone, online: false } }
      const { pending, view, base } = s.phone
      const cloud = { ...s.cloud } as Record<Key, Fix | null>
      const conflicts: Conflicts = without(s.conflicts, pending)
      const matched: Key[] = [], taken: Key[] = []
      for (const k of pending) {
        const mine = s.cloud[k], theirs = view[k]!
        if (!mine || mine === base[k]) { cloud[k] = theirs; taken.push(k) }
        else if (same(mine, theirs)) matched.push(k)
        else Object.assign(conflicts, { [k]: { laptop: mine, phone: theirs } })
      }
      if (!bothTasks(cloud as Day)) delete conflicts.overlap
      const day = tidy(cloud as Day), kept = taken.filter((k) => day[k])
      taken.splice(0, taken.length, ...kept)
      const arrived = KEYS.filter((k) => !pending.includes(k) && s.cloud[k] !== base[k])
      const both = taken.length > 0 && arrived.length > 0
      const laptop: Notice | null = matched.length ? { kind: 'match', matched, keys: taken } : both ? { kind: 'combined', keys: taken } : taken.length ? { kind: 'updated', from: 'phone', keys: taken } : pending.length ? null : s.notice.laptop
      const phone: Notice | null = matched.length ? { kind: 'match', matched, keys: arrived } : both ? { kind: 'combined', keys: arrived }
        : arrived.length ? (arrived.every((k) => !s.cloud[k]) ? { kind: 'undone', from: 'laptop' } : { kind: 'updated', from: 'laptop', keys: arrived }) : pending.length ? null : s.phone.today !== s.today ? { kind: 'plan', from: 'laptop' } : s.notice.phone
      return mirror({
        ...s, todaySeen: s.todaySeen || s.phone.todaySeen, cloud: day, conflicts, undone: taken.length ? null : s.undone, phone: { ...s.phone, online: true }, notice: { laptop, phone },
        history: [...s.history, ...pending.map((k): Event => ({ by: 'phone', at: view[k]!.at, offline: true, text: eventText(k, view[k]!) }))],
      })
    }
    case 'choose': {
      const pair = s.conflicts[a.key]
      if (!pair) return s
      const fix = { ...pair[a.from], by: a.by, at: a.at, offline: false } as Fix
      return mirror({
        ...s, conflicts: without(s.conflicts, [a.key]), cloud: tidy({ ...s.cloud, [a.key]: fix }), undone: null,
        notice: tell(a.by, { kind: 'chosen', from: a.by, key: a.key }), history: [...s.history, { by: a.by, at: a.at, text: `Conflict resolved: ${eventText(a.key, fix).toLowerCase()}` }],
      })
    }
    case 'seen': return a.by === 'phone' && !s.phone.online ? { ...s, phone: { ...s.phone, todaySeen: true } } : mirror({ ...s, todaySeen: true })
    case 'plan': return mirror({ ...s, today: a.today, notice: tell(a.by, { kind: 'plan', from: a.by }), history: [...s.history, { by: a.by, at: a.at, text: a.text, plan: true }] })
    case 'rename': return mirror({ ...s, cloud: { ...s.cloud, names: { ...s.cloud.names, [a.id]: a.name } }, history: [...s.history, { by: a.by, at: a.at, text: `${nameOf(s.cloud, a.id)} renamed to ${a.name}` }] })
    case 'removed': return mirror({ ...s, cloud: tidy({ ...s.cloud, removed: a.removed }), conflicts: a.removed?.length ? without(s.conflicts, ['overlap']) : s.conflicts, undone: null, history: [...s.history, { by: a.by, at: a.at, text: a.removed?.length ? `${nameOf(s.cloud, a.removed.at(-1)!)} removed` : 'Entry restored' }] })
    case 'edges': return mirror({ ...s, cloud: { ...s.cloud, edges: a.edges }, history: [...s.history, { by: a.by, at: a.at, text: 'Times changed' }] })
    case 'clear': {
      const { key, by } = a
      if (by === 'phone' && !s.phone.online) return { ...s, phone: { ...s.phone, pending: s.phone.pending.filter((k) => k !== key), view: { ...s.phone.view, [key]: s.phone.base[key] } } }
      const old = s.cloud[key]
      if (!old) return s
      const other: Device = by === 'phone' ? 'laptop' : 'phone', told = s.notice[other]
      const keys = told?.kind === 'updated' ? told.keys.filter((k) => k !== key) : []
      return mirror({
        ...s, cloud: tidy({ ...s.cloud, [key]: null }), undone: null, notice: { ...s.notice, [other]: told?.kind === 'updated' ? (keys.length ? { ...told, keys } : null) : told },
        history: [...s.history, { by, at: a.at, text: `Undone: ${eventText(key, old).toLowerCase()}` }],
      })
    }
    case 'undo': case 'redo': {
      const back = a.type === 'undo'
      return mirror({
        ...s, cloud: back ? EMPTY : s.undone ?? s.cloud, undone: back ? s.cloud : null, conflicts: {},
        notice: tell(a.by, { kind: back ? 'undone' : 'redone', from: a.by }),
        history: [...s.history, { by: a.by, at: a.at, text: back ? 'All changes undone' : 'Changes restored' }],
      })
    }
    case 'dismiss': return { ...s, notice: { ...s.notice, [a.device]: null } }
    case 'reminder': return { ...s, reminder: a.on, nudge: a.on ? s.nudge : null }
    case 'preview': return { ...s, nudge: { block: s.today[0] ?? TODAY[0], status: 'soon', sample: true } }
    case 'nudge': {
      if (!s.nudge) return s
      if (a.status === 'quiet') return { ...s, nudge: s.nudge.sample ? null : { ...s.nudge, quiet: true } }
      return { ...s, nudge: { block: s.nudge.block, sample: s.nudge.sample, status: a.status, ...(a.status === 'ended' ? { end: a.end } : {}) } }
    }
  }
}

export type Scenario = 'online' | 'clean' | 'over' | 'same' | 'different' | Both
/** Two devices answered the same alerts apart, and one of them was offline. */
type Both = `${Key | 'all'}-${'merged' | 'conflict'}`
export const meets = (kind: string): kind is Both => /-(merged|conflict)$/.test(kind)
/** Offline cases start with the timer already ended on the phone, at 8:40, before it could sync. */
export function scenario(kind: Scenario): State {
  const s = initial()
  if (kind === 'online') return s
  if (meets(kind)) {
    const [on, how] = kind.split('-'), keys = KEYS.filter((k) => on === 'all' || on === k), mine = { by: 'laptop' as const, at: h(24 + 9, 5) }, theirs = { by: 'phone' as const, at: h(24 + 8, 40), offline: true }
    const day: Day = { timer: { ...mine, end: PLANNED_END }, overlap: { ...mine, switchAt: OVERLAP.to }, gap: { ...mine, kind: 'worked', ...GAP, note: '' } }, other: Day = how === 'merged' ? { timer: { ...day.timer!, ...theirs }, overlap: { ...day.overlap!, ...theirs }, gap: { ...day.gap!, ...theirs } } : { timer: { ...theirs, end: h(16, 50) }, overlap: { ...theirs, switchAt: OVERLAP.from }, gap: { ...theirs, kind: 'off' } }
    const only = (d: Day | null) => Object.fromEntries(KEYS.map((k) => [k, keys.includes(k) ? d && d[k] : day[k]])) as unknown as Day
    return { ...s, cloud: day, todaySeen: true, phone: { ...s.phone, online: false, base: only(null), view: only(other), pending: keys, todaySeen: true } }
  }
  if (kind === 'clean' || kind === 'over') {
    const stamp = { by: 'laptop' as const, at: PLANNED_END }
    const day: Day = { timer: { ...stamp, end: PLANNED_END }, overlap: { ...stamp, switchAt: OVERLAP.to }, gap: { ...stamp, kind: 'worked', ...GAP, note: 'Homepage design' } }
    const seen = kind === 'over'
    return { ...s, clean: true, cloud: day, todaySeen: seen, reminder: seen, nudge: seen ? { block: TODAY[0], status: 'soon', sample: false } : null, phone: { ...s.phone, view: day, base: day, todaySeen: seen } }
  }
  const fix: TimerFix = { by: 'phone', at: h(24 + 8, 40), end: kind === 'same' ? PLANNED_END : h(16, 50) }
  return reduce(reduce(s, { type: 'online', online: false, at: fix.at }), { type: 'fix', key: 'timer', fix })
}
