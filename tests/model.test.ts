import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as m from '../src/model.ts'
import * as pile from '../src/stack.ts'
import { interpret, splitBlock, twoTasks } from '../src/plan.ts'

const at = m.MORNING
const run = (s: m.State, ...as: m.Action[]) => as.reduce(m.reduce, s)
const timer = (end: number | null, by: m.Device = 'laptop'): m.Action => ({ type: 'fix', key: 'timer', fix: { by, at, end } })
const overlap = (switchAt: number): m.Action => ({ type: 'fix', key: 'overlap', fix: { by: 'laptop', at, switchAt } })
const gap = (fix: object): m.Action => ({ type: 'fix', key: 'gap', fix: { by: 'laptop', at, ...fix } as m.GapFix })
const online = (v: boolean): m.Action => ({ type: 'online', online: v, at })
const sum = (s: m.State) => m.total(m.entries(s.cloud, at, m.conflictKeys(s.conflicts)))
const phoneSum = (s: m.State) => m.total(m.entries(s.phone.view, at, s.phone.online ? m.conflictKeys(s.conflicts) : []))
const worked = { kind: 'worked', from: 870, to: 990, note: '' }

test('starts wrong: overlap counted twice and a timer that ran past midnight', () => { assert.equal(sum(m.initial()), 70 + 40 + 1002) })
test('each answer moves the total to the right place', () => {
  let s = run(m.initial(), timer(1020)); assert.equal(sum(s), 140)
  s = run(s, overlap(850)); assert.equal(sum(s), 120)
  assert.equal(sum(run(s, gap({ kind: 'off' }))), 120)
  assert.equal(sum(run(s, gap({ kind: 'unsure' }))), 120)
  s = run(s, gap(worked)); assert.equal(sum(s), 240); assert.ok(m.settled(s)); assert.equal(phoneSum(s), 240)
})
test('the plan shows what may be missing, but adds nothing', () => {
  assert.deepEqual(m.plannedIn(870, 990).map((p) => [p.id, p.start, p.end]), [['p1', 870, 900], ['p2', 900, 990]]); assert.equal(sum(run(m.initial(), timer(1020))), 140)
})
test('the timer is over the limit that flags it', () => assert.ok(m.MORNING - m.TIMER_START > m.LONG_TIMER))
test('an answer can be taken back alone', () => {
  const s = m.reduce(run(m.initial(), timer(1020)), { type: 'clear', key: 'timer', by: 'phone', at: 2000 }); assert.equal(s.cloud.timer, null); assert.equal(s.phone.view.timer, null)
})
test('a clean day has nothing to check and matches its plan', () => {
  const s = m.scenario('clean'); assert.ok(m.settled(s)); assert.equal(m.total(m.entries(s.cloud, m.MORNING)), m.PLANNED); assert.equal(m.planned(m.TODAY), 300)
})
test('a request becomes a proposed plan', () => {
  const say = (t: string) => { const r = interpret(t, m.TODAY); return r.ok ? r.next.map((b) => `${b.label} ${m.clock(b.start)}-${m.clock(b.end)}`).join(' | ') : r.message }
  const [A, B] = ['Homepage revisions 10:00-12:00', 'Blog images and newsletter 13:00-16:00']
  for (const [t, want] of [
    ['Move blog images to 2 pm.', `${A} | Blog images and newsletter 14:00-17:00`], ['move the blog images to 2:30 p.m.', `${A} | Blog images and newsletter 14:30-17:30`], ['Remove homepage revisions', B],
    ['make blog images two hours', `${A} | Blog images and newsletter 13:00-15:00`], ['shorten the blog images by half an hour', `${A} | Blog images and newsletter 13:00-15:30`], ['Start at 11', 'Homepage revisions 11:00-13:00 | Blog images and newsletter 14:00-17:00'],
    ['push everything one hour later', 'Homepage revisions 11:00-13:00 | Blog images and newsletter 14:00-17:00'], ['Add invoice review at 4 pm for 1 hour', `${A} | ${B} | Invoice review 16:00-17:00`], ['add a call with Ana for 30 minutes', `${A} | ${B} | Call with ana 16:00-16:30`],
    ['I can only work 3 hours today', `${A} | Blog images and newsletter 13:00-14:00`], ['remove homepage revisions and move blog images to 10 am', 'Blog images and newsletter 10:00-13:00'],
  ]) assert.equal(say(t), want, t)
  assert.match(say('order a pizza'), /not recognized/); assert.match(say('remove the dentist'), /not found/); assert.match(say('move blog images to 11 pm'), /outside today/); assert.match(say(''), /No request/)
  const clash = interpret('move blog images to 11 am', m.TODAY); assert.ok(clash.ok && /overlap for 1h/.test(clash.overlap!))
})
test('a block with two tasks can be split, and the total stays the same', () => {
  const b = m.TODAY[1]; assert.deepEqual(twoTasks(b), ['Blog images', 'Newsletter']); assert.equal(twoTasks(m.TODAY[0]), null); assert.equal(twoTasks({ ...b, label: 'Android review' }), null)
  const next = splitBlock(m.TODAY, b, b.start + 120); assert.equal(m.planned(next), m.planned(m.TODAY)); assert.deepEqual(next.map((x) => x.label), ['Homepage revisions', 'Blog images', 'Newsletter']); assert.equal(next[2].start, next[1].end); assert.equal(new Set(next.map((x) => x.id)).size, 3)
  const added = interpret('add invoice review and call at 5 pm for 2 hours', m.TODAY); assert.ok(added.ok && twoTasks(added.next[2])?.[1] === 'Call')
})
test('a new plan reaches the other device, and an offline phone gets it later', () => {
  const plan = { type: 'plan' as const, today: [m.TODAY[1]], text: '', by: 'laptop' as const, at: 2000 }
  const on = m.reduce(m.initial(), plan); assert.equal(m.planned(on.phone.today), 180); assert.equal(on.notice.phone?.kind, 'plan')
  const off = m.reduce(m.reduce(m.initial(), { type: 'online', online: false, at: 1 }), plan); assert.equal(m.planned(off.phone.today), 300)
  const back = m.reduce(off, { type: 'online', online: true, at: 2 }); assert.equal(m.planned(back.phone.today), 180); assert.equal(back.notice.phone?.kind, 'plan')
})
test('any switch time gives the same total', () => { for (const t of [830, 840, 850]) assert.equal(sum(run(m.initial(), timer(1020), overlap(t))), 120) })
test('one phone notice collects the whole correction', () => {
  const s = run(m.initial(), timer(1020), overlap(850), gap(worked))
  assert.deepEqual(s.notice.phone, { kind: 'updated', from: 'laptop', keys: ['overlap', 'gap', 'timer'] }); assert.equal(s.notice.laptop, null)
})
test('laptop does not know about an offline phone edit', () => {
  const s = m.scenario('different'); assert.equal(s.cloud.timer, null); assert.equal(s.phone.view.timer?.end, 1010); assert.equal(s.history.length, 0)
})
test('same offline change joins and only informs', () => {
  const s = run(m.scenario('same'), timer(1020), overlap(850), gap(worked), online(true))
  assert.deepEqual(s.conflicts, {}); assert.equal(s.notice.laptop?.kind, 'match'); assert.equal(s.notice.phone?.kind, 'match'); assert.equal(sum(s), 240); assert.equal(phoneSum(s), 240)
})
test('different change asks, and stays out of the total until chosen', () => {
  let s = run(m.scenario('different'), timer(1020), overlap(850), gap(worked), online(true))
  assert.ok(s.conflicts.timer); assert.ok(!m.settled(s)); assert.equal(sum(s), 210)
  s = run(s, { type: 'choose', key: 'timer', from: 'phone', by: 'phone', at })
  assert.equal(sum(s), 230); assert.equal(phoneSum(s), 230); assert.equal(s.notice.laptop?.kind, 'chosen'); assert.ok(m.settled(s))
})
test('changes to different entries are combined without asking', () => {
  const s = run(m.scenario('same'), overlap(850), online(true))
  assert.deepEqual(s.conflicts, {}); assert.equal(s.notice.phone?.kind, 'combined'); assert.equal(s.cloud.timer?.end, 1020); assert.equal(phoneSum(s), sum(s))
})
test('laptop work reaches a phone that was only offline', () => {
  const off = run(m.initial(), online(false), timer(1020)); assert.equal(off.phone.view.timer, null)
  const s = run(off, online(true)); assert.equal(s.phone.view.timer?.end, 1020); assert.equal(s.notice.phone?.kind, 'updated')
})
test('undo and redo work from either device', () => {
  let s = run(m.initial(), timer(1020), overlap(850), { type: 'undo', by: 'phone', at })
  assert.equal(s.cloud.timer, null); assert.equal(s.notice.laptop?.kind, 'undone')
  s = run(s, { type: 'redo', by: 'laptop', at }); assert.equal(sum(s), 120); assert.equal(phoneSum(s), 120)
})
test('removing the timer entry counts zero', () => assert.equal(sum(run(m.initial(), timer(null))), 110))
test('the wheel only holds times that can be true', () => {
  const min = m.TIMER_START + 1
  assert.deepEqual(m.hoursIn(min, at), [16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33])
  assert.equal(m.minutesIn(16, min, at)[0], 31); assert.equal(m.minutesIn(17, min, at).length, 60); assert.equal(m.minutesIn(33, min, at).at(-1), 12)
  assert.deepEqual([m.hoursIn(830, 850), m.minutesIn(13, 830, 850).length, m.minutesIn(14, 830, 850).length], [[13, 14], 10, 11]); assert.equal(m.fit(900, 830, 850), 850)
})

