import type { Device, Scenario } from './model'

/** While true, each note can be kept or deleted, and the list of decisions can be copied. */
export const REVIEW = false

export type Note = {
  id: string; title: string; text: string; on: Device[]
  /** Told in the main story: shown first */
  main?: true
  /** Only when it stays on the screen this long, for what is also passed by on the way to something else */
  wait?: number
  /** Where it can be seen */
  at: Scenario
  /** The part of the screen it is about, or nothing when that part is not there */
  find: (root: Element, device: Device) => Element | null | undefined
}

const sel = (s: string) => (r: Element) => r.querySelector(s)
/** What is under the first words of a check is not there yet. */
const after = (f: Note['find']): Note['find'] => (r, d) => (r.querySelector('.hello') ? null : f(r, d))
/** The question of the main flow with this title */
const asks = (title: RegExp) => after((r) => (r.querySelector('.pile-day, .pile-strip, [data-conflict]') ? null : [...r.querySelectorAll('.question h2')].find((e) => title.test(e.textContent ?? '') && !e.closest('[inert]'))))
const both: Device[] = ['laptop', 'phone']
const overlap = asks(/^Overlapping/)

/** What this prototype adds to the time tracker. */
export const NOTES: Note[] = [
  { id: 'notification', main: true, on: ['phone'], at: 'online', title: 'System notification', text: 'Sent the next morning if yesterday’s entries need review.', find: (r) => [...r.querySelectorAll('.lock:not(.gone) .lock-card')].find((e) => /yesterday/.test(e.textContent ?? '')) },
  { id: 'reminder', main: true, on: both, at: 'online', title: 'Daily reminder', text: 'The sun and moon move back to yesterday before the first question.', find: sel('[aria-label="Check yesterday"] .hello') },
  { id: 'overlap', main: true, on: both, at: 'online', title: 'Overlapping entries', text: '20 minutes were counted twice. Selecting when the task changed removes the overlap.', find: overlap },
  { id: 'drag', main: true, on: ['laptop'], at: 'online', title: 'Timeline adjustment', text: 'Drag the edge to the time the task changed.', find: (r, d) => overlap(r, d) && r.querySelector('.modal .tl .handle') },
  { id: 'gap', main: true, on: both, at: 'online', title: 'Planned vs. recorded', text: 'The plan serves as a reference. No time is added without confirmation.', find: asks(/^Planned time/) },
  { id: 'timer', main: true, on: both, at: 'online', title: 'Forgotten timer', text: 'Timers over 8h are flagged but can remain active if work continues.', find: asks(/^Timer running/) },
  { id: 'question', main: true, on: ['phone'], at: 'online', title: 'One question at a time', text: 'Only the relevant part of the day is shown.', find: after(sel('.day-page .strip')) },
  { id: 'result', main: true, on: both, at: 'online', title: 'Yesterday reviewed', text: 'All devices show the same total hours and billable amount.', find: (r) => (r.querySelector('.offline-note') ? null : r.querySelector('.checked .big')) },
  { id: 'browser', main: true, on: ['laptop'], at: 'over', title: 'Browser notification', text: 'Sent 20 minutes after the planned end if the timer is still running.', find: sel('.nd:not(.nd-soon)') },
  { id: 'activity', main: true, on: ['phone'], at: 'over', title: 'Live Activity', text: 'The same question appears on the lock screen 20 minutes after the planned end.', find: sel('.lock:not(.gone) .la') },
  { id: 'conflict', main: true, on: both, at: 'timer-conflict', title: 'Sync conflict', text: 'The latest answer does not override the other. One must be selected.', find: after(sel('.conflict-alert')) },
  { id: 'versus', main: true, on: ['laptop'], at: 'timer-conflict', title: 'Side-by-side answers', text: 'Both saved times appear on the timeline. Selecting a column selects that answer.', find: after(sel('.tl.versus .tl-head')) },
  { id: 'offline', main: true, on: both, at: 'timer-merged', title: 'Offline answers', text: 'Saved locally and synced when the connection returns.', find: sel('.offline-note, .sync-card.offline, .ph-offline') },
  { id: 'sync', on: both, at: 'online', title: 'Sync status', text: 'Shows whether changes are syncing or have reached all devices.', find: sel('.sync-card:not(.offline):not(.conflict)') },
  { id: 'merged', on: both, at: 'all-merged', title: 'Matching answers merged', text: 'Identical answers from two devices are counted once.', find: sel('.notice.match') },
  { id: 'changes', on: both, at: 'online', title: 'Changes across devices', text: 'Shows what changed on another device.', find: sel('.notice:not(.match)') },
  { id: 'total', on: ['laptop'], at: 'online', title: 'Total before saving', text: 'Total hours and billable amount reflect the selected answer.', find: after((r) => r.querySelector('.modal .choice[data-checked]') && r.querySelector('.modal .sum .total')) },
  { id: 'skip', on: ['laptop'], at: 'online', title: 'Skip for now', text: 'Skipped alerts remain on the calendar.', find: after(sel('.modal .skip')) },
  { id: 'undo', on: ['phone'], at: 'online', title: 'Undo', text: 'The last answer can be undone.', find: sel('.day-toast') },
  { id: 'picker', on: both, at: 'online', title: 'Time picker', text: 'Only valid times are available. Scroll or type to select.', find: sel('.wheel.open, .ios-pop') },
  { id: 'plan', on: both, at: 'clean', title: 'Daily plan', text: 'Offered once a day. Never opens automatically.', find: sel('.invite') },
  { id: 'split', on: both, at: 'clean', title: 'Suggested split', text: 'A planned block containing two tasks can be split.', find: after(sel('.modal .pin.tip, .agenda .tip')) },
  { id: 'ai', on: both, at: 'clean', title: 'AI plan editing', text: 'Today’s plan can be edited through voice or text.', find: after(sel('.ai-fab, .chat header')) },
  { id: 'proposal', on: both, at: 'clean', title: 'Proposed change', text: 'Changes are applied only after selecting Apply.', find: sel('.voice-plan') },
  { id: 'alerts', wait: 1500, on: ['phone'], at: 'online', title: 'Alerts first', text: 'Each alert opens its corresponding question.', find: sel('.ph-app:not([inert]) .ph-alerts') },
  { id: 'calendar', wait: 1800, on: ['laptop'], at: 'online', title: 'Calendar alerts', text: 'Unanswered alerts remain on their entries. Selecting the icon opens the question.', find: sel('.wk .pin:not(.tip):not(.settled)') },
  { id: 'details', on: ['laptop'], at: 'online', title: 'Entry details', text: 'Entry details and alerts share a panel without blocking the page.', find: sel('.wk-pop') },
  { id: 'island', on: ['phone'], at: 'over', title: 'Dynamic Island', text: 'The running timer remains visible after the phone is unlocked.', find: sel('.la.island') },
]
