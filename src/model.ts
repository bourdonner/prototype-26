// The whole record lives here, as pure functions. The UI never does its own maths.
export type Device = 'laptop' | 'phone'
export type Key = 'timer' | 'overlap' | 'gap'
type Stamp = { by: Device; at: number; offline?: boolean }
/** end: null means "remove this entry" */
export type TimerFix = Stamp & { end: number | null }
export type OverlapFix = Stamp & { switchAt: number }
export type GapFix = Stamp & ({ kind: 'worked'; from: number; to: number; note: string } | { kind: 'off' } | { kind: 'unsure' })
export type Day = { timer: TimerFix | null; overlap: OverlapFix | null; gap: GapFix | null }
export type Notice =
  | { kind: 'updated'; from: Device; keys: Key[] }
  | { kind: 'match'; end: number | null; keys: Key[] }
  | { kind: 'combined'; keys: Key[] }
  | { kind: 'chosen'; from: Device; end: number | null }
  | { kind: 'undone'; from: Device }
  | { kind: 'redone'; from: Device }
  | { kind: 'reminder' }
export type Event = Stamp & { text: string }
export type State = {
  cloud: Day
  conflict: { laptop: TimerFix; phone: TimerFix } | null
  phone: { online: boolean; view: Day; pending: TimerFix | null }
  notice: { laptop: Notice | null; phone: Notice | null }
  undone: Day | null
  history: Event[]
  reminder: boolean
}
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
export const TIMER_START = h(16, 30)
export const PLANNED_END = h(17)
export const OVERLAP = { from: h(13, 50), to: h(14, 10) }
export const GAP = { from: h(14, 30), to: h(16, 30) }
export const KEYS: Key[] = ['timer', 'overlap', 'gap']
const EMPTY: Day = { timer: null, overlap: null, gap: null }

export const initial = (): State => ({
  cloud: EMPTY, conflict: null, phone: { online: true, view: EMPTY, pending: null },
  notice: { laptop: null, phone: null }, undone: null, history: [], reminder: false,
})

export function entries(day: Day, now: number, disputed = false): Entry[] {
  const list: Entry[] = [
    { id: 'a', start: h(13), end: day.overlap ? day.overlap.switchAt : h(14, 10), label: 'Homepage layout', source: 'laptop' },
    { id: 'b', start: day.overlap ? day.overlap.switchAt : h(13, 50), end: h(14, 30), label: 'Homepage copy', source: 'laptop' },
  ]
  if (day.gap?.kind === 'worked') list.push({ id: 'gap', start: day.gap.from, end: day.gap.to, label: day.gap.note || 'Client work', source: 'added' })
  if (disputed) list.push({ id: 'timer', start: TIMER_START, end: PLANNED_END, label: 'Client call', source: 'phone', disputed: true })
  else if (!day.timer) list.push({ id: 'timer', start: TIMER_START, end: now, label: 'Client call', source: 'phone', running: true })
  else if (day.timer.end !== null) list.push({ id: 'timer', start: TIMER_START, end: day.timer.end, label: 'Client call', source: 'phone' })
  return list
}
/** Adds entries up the way the record would be billed. A disputed entry never counts. */
export const total = (list: Entry[]) => list.filter((e) => !e.disputed).reduce((sum, e) => sum + e.end - e.start, 0)
export const openKeys = (day: Day) => KEYS.filter((k) => !day[k])
export const settled = (s: State) => !s.conflict && openKeys(s.cloud).length === 0