const onPhone = (a: m.Action) => ({ ...a, fix: { ...(a as { fix: m.Fix }).fix, by: 'phone' } }) as m.Action
test('the phone can fix the whole day, online or offline', () => {
  const all = [timer(1020), overlap(850), gap(worked)].map(onPhone)
  const on = run(m.initial(), ...all); assert.equal(sum(on), 240); assert.deepEqual(on.notice.laptop, { kind: 'updated', from: 'phone', keys: ['overlap', 'gap', 'timer'] })
  const off = run(m.initial(), online(false), ...all); assert.equal(phoneSum(off), 240); assert.equal(off.cloud.timer, null)
  const back = run(off, online(true)); assert.equal(sum(back), 240); assert.equal(back.history.length, 3); assert.ok(m.settled(back))
})
test('several conflicts are asked one by one, and disputed time never counts', () => {
  let s = run(m.initial(), online(false), ...[timer(1010), overlap(830), gap({ kind: 'off' })].map(onPhone), timer(1020), overlap(850), gap(worked), online(true))
  assert.deepEqual(m.conflictKeys(s.conflicts), ['overlap', 'gap', 'timer']); assert.equal(sum(s), 90)
  for (const key of m.KEYS) s = run(s, { type: 'choose', key, from: 'laptop', by: 'laptop', at })
  assert.equal(sum(s), 240); assert.equal(phoneSum(s), 240); assert.ok(m.settled(s))
})
test('changing an answer offline is not a conflict when the laptop left it alone', () => {
  const s = run(m.initial(), timer(1020), online(false), onPhone(timer(1010)), online(true))
  assert.deepEqual(s.conflicts, {}); assert.equal(s.cloud.timer?.end, 1010)
})
test('answering again settles a conflict', () => {
  const s = run(m.scenario('different'), timer(1020), online(true), timer(1015)); assert.deepEqual(s.conflicts, {}); assert.equal(s.cloud.timer?.end, 1015)
})
test('a long timer can be right: keeping it changes nothing and it keeps counting', () => {
  const s = run(m.initial(), timer('running' as never)); assert.equal(sum(s), 70 + 40 + 1002); assert.ok(!m.openKeys(s.cloud).includes('timer'))
  assert.equal(m.total(m.entries(s.cloud, at + 10)), 1122)
})
test('a timer can end after midnight, and all its hours stay on the day it started', () => {
  const list = m.entries(run(m.initial(), timer(1500)).cloud, at); assert.equal(m.total(list), 620); assert.equal(m.when(1500), '01:00 next day')
})

