import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as m from '../src/model.ts'

const at = m.MORNING
const run = (s: m.State, ...as: m.Action[]) => as.reduce(m.reduce, s)
const timer = (end: number | null, by: m.Device = 'laptop'): m.Action => ({ type: 'fix', key: 'timer', fix: { by, at, end } })
const overlap = (switchAt: number): m.Action => ({ type: 'fix', key: 'overlap', fix: { by: 'laptop', at, switchAt } })
const gap = (fix: object): m.Action => ({ type: 'fix', key: 'gap', fix: { by: 'laptop', at, ...fix } as m.GapFix })
const online = (v: boolean): m.Action => ({ type: 'online', online: v, at })
const sum = (s: m.State) => m.total(m.entries(s.cloud, at, !!s.conflict))
const phoneSum = (s: m.State) => m.total(m.entries(s.phone.view, at, !!s.conflict && s.phone.online))
const worked = { kind: 'worked', from: 870, to: 990, note: '' }

test('starts wrong: overlap counted twice and a 16h 42m timer', () => assert.equal(sum(m.initial()), 70 + 40 + 1002))
test('each answer moves the total to the right place', () => {
  let s = run(m.initial(), timer(1020)); assert.equal(sum(s), 140)
  s = run(s, overlap(850)); assert.equal(sum(s), 120)
  assert.equal(sum(run(s, gap({ kind: 'off' }))), 120)
  assert.equal(sum(run(s, gap({ kind: 'unsure' }))), 120)
  s = run(s, gap(worked)); assert.equal(sum(s), 240); assert.ok(m.settled(s)); assert.equal(phoneSum(s), 240)
})
test('any switch time gives the same total', () => { for (const t of [830, 840, 850]) assert.equal(sum(run(m.initial(), timer(1020), overlap(t))), 120) })
test('one phone notice collects the whole correction', () => {
  const s = run(m.initial(), timer(1020), overlap(850), gap(worked))
  assert.deepEqual(s.notice.phone, { kind: 'updated', from: 'laptop', keys: ['timer', 'overlap', 'gap'] }); assert.equal(s.notice.laptop, null)
})
test('laptop does not know about an offline phone edit', () => {
  const s = m.scenario('different'); assert.equal(s.cloud.timer, null); assert.equal(s.phone.view.timer?.end, 1010); assert.equal(s.history.length, 0)
})
test('same offline change joins and only informs', () => {
  const s = run(m.scenario('same'), timer(1020), overlap(850), gap(worked), online(true))
  assert.equal(s.conflict, null); assert.equal(s.notice.laptop?.kind, 'match'); assert.equal(s.notice.phone?.kind, 'match'); assert.equal(sum(s), 240); assert.equal(phoneSum(s), 240)
})
test('different change asks, and stays out of the total until chosen', () => {
  let s = run(m.scenario('different'), timer(1020), overlap(850), gap(worked), online(true))
  assert.ok(s.conflict); assert.ok(!m.settled(s)); assert.equal(sum(s), 210)
  s = run(s, { type: 'choose', fix: { by: 'phone', at, end: 1010 } })
  assert.equal(sum(s), 230); assert.equal(phoneSum(s), 230); assert.equal(s.notice.laptop?.kind, 'chosen'); assert.ok(m.settled(s))
})
test('changes to different entries are combined without asking', () => {
  const s = run(m.scenario('same'), overlap(850), online(true))
  assert.equal(s.conflict, null); assert.equal(s.notice.phone?.kind, 'combined'); assert.equal(s.cloud.timer?.end, 1020); assert.equal(phoneSum(s), sum(s))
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
test('time input never guesses outside the range', () => {
  const p = (t: string) => m.parseTime(t, 991, 1439)
  assert.equal(p('16:50'), 1010); assert.equal(p('1650'), 1010); assert.equal(p('4:50 pm'), 1010); assert.equal(p('5'), 1020)
  for (const bad of ['30', '', 'abc', '16:75', '4:00', '16:30', '5 am']) assert.equal(p(bad), null, bad)
})
