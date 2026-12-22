// Turns a sentence into a proposed plan. A stand-in for the language model: same input, same output, a small set of requests.
import { clock, dur, type Block } from './model.ts'

/** "Homepage design and call" is two tasks. The name says so, which is all this looks at. */
export function twoTasks(b: Block): [string, string] | null {
  const [first, second, more] = b.label.split(/\s+(?:and|&|\+)\s+/i)
  return first && second && !more && b.end - b.start >= 30 ? [first, second[0].toUpperCase() + second.slice(1)] : null
}
export const splitBlock = (plan: Block[], b: Block, at: number): Block[] => {
  const names = twoTasks(b)
  return names ? plan.flatMap((p) => (p.id === b.id ? [{ ...p, label: names[0], end: at }, { id: `${p.id}-2`, label: names[1], start: at, end: p.end }] : [p])) : plan
}

export function overlapIn(plan: Block[]): string | null {
  const next = [...plan].sort((a, b) => a.start - b.start), hit = next.findIndex((b, i) => i > 0 && b.start < next[i - 1].end)
  return hit < 0 ? null : `${next[hit - 1].label} and ${next[hit].label} overlap for ${dur(Math.min(next[hit - 1].end, next[hit].end) - next[hit].start)}.`
}

export type Change = { id: string; before: string | null; after: string | null }
export type Reading = { ok: true; next: Block[]; changes: Change[]; overlap: string | null } | { ok: false; message: string }