test('a new name reaches the phone, also one that was offline', () => {
  const s = m.reduce(run(m.initial(), online(false)), { type: 'rename', id: 'b', name: 'Text', by: 'laptop', at: 1 })
  assert.equal(m.nameOf(s.phone.view, 'b'), 'Homepage copy'); assert.equal(m.nameOf(run(s, online(true)).phone.view, 'b'), 'Text'); assert.equal(m.total(m.entries(s.cloud, at)), m.total(m.entries(m.initial().cloud, at)))
})
test('check today is seen once, and a phone that saw it offline tells the others', () => {
  assert.equal(m.reduce(m.initial(), { type: 'seen', by: 'laptop' }).phone.todaySeen, true)
  const off = m.reduce(m.reduce(m.initial(), { type: 'online', online: false, at: 1 }), { type: 'seen', by: 'phone' }); assert.equal(off.todaySeen, false); assert.equal(off.phone.todaySeen, true)
  assert.equal(m.reduce(off, { type: 'online', online: true, at: 2 }).todaySeen, true)
})

test('a task past its planned end is asked about, and only an answer ends it', () => {
  let s = m.scenario('over')
  assert.equal(s.nudge?.status, 'soon')
  s = m.reduce(s, { type: 'nudge', status: 'ask' })
  assert.equal(m.reduce(s, { type: 'nudge', status: 'quiet' }).nudge?.end, undefined, 'closing the question does not end the timer')
  s = m.reduce(s, { type: 'nudge', status: 'ended', end: 720 + 1440, by: 'phone' })
  assert.equal(s.nudge?.end, 720 + 1440)
  assert.equal(m.reduce(s, { type: 'nudge', status: 'ask', by: 'phone' }).nudge?.end, undefined, 'undo')
  const sample = m.reduce(m.initial(), { type: 'preview' })
  assert.equal(m.reduce(sample, { type: 'nudge', status: 'quiet' }).nudge, null, 'a sample leaves no trace')
  assert.deepEqual(sample.cloud, m.initial().cloud)
})