export function clock(min: number) {
  const m = ((Math.floor(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
export function dur(min: number) {
  const m = Math.floor(min), hours = Math.floor(m / 60), rest = m % 60
  return hours && rest ? `${hours}h ${rest}m` : hours ? `${hours}h` : `${rest}m`
}
export const money = (min: number) => `$${((Math.floor(min) * RATE) / 60).toFixed(0).replace(/\B(?=(\d{3})+$)/g, ',')}`
export const deviceName = (d: Device) => (d === 'phone' ? 'phone' : 'laptop')

/** Reads "16:50", "1650", "4:50 pm" or "5". Afternoon is assumed only when the morning reading cannot fit. */
export function parseTime(text: string, min: number, max: number): number | null {
  const m = text.trim().toLowerCase().match(/^(\d{1,2})(?:[:.h]?(\d{2}))?\s*(am|pm|a|p)?$/)
  if (!m) return null
  let hours = Number(m[1])
  const minutes = Number(m[2] ?? 0)
  if (hours > 23 || minutes > 59 || (m[3] && (hours < 1 || hours > 12))) return null
  if (m[3]) hours = (hours % 12) + (m[3][0] === 'p' ? 12 : 0)
  const value = h(hours, minutes)
  const options = !m[3] && hours < 12 ? [value, value + 720] : [value]
  return options.find((v) => v >= min && v <= max) ?? null
}

export function describe(key: Key, day: Day): { before: string; after: string } {
  if (key === 'timer') {
    const before = 'Timer still running since 16:30'
    if (!day.timer) return { before, after: 'Not fixed yet' }
    return { before, after: day.timer.end === null ? 'Entry removed' : `Ended at ${clock(day.timer.end)}, ${dur(day.timer.end - TIMER_START)}` }
  }
  if (key === 'overlap') return { before: '20 minutes counted twice', after: day.overlap ? `Switched tasks at ${clock(day.overlap.switchAt)}` : 'Not fixed yet' }
  const before = 'Nothing from 14:30 to 16:30'
  if (!day.gap) return { before, after: 'Not fixed yet' }
  if (day.gap.kind === 'worked') return { before, after: `Added ${clock(day.gap.from)} to ${clock(day.gap.to)}, ${dur(day.gap.to - day.gap.from)}` }
  return { before, after: day.gap.kind === 'off' ? 'Not working, nothing added' : 'Not sure, left out of the total' }
}

const endText = (end: number | null) => (end === null ? 'Removed the phone entry' : `Ended the timer at ${clock(end)}`)
const union = (a: Key[], b: Key[]) => KEYS.filter((k) => a.includes(k) || b.includes(k))
const changed = (a: Day, b: Day) => KEYS.filter((k) => a[k] !== b[k])

/** Copies the cloud to the phone while it is online. Offline, the phone keeps its own view. */
const mirror = (s: State): State => (s.phone.online ? { ...s, phone: { ...s.phone, view: s.cloud, pending: null } } : s)

export type Action =
  | { type: 'fix'; key: 'timer'; fix: TimerFix }
  | { type: 'fix'; key: 'overlap'; fix: OverlapFix }
  | { type: 'fix'; key: 'gap'; fix: GapFix }
  | { type: 'online'; online: boolean; at: number }
  | { type: 'choose'; fix: TimerFix }
  | { type: 'undo'; by: Device; at: number }
  | { type: 'redo'; by: Device; at: number }
  | { type: 'dismiss'; device: Device }
  | { type: 'reminder'; on: boolean }
  | { type: 'preview' }
  | { type: 'load'; state: State }

export function reduce(s: State, a: Action): State {
  switch (a.type) {
    case 'load': return a.state
    case 'fix': {
      const { by, at } = a.fix
      if (by === 'phone' && !s.phone.online) {
        const fix = { ...a.fix, offline: true } as TimerFix
        return { ...s, phone: { ...s.phone, pending: fix, view: { ...s.phone.view, timer: fix } } }
      }
      const text = a.key === 'timer' ? endText(a.fix.end) : describe(a.key, { ...EMPTY, [a.key]: a.fix }).after
      const other: Device = by === 'phone' ? 'laptop' : 'phone'
      const old = s.notice[other]
      const keys = union(old?.kind === 'updated' && old.from === by ? old.keys : [], [a.key])
      const reaches = other === 'laptop' || s.phone.online
      return mirror({
        ...s, cloud: { ...s.cloud, [a.key]: a.fix }, conflict: a.key === 'timer' ? null : s.conflict, undone: null,
        notice: { ...s.notice, [by]: null, ...(reaches ? { [other]: { kind: 'updated', from: by, keys } } : {}) },
        history: [...s.history, { by, at, text }],
      })
    }
    case 'online': {
      if (a.online === s.phone.online) return s
      if (!a.online) return { ...s, phone: { ...s.phone, online: false } }
      const { pending, view } = s.phone
      const base: State = { ...s, phone: { ...s.phone, online: true } }
      const arrived = changed({ ...view, timer: null }, { ...s.cloud, timer: null })
      if (pending) {
        const history: Event[] = [...s.history, { by: 'phone', at: pending.at, offline: true, text: endText(pending.end) }]
        const mine = s.cloud.timer
        if (!mine) {
          return mirror({
            ...base, history, cloud: { ...s.cloud, timer: pending }, undone: null,
            notice: {
              laptop: arrived.length ? { kind: 'combined', keys: ['timer'] } : { kind: 'updated', from: 'phone', keys: ['timer'] },
              phone: arrived.length ? { kind: 'combined', keys: arrived } : null,
            },
          })
        }
        if (mine.end === pending.end) {
          return mirror({ ...base, history, notice: { laptop: { kind: 'match', end: mine.end, keys: [] }, phone: { kind: 'match', end: mine.end, keys: arrived } } })
        }
        return mirror({ ...base, history, conflict: { laptop: mine, phone: pending }, notice: { laptop: null, phone: arrived.length ? { kind: 'updated', from: 'laptop', keys: arrived } : null } })
      }
      const keys = changed(view, s.cloud)
      if (!keys.length) return mirror(base)
      const reverted = keys.every((k) => !s.cloud[k])
      return mirror({ ...base, notice: { ...s.notice, phone: reverted ? { kind: 'undone', from: 'laptop' } : { kind: 'updated', from: 'laptop', keys } } })
    }
    case 'choose': {
      const other: Device = a.fix.by === 'phone' ? 'laptop' : 'phone'
      const reaches = other === 'laptop' || s.phone.online
      return mirror({
        ...s, conflict: null, cloud: { ...s.cloud, timer: a.fix }, undone: null,
        notice: { ...s.notice, [a.fix.by]: null, ...(reaches ? { [other]: { kind: 'chosen', from: a.fix.by, end: a.fix.end } } : {}) },
        history: [...s.history, { by: a.fix.by, at: a.fix.at, text: `Chose: ${endText(a.fix.end).toLowerCase()}` }],
      })
    }
    case 'undo': case 'redo': {
      const back = a.type === 'undo'
      const other: Device = a.by === 'phone' ? 'laptop' : 'phone'
      const reaches = other === 'laptop' || s.phone.online
      return mirror({
        ...s, cloud: back ? EMPTY : s.undone ?? s.cloud, undone: back ? s.cloud : null, conflict: null,
        notice: { ...s.notice, [a.by]: null, ...(reaches ? { [other]: { kind: back ? 'undone' : 'redone', from: a.by } } : {}) },
        history: [...s.history, { by: a.by, at: a.at, text: back ? 'Undid all changes' : 'Brought the changes back' }],
      })
    }
    case 'dismiss': return { ...s, notice: { ...s.notice, [a.device]: null } }
    case 'reminder': return { ...s, reminder: a.on, notice: a.on || s.notice.phone?.kind !== 'reminder' ? s.notice : { ...s.notice, phone: null } }
    case 'preview': return { ...s, notice: { ...s.notice, phone: { kind: 'reminder' } } }
  }
}

export type Scenario = 'online' | 'same' | 'different'
/** Offline cases start with the timer already ended on the phone, at 8:40, before it could sync. */
export function scenario(kind: Scenario): State {
  const s = initial()
  if (kind === 'online') return s
  const fix: TimerFix = { by: 'phone', at: h(24 + 8, 40), end: kind === 'same' ? PLANNED_END : h(16, 50) }
  return reduce(reduce(s, { type: 'online', online: false, at: fix.at }), { type: 'fix', key: 'timer', fix })
}
