// Any number of entries at the same time. A test apart from the main flow, with a day of its own.

/** A stretch of one entry. An entry that pauses for another one ends up with more than one. */
export type Piece = { id: string; label: string; start: number; end: number }
/** A stretch where more than one entry was running. */
export type Slice = { start: number; end: number; ids: string[] }

const h = (hours: number, minutes = 0) => hours * 60 + minutes
export const PILE: Piece[] = [
  { id: 'design', label: 'Homepage design', start: h(9), end: h(11, 30) },
  { id: 'call', label: 'Client call', start: h(10), end: h(10, 45) },
  { id: 'emails', label: 'Emails', start: h(10, 30), end: h(11) },
  { id: 'review', label: 'Brand review', start: h(12, 30), end: h(13, 15) },
  { id: 'blog', label: 'Blog images', start: h(14), end: h(16) },
  { id: 'news', label: 'Newsletter', start: h(15), end: h(16, 30) },
  { id: 'invoice', label: 'Invoice', start: h(15, 30), end: h(17) },
  { id: 'report', label: 'Weekly report', start: h(15, 45), end: h(16, 15) },
]

const byStart = (a: Piece, b: Piece) => a.start - b.start || b.end - a.end
export const sum = (list: Piece[]) => list.reduce((n, p) => n + p.end - p.start, 0)

/** Entries that overlap, directly or through another one, are one question. */
export function groups(list: Piece[]): Piece[][] {
  const out: Piece[][] = []
  let end = -Infinity
  for (const p of [...list].sort(byStart)) {
    if (p.start < end) out.at(-1)!.push(p); else out.push([p])
    end = Math.max(end, p.end)
  }
  return out.filter((g) => g.length > 1)
}

function cuts(group: Piece[]): Slice[] {
  const points = [...new Set(group.flatMap((p) => [p.start, p.end]))].sort((a, b) => a - b)
  return points.slice(1).map((end, i) => ({ start: points[i], end, ids: group.filter((p) => p.start < end && p.end > points[i]).map((p) => p.id) })).filter((s) => s.ids.length)
}
/** The stretches that need one task each. */
export const contested = (group: Piece[]) => cuts(group).filter((s) => s.ids.length > 1)

/** Gives each contested stretch to one entry. Without an answer for a stretch, it stays as it is. */
export function settle(list: Piece[], group: Piece[], pick: (s: Slice) => string | null): Piece[] {
  const kept: Piece[] = []
  for (const s of cuts(group)) {
    const one = s.ids.length > 1 ? pick(s) : null
    for (const id of one ? [one] : s.ids) {
      const last = kept.findLast((p) => p.id === id)
      if (last?.end === s.start) last.end = s.end
      else kept.push({ id, label: group.find((p) => p.id === id)!.label, start: s.start, end: s.end })
    }
  }
  return [...list.filter((p) => !group.includes(p)), ...kept].sort(byStart)
}
/** The entry that began last has the time, and the earlier ones go on when it ends. On a tie, the shorter one. */
export const lastStarted = (group: Piece[]) => (s: Slice) => group.filter((p) => s.ids.includes(p.id) && p.start < s.end && p.end > s.start).sort(byStart).at(-1)!.id
export const only = (id: string) => (s: Slice) => (s.ids.includes(id) ? id : null)

/** Moves one end of an entry, by its place in the list. */
export const shift = (list: Piece[], i: number, side: 'start' | 'end', at: number) => list.map((p, n) => (n === i ? { ...p, [side]: at } : p))
/** An end stops at the other end of its own entry, and at entries that are not part of the question. The ones that overlap can be crossed. */
export function room(list: Piece[], i: number, ids: string[], side: 'start' | 'end'): [number, number] {
  const p = list[i], rest = list.filter((o) => !ids.includes(o.id))
  return side === 'start' ? [Math.max(0, ...rest.filter((o) => o.end <= p.start).map((o) => o.end)), p.end - 1] : [p.start + 1, Math.min(1440, ...rest.filter((o) => o.start >= p.end).map((o) => o.start))]
}

/** Columns for the calendar: each entry takes the first one that is free. */
export function lanes(list: Piece[]): Map<Piece, [lane: number, of: number]> {
  const out = new Map<Piece, [number, number]>()
  for (const g of groups(list)) {
    const ends: number[] = [], at = g.map((p) => { const i = ends.findIndex((e) => e <= p.start), lane = i < 0 ? ends.length : i; ends[lane] = p.end; return lane })
    g.forEach((p, i) => out.set(p, [at[i], ends.length]))
  }
  return out
}