test('any number of entries at the same time can be told apart', () => {
  const [one, two, ...more] = pile.groups(pile.PILE); assert.deepEqual([one.length, two.length, more.length], [3, 4, 0])
  assert.deepEqual(pile.contested(two).map((s) => s.ids.length), [2, 3, 4, 3, 2])
  // The entry that began last counts, and a longer one goes on after it. No minute is counted twice, and none is lost.
  const a = pile.settle(pile.PILE, one, pile.lastStarted(one)), all = pile.settle(a, two, pile.lastStarted(two))
  assert.deepEqual(a.filter((p) => p.id === 'design').map((p) => [p.start, p.end]), [[540, 600], [660, 690]]); assert.equal(pile.groups(all).length, 0); assert.equal(pile.sum(all), 150 + 45 + 180)
  // One entry counts. The others may still overlap, and that is asked next.
  const rest = pile.settle(pile.PILE, two, pile.only('blog')); assert.equal(rest.find((p) => p.id === 'blog')!.end, 960); assert.equal(pile.groups(rest).length, 2)
  // Same start and end, ten times over
  const same = Array.from({ length: 10 }, (_, i) => ({ id: String(i), label: String(i), start: 60, end: 120 })); assert.equal(pile.lanes(same).get(same[9])![1], 10); assert.equal(pile.sum(pile.settle(same, pile.groups(same)[0], pile.lastStarted(same))), 60)
})

test('two devices that answered apart either merge or conflict, for any alert', () => {
  for (const k of [...m.KEYS, 'all'] as const) {
    const n = k === 'all' ? 3 : 1, meet = (how: 'merged' | 'conflict') => run(m.scenario(`${k}-${how}`), online(true))
    const one = meet('merged'), two = meet('conflict'); assert.equal(one.notice.laptop?.kind, 'match'); assert.equal(m.conflictKeys(one.conflicts).length, 0); assert.equal(sum(one), 240); assert.equal(m.conflictKeys(two.conflicts).length, n); assert.ok(sum(two) < 240 || k === 'overlap' || k === 'all')
  }
})

test('an edge only stops at a real entry, and time not worked holds no place', () => {
  const s = run(m.initial(), timer(1020), overlap(850), gap({ kind: 'off' })), list = m.entries(s.cloud, at)
  assert.deepEqual(m.limits(list, 'timer'), [870, 1440]); assert.deepEqual(m.limits(m.entries(run(s, gap(worked)).cloud, at), 'timer'), [990, 1440])
  const early = run(s, { type: 'edges', edges: { timer: 900 }, by: 'laptop', at }); assert.equal(sum(early), 210); assert.equal(phoneSum(early), 210); assert.ok(m.settled(early)); assert.deepEqual(m.emptyIn(early.cloud), { from: 870, to: 900 })
})
test('answers from two devices never land on the same time', () => {
  let s = run(m.initial(), timer(1020), overlap(850), online(false), { type: 'fix', key: 'gap', fix: { by: 'phone', at, ...worked } as m.GapFix }, { type: 'edges', edges: { timer: 900 }, by: 'laptop', at }, online(true))
  assert.equal(s.cloud.gap, null, 'asked again, never counted twice'); assert.deepEqual(m.openKeys(s.cloud), ['gap']); assert.equal(sum(s), 210)
})
test('an overlapping entry can be moved by hand, up to the entries outside the question', () => {
  const g = pile.groups(pile.PILE)[0], ids = g.map((p) => p.id), i = pile.PILE.findIndex((p) => p.id === 'design')
  assert.deepEqual(pile.room(pile.PILE, i, ids, 'end'), [541, 750]); assert.deepEqual(pile.room(pile.PILE, i, ids, 'start'), [0, 689])
  assert.equal(pile.groups(pile.shift(pile.PILE, i, 'end', 600))[0].length, 2)
})
test('any entry can be deleted and brought back', () => {
  const gone = m.reduce(m.initial(), { type: 'removed', removed: ['b'], by: 'laptop', at }); assert.ok(!m.openKeys(gone.cloud).includes('overlap')); assert.equal(sum(gone), 70 + 1002); assert.deepEqual(m.emptyIn(gone.cloud), { from: 850, to: 990 })
  assert.equal(sum(m.reduce(gone, { type: 'removed', removed: undefined, by: 'laptop', at })), 70 + 40 + 1002)
  const none = m.reduce(m.initial(), { type: 'removed', removed: ['a', 'b'], by: 'laptop', at }); assert.equal(sum(none), 1002); assert.deepEqual(m.limits(m.entries(none.cloud, at), 'timer'), [0, 1440])
})
