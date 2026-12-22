// Usage: npx vite preview --port 5210, then node tests/e2e.mjs [url] [screenshot folder]
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const url = process.argv[2] ?? 'http://localhost:5210/', shots = process.argv[3]
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
const b = await chromium.launch({ channel: 'msedge' })
const results = []
async function flow(name, width, fn) {
  const p = await b.newPage({ viewport: { width, height: 960 } }), errors = []; p.setDefaultTimeout(6000)
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  const L = p.locator('.laptop'), P = p.locator('.phone')
  const h = {
    p, L, P,
    pick: async (scope, title, cta) => { await scope.locator('.choice', { hasText: title }).first().click(); if (cta) await scope.getByRole('button', { name: cta, exact: true }).click() },
    sum: () => L.locator('.sum strong').innerText(), phone: () => P.locator('.ph-day strong').innerText(),
    signal: () => p.getByRole('switch', { name: 'Phone has signal' }).click({ force: true }),
    situation: async (t) => { await p.getByRole('combobox', { name: 'Situation' }).click(); await p.getByRole('option', { name: t }).click() },
    shot: async (n) => {
      await p.waitForTimeout(450)
      if (shots) await p.screenshot({ path: `${shots}/${name}-${n}.png`, fullPage: true })
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 0, `${name} ${n} overflows ${over}px`)
      await p.evaluate(axe); const v = await p.evaluate(() => window.axe.run().then((r) => r.violations.filter((x) => x.id !== 'region').map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target).join(' | ')}`)))
      if (v.length) results.push(`AXE ${name}-${n}: ${v.join('; ')}`)
    },
  }
  try { await p.goto(url); await fn(h); assert.deepEqual(errors, []); results.push(`ok   ${name}`) } catch (e) { results.push(`FAIL ${name}: ${e.message.slice(0, 1500)} ${errors.join(' ')}`); process.exitCode = 1; if (shots) await p.screenshot({ path: `${shots}/${name}-FAIL.png` }) }
  await p.close()
}
const main = async (h) => { await h.pick(h.L, '17:00', 'End timer at 17:00'); await h.pick(h.L, '14:10', 'Switch at 14:10'); await h.pick(h.L, 'Yes, the whole time', 'Add 2h') }
await Promise.all([
  flow('main', 1440, async (h) => {
    assert.match(await h.sum(), /^18h 3[23]m$/); await h.shot('1-start')
    await h.L.getByRole('button', { name: 'Save' }).click(); assert.ok(await h.L.getByText('Choose an option').isVisible())
    await h.pick(h.L, '17:00'); await h.shot('2-preview'); await h.L.getByRole('button', { name: 'End timer at 17:00' }).click()
    assert.equal(await h.sum(), '2h 20m'); assert.equal(await h.phone(), '2h 20m'); assert.equal(await h.P.locator('.ph-timer').count(), 0)
    await h.shot('3-overlap'); await h.pick(h.L, '14:10', 'Switch at 14:10'); assert.equal(await h.sum(), '2h'); await h.shot('4-gap')
    assert.ok(await h.p.evaluate(() => document.activeElement?.matches('[data-question]')), 'focus follows the step')
    await h.pick(h.L, 'Yes, the whole time', 'Add 2h'); assert.equal(await h.sum(), '4h'); assert.equal(await h.phone(), '4h')
    await h.P.getByRole('button', { name: 'See changes' }).click(); await h.shot('5-done')
    await h.L.getByRole('switch', { name: 'Tell me when a timer' }).click(); await h.L.getByRole('button', { name: 'Show an example' }).click(); await h.shot('6-reminder')
    await h.P.getByRole('button', { name: 'Keep going' }).click()
    await h.L.getByRole('button', { name: 'Change: Empty time' }).click(); await h.pick(h.L, 'Yes, part of it')
    await h.L.getByRole('textbox', { name: 'From' }).fill('3'); await h.L.getByRole('textbox', { name: 'To' }).fill('4pm'); await h.shot('7-part'); await h.L.getByRole('button', { name: 'Add 1h' }).click(); assert.equal(await h.sum(), '3h')
    await h.L.getByRole('button', { name: 'Undo all changes' }).click(); assert.match(await h.sum(), /^18h/); assert.match(await h.phone(), /^18h/)
    await h.P.getByRole('button', { name: 'Bring them back' }).click(); assert.equal(await h.sum(), '3h')
  }),
  flow('bad-time', 1440, async (h) => {
    await h.pick(h.L, 'Another time'); await h.L.getByLabel('Ended at').fill('30'); await h.L.getByRole('button', { name: 'Save' }).click()
    assert.ok(await h.L.getByText('That time doesn’t fit').isVisible()); assert.match(await h.sum(), /^18h/); await h.shot('1')
    await h.L.getByLabel('Ended at').fill('1650'); await h.L.getByRole('button', { name: 'End timer at 16:50' }).click(); assert.equal(await h.sum(), '2h 10m')
  }),
  flow('same', 1440, async (h) => {
    await h.situation('same time'); assert.equal(await h.phone(), '2h 20m'); assert.match(await h.sum(), /^18h/); await main(h)
    assert.ok(await h.L.getByText('Your phone is offline').isVisible()); await h.shot('1-offline'); await h.signal()
    assert.ok(await h.L.getByText('Your phone and laptop match').isVisible()); assert.equal(await h.phone(), '4h'); await h.shot('2-match')
  }),
  flow('different', 1440, async (h) => {
    await h.situation('other time'); await main(h); assert.equal(await h.sum(), '4h'); await h.signal()
    assert.equal(await h.sum(), '3h 30m'); assert.equal(await h.phone(), '3h 30m'); await h.shot('1-conflict')
    await h.pick(h.P, '16:50', 'Use 16:50 on both devices'); assert.equal(await h.sum(), '3h 50m'); assert.equal(await h.phone(), '3h 50m')
    assert.ok(await h.L.getByText('You chose an end time on your phone').isVisible()); await h.L.getByText('Change history').click(); await h.shot('2-chosen')
  }),
  flow('phone-ends', 1440, async (h) => {
    await h.P.getByRole('button', { name: 'End timer' }).click(); await h.shot('1'); await h.pick(h.P, '17:00', 'End timer at 17:00')
    assert.equal(await h.sum(), '2h 20m'); assert.ok(await h.L.getByText('updated on your phone').isVisible())
  }),
  flow('keyboard', 1440, async (h) => {
    await h.L.getByRole('radio').first().focus(); await h.p.keyboard.press('Space'); await h.p.keyboard.press('Tab')
    for (let i = 0; i < 4 && !(await h.p.evaluate(() => document.activeElement?.textContent === 'End timer at 17:00')); i++) await h.p.keyboard.press('Tab')
    await h.p.keyboard.press('Enter'); assert.equal(await h.sum(), '2h 20m')
  }),
  ...[1024, 390].map((w) => flow(`w${w}`, w, async (h) => { await h.shot('1'); await main(h); assert.equal(await h.sum(), '4h'); await h.shot('2'); await h.p.locator('.tabs').getByText('Phone', { exact: true }).click(); await h.shot('3') })),
])
await b.close(); console.log(results.join('\n'))