const DAY = 1440, HINT = 'Example: “Add invoice review at 4 pm for 1 hour.”'
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const clean = (s: string) => WORDS.reduce((t, w, i) => t.replace(new RegExp(`\\b${w}\\b`, 'g'), String(i)), s.toLowerCase()
  .replace(/half an hour|half hour/g, '30 minutes').replace(/\b(an|1) hour and a half\b/g, '1.5 hours').replace(/\ban hour\b/g, '1 hour').replace(/\bnoon\b/g, '12 pm')
  .replace(/\b([ap])\.?\s?m\b\.?/g, '$1m').replace(/(\d{1,2})\.(\d{2})(?=\s*(am|pm)\b)/g, '$1:$2').replace(/[?!,“”"]/g, ' ').replace(/\.(?!\d)/g, ' ')).replace(/\s+/g, ' ').trim()

const DURATION = /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b(?:\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?|m)\b)?|(\d+)\s*(?:minutes?|mins?|m)\b/
const lengthIn = (s: string) => { const m = s.match(DURATION); return m ? Math.round(m[3] ? +m[3] : +m[1] * 60 + +(m[2] ?? 0)) : null }
/** Without am or pm, an hour before 8 is read as the afternoon. The proposal shows the time, so a wrong guess is visible. */
function timeIn(s: string) {
  const m = s.replace(new RegExp(DURATION, 'g'), ' ').match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/)
  if (!m || +m[1] > 23 || +(m[2] ?? 0) > 59) return null
  const hour = m[3] ? (+m[1] % 12) + (m[3] === 'pm' ? 12 : 0) : +m[1] < 8 ? +m[1] + 12 : +m[1]
  return DAY + hour * 60 + +(m[2] ?? 0)
}
function blockIn(s: string, plan: Block[]) {
  const sorted = [...plan].sort((a, b) => a.start - b.start)
  if (/\bfirst\b/.test(s)) return sorted[0]
  if (/\b(last|second)\b/.test(s)) return /last/.test(s) ? sorted.at(-1) : sorted[1]
  const score = (b: Block) => b.label.toLowerCase().split(' ').filter((w) => w.length > 2 && new RegExp(`\\b${w.replace(/[^a-z0-9]/g, '').replace(/s$/, '')}s?\\b`).test(s)).length
  const best = Math.max(0, ...sorted.map(score)), hits = sorted.filter((b) => score(b) === best)
  return best && hits.length === 1 ? hits[0] : undefined
}
const line = (b: Block) => `${b.label}, ${clock(b.start)} to ${clock(b.end)}`

function step(s: string, plan: Block[]): Block[] | string {
  const named = blockIn(s, plan), long = lengthIn(s), at = timeIn(s)
  const put = (b: Block) => plan.map((p) => (p.id === b.id ? b : p))
  const unknown = `Task not found. Planned today: ${plan.map((b) => b.label).join(', ') || 'nothing'}.`
  if (/\b(add|create|schedule|new)\b/.test(s)) {
    const label = s.replace(/^.*?\b(add|create|schedule|new)\b/, '').replace(DURATION, ' ').split(/\b(?:at|from|for|to|of|today)\b/).map((t) => t.replace(/\b(a|an|the|task|called|block|new|\d+)\b/g, ' ').trim()).find(Boolean)
    if (!label) return 'Task name missing. Example: “Add invoice review at 4 pm for 1 hour.”'
    const start = at ?? Math.max(DAY + 600, ...plan.map((b) => b.end))
    return [...plan, { id: `n${plan.length}-${start}`, label: label[0].toUpperCase() + label.slice(1).replace(/\s+/g, ' '), start, end: start + (long ?? 60) }]
  }
  if (/\b(remove|delete|cancel|skip|drop)\b/.test(s)) return named ? plan.filter((b) => b.id !== named.id) : unknown
  if (/\b(only|at most|maximum|no more than)\b/.test(s) && long && !named) {
    let room = long
    return [...plan].sort((a, b) => a.start - b.start).flatMap((b) => { const d = Math.min(room, b.end - b.start); room -= d; return d ? [{ ...b, end: b.start + d }] : [] })
  }
  const by = long && (/\b(later|earlier)\b/.test(s) || /\b(move|push|shift|delay)\b.*\bby\b/.test(s)) ? (/\bearlier\b/.test(s) ? -long : long) : null
  if (by !== null) {
    if (named) return put({ ...named, start: named.start + by, end: named.end + by })
    return /\b(everything|all|day|plan|start)\b/.test(s) ? plan.map((b) => ({ ...b, start: b.start + by, end: b.end + by })) : unknown
  }
  if (long && /\b(shorten|cut|reduce|extend|make|set|change|lengthen)\b/.test(s)) {
    if (!named) return unknown
    const was = named.end - named.start, now = /\bby\b/.test(s) ? was + (/\b(shorten|cut|reduce)\b/.test(s) ? -long : long) : long
    return now > 0 ? put({ ...named, end: named.start + now }) : 'The task would have 0m. To delete it, say “Remove”.'
  }
  if (at !== null && /\b(move|start|push|shift|reschedule|change|begin|set|do)\b/.test(s)) {
    if (named) return put({ ...named, start: at, end: at + named.end - named.start })
    if (!/\b(start|begin|everything|all|day)\b/.test(s) || !plan.length) return unknown
    const shift = at - Math.min(...plan.map((b) => b.start))
    return plan.map((b) => ({ ...b, start: b.start + shift, end: b.end + shift }))
  }
  return `Request not recognized. ${HINT}`
}

/** `now` keeps a task from being planned in the past. */
export function interpret(text: string, plan: Block[], now = 0): Reading {
  const verbs = 'add|create|schedule|remove|delete|cancel|skip|drop|move|start|push|shift|reschedule|make|shorten|cut|extend|set|change'
  const parts = clean(text).split(new RegExp(`\\b(?:and then|then|and)\\b (?=(?:${verbs})\\b)`)).map((s) => s.trim()).filter(Boolean)
  if (!parts.length) return { ok: false, message: `No request received. ${HINT}` }
  let next = plan
  for (const s of parts) { const r = step(s, next); if (typeof r === 'string') return { ok: false, message: r }; next = r }
  next = [...next].sort((a, b) => a.start - b.start)
  if (next.some((b) => b.start < DAY || b.end > DAY * 2)) return { ok: false, message: 'The new time is outside today.' }
  const gone = next.find((b) => b.start < Math.floor(now) && !plan.some((p) => p.id === b.id && p.start === b.start))
  if (gone) return { ok: false, message: `${clock(gone.start)} has passed. Now ${clock(now)}.` }
  const changes: Change[] = []
  for (const b of plan) { const n = next.find((x) => x.id === b.id); if (!n) changes.push({ id: b.id, before: line(b), after: null }); else if (line(n) !== line(b)) changes.push({ id: b.id, before: line(b), after: line(n) }) }
  for (const n of next) if (!plan.some((b) => b.id === n.id)) changes.push({ id: n.id, before: null, after: line(n) })
  if (!changes.length) return { ok: false, message: 'The plan already matches this request.' }
  return { ok: true, next, changes, overlap: overlapIn(next) }
}
