// Usage: npx vite preview --port 5210, then node tests/e2e.mjs [url] [screenshot folder] [only flows starting with, or a part: 1/2, 2/2, then quiet]
// Parts can run side by side with PAGES=4 each. Run quiet after them: it measures single frames.
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const url = process.argv[2] ?? 'http://localhost:5210/', shots = process.argv[3]
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
const b = await chromium.launch({ channel: 'msedge' })
const results = []
let busy = 0, waiting = 0, count = 0
const only = process.argv[4], part = only?.match(/^(\d)\/(\d)$/), most = Number(process.env.PAGES ?? 8)
async function flow(name, width, fn, locked = width !== 1920) {
  // A few at a time, or a busy computer makes the short messages come and go unseen.
  // Those that measure single frames go last, with the computer quiet.
  const alone = /^(timeline|feedback|wheel|sky)$/.test(name)
  if (part ? alone || count++ % part[2] !== part[1] - 1 : only === 'quiet' ? !alone : only && !name.startsWith(only)) return
  if (!alone) waiting++
  while (alone ? waiting > 0 || busy >= 3 : busy >= most) await new Promise((r) => setTimeout(r, 100))
  busy++
  const p = await b.newPage({ viewport: { width, height: width === 1920 ? 1080 : 900 } }), errors = []; p.setDefaultTimeout(6000)
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  const L = p.locator('.laptop'), P = p.locator('.phone')
  /** A change takes a moment to reach the other device. */
  const settle = async () => { await p.waitForTimeout(30); await p.locator('[data-syncing]').waitFor({ state: 'detached' }) }
  /** Goes past the first words of the check. */
  const past = async (s) => { await p.waitForTimeout(60); const w = s.locator('.hello'); if (await w.count()) { await w.click(); await w.waitFor({ state: 'detached' }); await p.waitForTimeout(650) } }
  /** Nothing moves before this. */
  const go = () => p.getByRole('button', { name: 'Start prototype' }).click()
  const h = {
    go,
    p, L, P, settle, past,
    /** Opens the question that has this answer, whatever the order, then answers it. */
    pick: async (scope, title, cta) => {
      const key = /17:00|another time|still running|remove this/i.test(title) ? 'timer' : /worked/i.test(title) ? 'gap' : /^1[34]:|switched/i.test(title) ? 'overlap' : '', pin = scope.locator(`.tl .pin.${key || 'none'}:not(.settled) button`)
      if (scope === L && await pin.count()) await pin.click()
      // The phone shows one question at a time, and Later goes to the next.
      if (scope === P) for (let i = 0; i < 3 && !(await P.locator('.choice', { hasText: title }).count()); i++) { await P.getByRole('button', { name: 'Later', exact: true }).click(); await p.waitForTimeout(80) }
      await scope.locator('.choice', { hasText: title }).first().click(); if (cta) { await scope.getByRole('button', { name: cta, exact: true }).click(); await settle() } },
    sum: async () => { await settle(); return L.locator('.sum strong').innerText() }, phone: async () => { await settle(); return (await P.locator('.day-page').count() ? P.locator('.hours') : P.locator('.ph-day strong').last()).innerText() },
    fixOnPhone: async () => { if (!(await P.locator('.day-page').count())) await P.locator('.ph-alerts button').first().click() },
    /** Types into the wheel: two digits for the hour, then two for the minute. */
    time: async (scope, label, digits) => { const c = scope.getByRole('button', { name: new RegExp(`^${label}, .*Change time`) }); if (await c.count()) await c.click(); await scope.getByRole('spinbutton', { name: `${label}, hour` }).focus(); await p.keyboard.type(digits, { delay: 40 }); await p.waitForTimeout(80); if (scope === P) await p.keyboard.press('Escape') },
    /** Check today comes after Check yesterday, once. */
    /** Takes the offer to plan today. */
    enter: async (s) => { await s.locator('.invite > button').first().click(); await s.getByRole('dialog', { name: 'Check today' }).waitFor(); await p.waitForTimeout(400) },
    /** The offer goes away on both devices once one of them took it. */
    today: async (scope) => { const d = scope.getByRole('dialog', { name: 'Check today' }), i = scope.locator('.invite'); await d.or(i).first().waitFor({ timeout: 2500 }).catch(() => {}); if (await i.count()) await h.enter(scope); if (!await d.count()) return; assert.ok(!/yesterday/i.test(await d.innerText()), 'nothing about yesterday'); await d.getByRole('button', { name: 'Done' }).click(); await past(scope); await p.waitForTimeout(700); assert.equal(await scope.getByRole('dialog').count(), 0) },
    signal: async () => { await p.getByRole('switch', { name: 'Phone has signal' }).click({ force: true }); await settle() },
    situation: async (t) => { await p.getByRole('button', { name: /^Situation/ }).click(); await p.getByRole('menuitem', { name: t }).click(); await L.getByRole('dialog').or(L.locator('.invite')).first().waitFor(); if (await L.locator('.invite').count()) await h.enter(L); await past(L) },
    /** Closes the system notification of the phone, which covers the top like on a real one. */
    quiet: async () => { const x = P.getByRole('button', { name: 'Close message' }); await settle(); if (await x.count()) { await x.click(); await x.waitFor({ state: 'detached' }) } },
    /** Two devices that answered apart. */
    open: async (k, how) => { const name = { overlap: 'Overlap', gap: 'Empty time', timer: 'Timer', all: '3 alerts' }[k]; await p.getByRole('button', { name: /^Situation/ }).click(); await p.getByRole('menuitem', { name: new RegExp(`^${name}, .*: ${how}\\.`) }).click(); await L.locator('.checked').waitFor() },
    shot: async (n) => {
      if (!n.startsWith('sync')) await settle()
      await p.waitForTimeout(450)
      if (shots) await p.screenshot({ path: `${shots}/${name}-${n}.png`, fullPage: true })
      // The light of a block is wider than the block on purpose, so it is left out while the text is measured.
      const light = await p.addStyleTag({ content: ".preview::before { display: none }" })
      const cut = await p.evaluate(() => [...document.querySelectorAll('.modal .block:not(.short), .modal .choice, .phone .choice, .ph-list li, .mantine-Button-label')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.slice(0, 40)))
      await light.evaluate((e) => e.remove())
      if (cut.length) results.push(`CUT ${name}-${n}: ${cut.join(' | ')}`)
      const slid = await p.evaluate(() => [...document.querySelectorAll('.laptop, .screen, .app')].filter((e) => e.scrollTop).length); assert.equal(slid, 0, 'the laptop page moved')
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 0, `${name} ${n} overflows ${over}px`)
      await p.evaluate(axe); const v = await p.evaluate(() => window.axe.run().then((r) => r.violations.filter((x) => x.id !== 'region').map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target).join(' | ')}`)))
      if (v.length) results.push(`AXE ${name}-${n}: ${v.join('; ')}`)
    },
  }
  try { await p.goto(url); await go(); await L.getByRole('dialog').waitFor(); if (name !== 'hello') await past(L); if (!locked && name !== 'hello') { await P.locator('.lock-card').first().click(); await p.locator('.day-page').waitFor(); await past(P) } await fn(h); assert.deepEqual(errors, []); results.push(`ok   ${name}`) } catch (e) { results.push(`FAIL ${name}: ${e.message.slice(0, 1500)} ${errors.join(' ')}`); process.exitCode = 1; if (shots) await p.screenshot({ path: `${shots}/${name}-FAIL.png` }) }
  await p.close()
  busy--; if (!alone) waiting--
}
const main = async (h) => { await h.pick(h.L, '17:00', 'Save'); await h.pick(h.L, 'Worked 14:30 to 16:30', 'Save'); await h.pick(h.L, '14:10', 'Save') }
/** The part being asked about has to be fully inside the visible part of the timeline. */
const seen = async (h, sel) => { const [a, b] = [await h.L.locator(`.tl ${sel}`).boundingBox(), await h.L.locator('.tl-scroll').boundingBox()]; assert.ok(a.y >= b.y - 1 && a.y + a.height <= b.y + b.height + 1, `${sel} is out of view`) }
/** However long the timer is, the 20 minutes in question have to be easy to see. */
const large = async (h, sel, px) => { const { height } = await h.L.locator(`.tl ${sel}`).boundingBox(); assert.ok(height >= px, `${sel} is only ${Math.round(height)}px tall`) }
/** Yesterday and today are two contexts. Nothing on Check yesterday may show the next day. */
const noToday = async (box) => { const t = await box.innerText(); assert.ok(!/today|dec(ember)? 23|this morning|\b0[1-9]:\d\d\b/i.test(t), `today on Check yesterday: ${t.match(/.*(today|dec(ember)? 23|this morning|\b0[1-9]:\d\d\b).*/i)?.[0]}`) }
const W = 1920
await Promise.all([
  flow('main', W, async (h) => {
    await h.L.locator('.tl .pin.timer button').click(); await h.p.waitForTimeout(600); assert.match(await h.sum(), /^18h 32m$/); assert.equal(await h.L.locator('.tl .now').count(), 2); assert.ok(await h.L.locator('.tl .away').count() >= 4); await h.shot('1-start'); await seen(h, '.running'); await noToday(h.L.getByRole('dialog', { name: 'Check yesterday' }))
    assert.equal(await h.L.locator('.question .q-body').count(), 0, 'the title and the answers are enough')
    await h.L.getByRole('button', { name: 'Save' }).click(); assert.ok(await h.L.getByText('Select an option').isVisible())
    await h.pick(h.L, '17:00'); await h.shot('2-preview'); await noToday(h.L.getByRole('dialog', { name: 'Check yesterday' })); await h.L.getByRole('button', { name: 'Save' }).click()
    assert.equal(await h.sum(), '2h 20m'); assert.equal(await h.phone(), '2h 20m'); assert.equal(await h.P.locator('.ph-timer').count(), 0)
    await h.L.locator('.tl .pin.gap button').click(); await h.shot('3-gap'); await seen(h, '.hole'); await large(h, '.hole', 350); assert.equal(await h.L.locator('.ghost-plan').count(), 2); await h.pick(h.L, 'Worked 14:30 to 16:30', 'Save'); assert.equal(await h.sum(), '4h 20m'); await h.shot('4-overlap'); await seen(h, '.twice'); await large(h, '.twice', 90)
    assert.ok(await h.p.evaluate(() => document.activeElement?.matches('[data-question]')), 'focus follows the step')
    await h.pick(h.L, '14:10', 'Save'); assert.equal(await h.sum(), '4h'); assert.equal(await h.phone(), '4h'); assert.equal(await h.L.locator('.tl .away').count(), 0)
    { const b = h.P.locator('.notice.ios'); assert.ok((await b.boundingBox()).y - (await h.P.boundingBox()).y < 100, 'a system notification, at the top'); await b.locator('.n-main').click(); await b.locator('.changes').waitFor() } await h.shot('5-done'); assert.equal(await h.L.locator('.modal').getByText(/history/i).count(), 0); { const c = await h.L.locator('.modal').evaluate((e) => [getComputedStyle(e).clipPath, getComputedStyle(e.querySelector('.work')).opacity]); assert.match(c[0], /250px/, 'a small card'); { const [x, y] = [await h.L.locator('.checked .scene').boundingBox(), await h.L.locator('.checked .sky').boundingBox()]; assert.ok(Math.abs(x.x - y.x) < 1 && Math.abs(x.y - y.y) < 1 && Math.abs(x.width - y.width) < 1, 'the sky reaches the top and the sides') }; assert.equal(c[1], '0', 'no calendar') } await noToday(h.L.getByRole('dialog', { name: 'Check yesterday' }))
    assert.ok(!/today|planned for/i.test(await h.L.locator('.checked').innerText()), 'nothing about today')
    await h.quiet(); await h.P.locator('.checked').getByRole('button', { name: 'Close', exact: true }).click(); await h.P.getByRole('button', { name: 'See what changed' }).click(); await h.P.getByRole('button', { name: 'Change: Planned, not recorded' }).click(); await h.pick(h.P, 'Worked part of it')
    await h.time(h.P, 'From', '1500'); await h.time(h.P, 'To', '1600'); await h.shot('6-part'); await h.P.getByRole('button', { name: 'Save' }).click(); assert.equal(await h.sum(), '3h')
    await h.L.locator('.checked').getByRole('button', { name: 'Close' }).click(); await h.today(h.L); await h.shot('7-page')
    await h.P.getByRole('button', { name: 'Undo all changes' }).click(); await h.settle(); assert.ok(await h.L.getByText('Changes undone on another device').isVisible()); assert.match(await h.phone(), /^18h/)
    await h.L.getByRole('button', { name: 'Restore changes' }).click(); assert.equal(await h.L.locator('[data-head=yesterday] strong').innerText(), '3h')
  }),
  flow('hello', W, async (h) => {
    const w = h.L.locator('.hello'), size = () => h.L.locator('.modal').evaluate((e) => getComputedStyle(e).clipPath)
    assert.match(await w.innerText(), /^Yesterday’s work needs a review\s+3 alerts$/); const small = await size(); await h.p.waitForTimeout(900); await h.shot('1'); await w.waitFor({ state: 'detached', timeout: 9000 }); for (let i = 0; i < 40 && (await size()) === small; i++) await h.p.waitForTimeout(100); await h.p.waitForTimeout(800); assert.notEqual(await size(), small, 'it opens in full'); await h.shot('2')
    const [a, b] = [await h.L.locator('.total strong').boundingBox(), await h.L.locator('.total .money').boundingBox()]; assert.ok(b.x > a.x + a.width - 1 && Math.abs(a.y + a.height / 2 - b.y - b.height / 2) < 8, 'hours and money share a line')
    await h.L.getByRole('button', { name: 'Skip' }).click(); await h.today(h.L); assert.match(await h.L.locator('[data-head=yesterday] strong').innerText(), /^18h 3/); await h.L.getByRole('button', { name: /^Check yesterday/ }).click(); assert.equal(await w.count(), 0, 'it is said once')
    await h.P.locator('.lock-card').click(); await h.P.locator('.hello').waitFor(); await h.p.waitForTimeout(2200); await h.shot('3-phone'); await h.P.locator('.hello').waitFor({ state: 'detached', timeout: 9000 }); await h.P.getByRole('button', { name: 'Close and finish later' }).click(); assert.equal(await h.P.locator('.day-page').count(), 0)
  }),
  flow('sky', W, async (h) => {
    // Back in time for yesterday, night to day when it is checked, and only the sun for today.
    const turn = (s) => s.locator('.sky').evaluate(async (e) => { const c = getComputedStyle(e), v = () => Math.round(parseFloat(c.getPropertyValue('--sky'))), k = [...document.styleSheets].flatMap((x) => [...x.cssRules]).find((r) => r instanceof CSSKeyframesRule && r.name === c.animationName)?.cssRules[0].style.getPropertyValue('--sky').trim(), a = k ? Number(k) : NaN; if (Number.isNaN(a)) throw new Error('Firefox needs plain numbers in the keyframes: ' + k); await Promise.all(e.getAnimations().map((x) => x.finished)); return [Math.round(a), v()] })
    await main(h); const back = await turn(h.L.locator('.checked')); assert.deepEqual(back, [-180, 0], 'from night to day'); await h.L.locator('.checked .sky-check').waitFor(); await h.settle(); await h.p.waitForTimeout(1800); await h.shot('1-checked')
    await h.L.locator('.checked').getByRole('button', { name: 'Close' }).click(); const v = h.L.locator('.invite'), d = h.L.getByRole('dialog', { name: 'Check today' }); await v.waitFor(); assert.match(await v.innerText(), /^Plan what is coming today\s+5h planned, \$300/); assert.deepEqual(await turn(v), [-90, 0], 'the sun comes up'); assert.equal(await v.locator('.moon').count(), 0); assert.equal(await h.L.locator('.veil').count(), 0, 'the page stays bright'); await h.shot('2-today'); await h.p.waitForTimeout(3000); assert.equal(await d.count(), 0, 'it never opens by itself'); await h.enter(h.L)
    await d.getByRole('button', { name: 'Done' }).click(); assert.match(await d.locator('.hello').innerText(), /^Today is planned/); assert.equal((await turn(d))[1], 0, 'back to now'); assert.equal(await d.locator('.sky-check').count(), 1)
    await d.waitFor({ state: 'detached', timeout: 9000 }); assert.equal(await h.L.getByRole('dialog').count(), 0)
  }),
  flow('dismiss', W, async (h) => {
    // The offer to plan today can be refused, on one device for both, and the page behind it still works.
    await h.L.getByRole('button', { name: 'Skip' }).click(); const v = h.L.locator('.invite'); await v.waitFor(); assert.equal(await h.L.locator('.app[inert]').count(), 0); await h.p.waitForTimeout(700); { const [x, y] = [await v.boundingBox(), await h.L.locator('.app').boundingBox()], gap = y.y + y.height - x.y - x.height; assert.ok(Math.abs(x.x + x.width / 2 - y.x - y.width / 2) < 2 && gap > 10 && gap < 50, `the offer sits at the bottom, in the middle: ${gap}`) } await v.getByRole('button', { name: 'Dismiss' }).click(); await v.waitFor({ state: 'detached' }); assert.equal(await h.L.getByRole('dialog').count(), 0); await h.settle()
    await h.P.getByRole('button', { name: 'Close and finish later' }).click(); await h.p.waitForTimeout(900); assert.equal(await h.P.locator('.invite').count(), 0, 'not offered again'); await h.L.getByRole('button', { name: 'Check today' }).click(); await h.L.getByRole('dialog', { name: 'Check today' }).waitFor()
  }),
  flow('blocked', W, async (h) => {
    // What is not possible is stopped, and the reason shows where it happened.
    await h.L.locator('.pin.overlap button').click().catch(() => {}); const g = h.L.getByRole('slider', { name: 'Switch between tasks' }); for (let i = 0; i < 4; i++) { await g.focus(); await h.p.keyboard.press('PageDown') } await h.L.getByText('1m minimum').waitFor(); assert.ok(await h.L.locator('.block.preview').first().evaluate(async (e) => { const s = new Set(); for (let i = 0; i < 10; i++) { s.add(getComputedStyle(e, "::before").transform); await new Promise((r) => setTimeout(r, 200)) } return s.size > 3 }), 'the light goes through the block being edited'); for (let i = 0; i < 2; i++) { await g.focus(); await h.p.keyboard.press('PageDown') } await h.shot('1-limit'); assert.equal(await g.getAttribute('aria-valuenow'), '869')
    await h.situation('No problems yesterday'); await h.L.getByRole('button', { name: 'Adjust: Homepage revisions' }).click(); await h.time(h.L, 'From', '08'); await h.L.getByText('Earlier times have passed.').waitFor(); await h.shot('2-past'); await h.L.getByRole('button', { name: 'Cancel' }).click()
    await h.L.getByRole('button', { name: 'Tell me today’s plan' }).click(); const say = async (v) => { await h.L.getByLabel('Change to today’s plan').fill(v); await h.p.keyboard.press('Enter') }
    await say('move blog images to 8 am'); await h.L.getByText('08:00 has passed. Now 09:12.').waitFor(); for (const v of ['remove homepage revisions', 'remove blog images']) { await say(v); await h.L.getByRole('button', { name: 'Apply' }).click(); await h.settle() }
    await h.L.getByRole('button', { name: 'Close chat' }).click(); await h.L.getByText('Nothing planned today').waitFor(); assert.equal(await h.L.getByRole('switch').count(), 0); await h.shot('3-empty'); await h.L.getByRole('button', { name: 'Done' }).click(); assert.equal(await h.L.locator('.hello').count(), 0, 'an empty day is not celebrated')
  }),
  flow('phone-start', W, async (h) => {
    // The phone, from the lock screen to today.
    const P = h.P; await P.locator('.lock-card').click(); await P.locator('.hello').waitFor(); await h.past(P); await h.shot('1-overlap')
    const save = async (x) => { await P.locator('.choice', { hasText: x }).first().click(); await h.p.waitForTimeout(600); await h.shot('2-' + x.replace(/\W/g, '')); await P.getByRole('button', { name: 'Save' }).click(); await h.settle() }
    await save('14:10'); await save('Worked 14:30'); await save('Ended at 17:00'); await P.getByText('Yesterday is checked').waitFor(); assert.match(await P.locator('.checked').innerText(), /4h recorded/); await h.p.waitForTimeout(4600); await h.shot('3-checked'); await P.locator('.checked').getByRole('button', { name: 'Close' }).click()
    const d = P.getByRole('dialog', { name: 'Check today' }); await P.locator('.invite').waitFor(); await h.p.waitForTimeout(3000); { const [x, y] = [await P.locator('.invite').boundingBox(), await P.locator('.ph-tabs').boundingBox()]; assert.ok(x.y + x.height < y.y && y.y - x.y - x.height < 60, 'above the tabs, at the bottom') } await h.shot('4-invite'); await h.enter(P); await h.shot('5-today'); await d.locator('.agenda button', { hasText: 'Blog images' }).click(); await h.p.waitForTimeout(500); await h.shot('6-split'); await d.locator('.choice', { hasText: 'Split at 14:30' }).click(); await h.p.waitForTimeout(600); await h.shot('6-split-set'); await d.getByRole('button', { name: 'Save' }).click(); assert.equal(await d.locator('.agenda li').count(), 3); await d.getByRole('button', { name: 'Tell me today’s plan' }).click(); await h.p.waitForTimeout(500); await h.shot('7-chat'); await d.getByRole('button', { name: 'Close chat' }).click()
    await d.getByRole('button', { name: 'Done' }).click(); await h.past(P); await d.waitFor({ state: 'detached' }); await h.shot('8-home')
  }, true),
  flow('tab', W, async (h) => {
    // Tab writes the suggestion of an empty field, once. It never holds the focus.
    await h.pick(h.L, '14:10', 'Save'); await h.L.locator('.choice', { hasText: 'Worked 14:30' }).click(); const f = h.L.getByLabel('Description (optional)'); await f.focus(); await h.shot('1-field'); await h.p.keyboard.press('Tab'); assert.equal(await f.inputValue(), 'Homepage design'); assert.ok(await f.evaluate((e) => e === document.activeElement)); await h.p.keyboard.press('Tab'); assert.ok(await f.evaluate((e) => e !== document.activeElement), 'the next Tab moves on')
    await f.fill(''); await f.focus(); await h.p.keyboard.press('Shift+Tab'); assert.equal(await f.inputValue(), ''); await f.focus(); await h.p.keyboard.press('Tab'); await f.fill(''); await h.p.keyboard.press('Tab'); assert.equal(await f.inputValue(), '', 'an erased suggestion does not come back'); assert.ok(await f.evaluate((e) => e !== document.activeElement))
  }),
  flow('feedback', W, async (h) => {
    // An empty answer shakes and shows why. A new total swaps its digits, then is plain text again.
    await h.L.getByRole('button', { name: 'Save' }).click(); assert.equal(await h.L.locator('.question [role=radiogroup]').evaluate((e) => getComputedStyle(e).animationName), 't-input-shake'); await h.L.getByText('Select an option').waitFor(); await h.L.locator('.is-shaking').waitFor({ state: 'detached' }); await h.shot('1-error')
    const n = h.L.locator('.total strong'), m = h.L.locator('.total .money'), saved = h.L.locator('[data-head=yesterday] strong'), cost = await m.innerText(); await h.L.locator('.choice', { hasText: '14:10' }).first().click(); const roll = await n.locator('.digit').nth(2).evaluate(async (e) => { const y = () => new DOMMatrix(getComputedStyle(e, '::before').transform).f, a = []; for (let i = 0; i < 40; i++) { a.push(y()); await new Promise((r) => setTimeout(r, 20)) } return a }); assert.ok(new Set(roll.map(Math.round)).size > 2 && roll.at(-1) > roll[0], `the digits roll: ${roll}`); assert.match(await n.innerText(), /^18h 1\dm$/, 'the total follows the answer before it is saved'); assert.notEqual(await m.innerText(), cost); assert.match(await saved.innerText(), /^18h 3/, 'the week keeps what is saved')
    await h.L.getByRole('button', { name: 'Save' }).click()
    await h.pick(h.L, 'Worked 14:30', 'Save'); await h.pick(h.L, '17:00', 'Save'); const mark = h.L.locator('.checked .sky-check'); assert.equal(await mark.evaluate(async (e) => { await Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished)); const last = e.querySelector('.ck-bit'), sun = e.parentElement.querySelector('.sun'); return [getComputedStyle(e.querySelector('.ck-line')).strokeDashoffset, getComputedStyle(last).opacity, getComputedStyle(sun).opacity, e.querySelectorAll('.ck-bit').length].join(' ') }), '0px 1 0 8', 'the sun became the check mark')
  }),
  flow('order', W, async (h) => {
    // Questions follow the day on both screens, from the oldest entry to the newest.
    const next = async (n) => { assert.equal(await h.L.locator('.question h2').innerText(), n); await h.settle(); assert.equal(await h.P.locator('.s-ask h2').innerText(), n) }, answer = async (o, cta) => { await h.L.locator('.choice', { hasText: o }).first().click(); await h.L.getByRole('button', { name: cta, exact: true }).click() }
    await next('Overlapping entries'); await h.shot('1'); await answer('14:10', 'Save'); await next('Planned time not recorded'); await answer('Worked 14:30', 'Save'); await next('Timer running for over 8h'); await answer('17:00', 'Save'); assert.equal(await h.sum(), '4h')
  }),
  flow('hide-in-check', W, async (h) => {
    await h.L.locator('.modal').getByRole('button', { name: 'Hide planned' }).click(); await h.shot('1'); assert.ok(!(await h.L.locator('.tl .plan').first().isVisible())); { const show = h.L.locator('.modal').getByRole('button', { name: 'Show planned' }); assert.ok(await show.evaluate((e) => e === document.activeElement), 'focus stays on the switch'); await show.click() } await h.p.waitForTimeout(500); assert.ok(await h.L.locator('.tl .plan').first().isVisible())
  }),
  flow('timeline', W, async (h) => {
    const slider = (s, n) => s.getByRole('slider', { name: n }), drag = async (el, dy) => { const b = await el.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await h.p.mouse.move(x, y); await h.p.mouse.down(); await h.p.mouse.move(x, y + dy / 2, { steps: 4 }); await h.p.mouse.move(x, y + dy, { steps: 4 }) }
    const at = async (sel, part) => { await h.p.waitForTimeout(600); const b = await h.L.locator(sel).boundingBox(); await h.p.mouse.click(b.x + b.width * .8, b.y + b.height * part) }
    await h.L.locator('.tl .pin.timer button').click()
    // Drag, then a click, then keys. The form follows and nothing is saved until Save.
    await h.p.waitForTimeout(600); const area = await h.L.locator('.area').boundingBox(); await drag(slider(h.L, 'End of Client call'), -area.height * 6 / 7.5); assert.match(await h.L.locator('.handle.live b').innerText(), /^18:00 · 1h 30m/); await h.shot('1-drag'); await h.p.mouse.up()
    await h.L.getByRole('button', { name: /^Ended at, 18:00\. / }).waitFor(); assert.match(await h.L.locator('[data-head=yesterday] strong').innerText(), /^18h/, 'dragging does not save'); await h.p.waitForTimeout(150); assert.match(await h.sum(), /^3h/, 'the header follows the drag')
    await at('.area', .5 / 7.5); await h.L.getByRole('button', { name: /^Ended at, 17:00\. / }).waitFor(); await slider(h.L, 'End of Client call').press('ArrowDown'); await h.L.getByRole('button', { name: /^Ended at, 17:01\. / }).waitFor(); await slider(h.L, 'End of Client call').press('ArrowUp'); await h.L.getByRole('button', { name: /^Ended at, 17:00\. / }).waitFor(); await h.shot('2-set')
    await h.L.getByRole('button', { name: 'Save' }).click(); assert.equal(await h.sum(), '2h 20m')
    // The planned rectangle fills the hours, then an edge corrects them.
    await h.L.locator('.tl .pin.gap button').click(); await at('.area', .7); await h.L.getByRole('button', { name: /^From, 15:00\. / }).waitFor(); await slider(h.L, 'Start of work').press('PageUp'); await h.L.getByRole('button', { name: /^From, 14:45\. / }).waitFor(); await h.L.getByRole('button', { name: 'Save' }).click(); assert.equal(await h.sum(), '4h 5m')
    // Side by side while the switch is dragged. Released, the two blocks open gently: some frames are neither half nor full width.
    { await h.p.waitForTimeout(700); const g = await h.L.locator('.handle.switch > div').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height / 2, wide = () => h.L.locator('.tl .block', { hasText: 'Homepage layout' }).evaluate((n) => n.offsetWidth), half = await wide()
      await h.p.mouse.move(x, y); await h.p.mouse.down(); await h.p.mouse.move(x, y + 12, { steps: 3 }); await h.p.waitForTimeout(800); assert.equal(await wide(), half, 'still half while dragging')
      await h.p.evaluate(() => { const n = document.querySelector('.laptop .tl .lane-a'), w = (window.widths = []), t = performance.now(), f = () => { w.push(n.offsetWidth); if (performance.now() - t < 1600) requestAnimationFrame(f) }; f() })
      await h.p.mouse.up(); await h.p.waitForTimeout(1200); const w = await h.p.evaluate(() => window.widths), jump = Math.max(...w.map((v, i) => (i ? v - w[i - 1] : 0)))
      assert.ok(w.at(-1) > w[0] * 1.6 && new Set(w).size > 8 && jump < (w.at(-1) - w[0]) * .5, `the width jumps: ${[...new Set(w)].slice(0, 20)}`) }
    await h.L.getByRole('button', { name: 'Adjust: Client call' }).click(); await h.L.getByText('Saved: Ended at 17:00, 30m').waitFor(); await h.L.getByRole('button', { name: 'Cancel' }).click(); await h.p.waitForTimeout(600)
    await at('.area', .5); await h.L.getByRole('button', { name: /^Switched at, (14:0\d|13:59)\. / }).waitFor(); await h.L.getByRole('button', { name: 'Save' }).click(); assert.equal(await h.sum(), '3h 45m')
    await h.shot('3-done')
  }),
  flow('open-from-timeline', W, async (h) => {
    await h.L.getByRole('button', { name: 'Check: Planned time not recorded' }).click(); await h.L.getByRole('button', { name: 'Check: Overlapping entries' }).click(); await h.L.getByRole('heading', { name: 'Overlapping entries' }).waitFor(); await h.p.waitForTimeout(100); assert.ok(await h.p.evaluate(() => document.activeElement?.matches('[data-question]')))
  }),
  flow('outside', W, async (h) => {
    const y = h.L.getByRole('dialog', { name: 'Check yesterday' }), d = h.L.getByRole('dialog', { name: 'Check today' }), out = async () => { const b = await h.L.locator('.veil').boundingBox(); await h.p.mouse.click(b.x + 12, b.y + b.height / 2) }
    const b = await h.L.locator('.modal h2').first().boundingBox(), v = await h.L.locator('.veil').boundingBox(); await h.p.mouse.move(b.x + 5, b.y + 5); await h.p.mouse.down(); await h.p.mouse.move(v.x + 12, v.y + 200); await h.p.mouse.up(); assert.equal(await y.count(), 1, 'a drag that ends outside keeps it open')
    await out(); await y.waitFor({ state: 'detached' }); await h.enter(h.L); await out(); await d.waitFor({ state: 'detached' }); await h.p.waitForTimeout(700); assert.equal(await h.L.getByRole('dialog').count(), 0)
    await h.L.locator('[data-day=yesterday] .pin button').last().click(); await h.L.locator('.wk-pop').waitFor(); await h.L.locator('.goals h2').first().click(); await h.L.locator('.wk-pop').waitFor({ state: 'detached' })
  }),
  flow('overrun', W, async (h) => {
    // A planned task runs past its end. Both devices ask, any of them answers, and the timer never stops on its own.
    await h.p.waitForTimeout(1500); await h.p.getByRole('button', { name: /^Situation/ }).click(); await h.p.getByRole('menuitem', { name: 'Timer past its planned end' }).click()
    const web = h.L.locator('.nd'), la = h.P.locator('.la'), task = h.L.locator('[data-head=today] strong')
    await la.getByText('Planned until 12:00').waitFor(); await web.getByText('Still working on Homepage revisions?').waitFor(); assert.match(await web.innerText(), /Planned until 12:00, 20m over\./); assert.match(await la.innerText(), /20m over plan/); assert.match(await h.P.locator('.lock-time').innerText(), /^12:2/); await h.p.waitForTimeout(800); { const [x, y] = [await web.boundingBox(), await h.L.locator('.screen').boundingBox()]; assert.ok(y.x + y.width - x.x - x.width < 30 && y.y + y.height - x.y - x.height < 30, 'in the bottom right corner') } await h.shot('1-ask')
    await web.getByRole('button', { name: 'Finished' }).click(); await web.getByRole('button', { name: /^12:00/ }).click(); await web.getByText('Ended at 12:00').waitFor(); assert.equal(await task.innerText(), '2h'); await la.getByText('2h recorded').waitFor(); await h.p.waitForTimeout(700); await h.shot('2-ended')
    await web.getByRole('button', { name: 'Undo' }).click(); await web.getByRole('button', { name: 'Still working' }).waitFor(); await h.settle(); await h.P.locator('.lock-bar').click(); await h.P.locator('.la.island').getByRole('button', { name: 'Still working' }).click(); await h.P.locator('.la').getByText('Keep going!').waitFor(); await web.getByText('Keep going!').waitFor(); await h.p.waitForTimeout(900); await h.shot('3-going')
    { const [x, y] = await h.P.evaluate((e) => ['.la', '.sync-card'].map((q) => { const b = e.querySelector(q)?.getBoundingClientRect(); return b && { y: b.y, height: b.height } })); assert.ok(!y || y.y > x.y + x.height, 'the sync message does not cover the answer') }
    await h.P.locator('.la.small').waitFor({ timeout: 12000 }); assert.equal(await web.count(), 0); assert.match(await task.innerText(), /^2h 2/, 'still running'); await h.P.locator('.la-pill').click(); await h.shot('4-end'); await h.P.getByRole('button', { name: 'Another time' }).click(); await h.time(h.P, 'End', '1145'); await h.P.getByRole('button', { name: 'Save' }).click(); await h.settle(); assert.equal(await task.innerText(), '1h 45m')
  }),
  flow('split', W, async (h) => {
    await h.situation('No problems yesterday'); const card = h.L.locator('[data-form=split]'), list = () => h.L.locator('.today-cal ul').last().innerText()
    await card.getByText('2 tasks planned in one block').waitFor(); assert.match(await list(), /Blog images\s+13:00 to 14:30[\s\S]*Newsletter\s+14:30 to 16:00/, 'the calendar shows the split'); { const [x, y] = [h.L.getByRole('list', { name: 'Planned', exact: true }), h.L.getByRole('list', { name: 'Suggestion' })]; assert.match(await x.innerText(), /Blog images and newsletter\s+13:00 to 16:00/, 'the plan stays next to it'); const [a, b] = [await x.boundingBox(), await y.boundingBox()]; assert.ok(a.width > 150 && Math.abs(a.width - b.width) < 2 && b.x > a.x + a.width, 'side by side') } await h.shot('1-laptop')
    await card.getByRole('button', { name: 'Save' }).click(); await card.getByText('Select an option').waitFor(); const s = h.L.getByRole('slider', { name: 'Start of the second task' }); await s.press('ArrowDown'); await s.press('ArrowDown'); assert.equal(await card.getByRole('radio', { name: /another time/ }).getAttribute('aria-checked'), 'true', 'the calendar answers too'); await card.getByRole('button', { name: /^Split at, 15:00/ }).waitFor(); await h.shot('1-moved')
    await card.getByRole('button', { name: 'Save' }).click(); assert.match(await list(), /13:00 to 15:00[\s\S]*Newsletter\s+15:00 to 16:00/); assert.equal(await h.sum(), '5h planned'); await h.shot('2-split')
    await h.L.getByRole('button', { name: 'Undo' }).click(); await card.locator('.choice', { hasText: 'Keep as one' }).click(); assert.match(await list(), /and newsletter/, 'the calendar follows'); await card.getByRole('button', { name: 'Save' }).click(); assert.equal(await card.count(), 0); assert.match(await list(), /and newsletter/)
    // Any block opens from the calendar, with the same edges to drag.
    await h.L.getByRole('button', { name: 'Adjust: Homepage revisions' }).click(); await h.p.waitForTimeout(600); const end = h.L.getByRole('slider', { name: 'End of Homepage revisions' }), b = await end.boundingBox(), hour = await h.L.locator('.block.now').evaluate((n) => n.getBoundingClientRect().height / 2)
    await h.p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await h.p.mouse.down(); await h.p.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - hour, { steps: 6 }); await h.shot('3-drag'); assert.equal(await h.L.locator('.handle.live b').innerText(), '11:00 · 1h'); await h.p.mouse.up()
    assert.match(await h.L.locator('[data-head=today] small').innerText(), /\/ 5h$/, 'dragging does not save'); assert.equal(await h.sum(), '4h planned', 'the header follows the drag'); await h.L.getByRole('button', { name: 'Save' }).click(); assert.equal(await h.sum(), '4h planned'); await h.L.getByRole('button', { name: 'Undo' }).click(); assert.equal(await h.sum(), '5h planned')
    await h.L.getByRole('button', { name: 'Done' }).click(); await h.past(h.L); await h.L.getByRole('button', { name: /^Check today/ }).click(); assert.equal(await card.count(), 0, 'it does not ask again')
  }),
  flow('no-hover', W, async (h) => {
    const open = await h.p.evaluate(() => { const bad = [], walk = (rules) => { for (const r of rules) { if (r.selectorText?.includes(':hover') && !r.selectorText.includes('.phone')) bad.push(r.selectorText); if (r.cssRules) walk(r.cssRules) } }; for (const s of document.styleSheets) walk(s.cssRules); return bad }); assert.deepEqual(open, [])
    const look = (n) => n.evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderColor, c.color, c.boxShadow, c.cursor].join() }), same = async (n) => { await h.p.mouse.move(5, 5); await h.p.waitForTimeout(250); const a = await look(n); await n.hover(); await h.p.waitForTimeout(250); assert.equal(await look(n), a, 'it reacts to hover') }
    await same(h.P.locator('.s-x')); await same(h.P.locator('.choice').first()); await same(h.P.locator('.actions button').last())
    await h.p.mouse.move(5, 5); const save = h.L.getByRole('button', { name: 'Save' }), before = await look(save); await save.hover(); await h.p.waitForTimeout(250); assert.notEqual(await look(save), before, 'the laptop keeps its hover')
  }),
  flow('today-phone', W, async (h) => {
    await h.situation('No problems yesterday'); await h.p.waitForTimeout(1200); await h.P.locator('.lock-card').click(); await h.enter(h.P); await h.p.waitForTimeout(500); await h.shot('1-page')
    const d = h.P.getByRole('dialog', { name: 'Check today' }), sum = () => d.locator('.s-title p').innerText(); await d.locator('.agenda button', { hasText: '2 tasks planned in one block' }).click(); await h.shot('2-split')
    await d.locator('.choice', { hasText: 'Split at 14:30' }).click(); await d.getByRole('button', { name: 'Save' }).click(); assert.match(await h.L.locator('.today-cal ul').last().innerText(), /Newsletter/); await h.shot('3-done')
    await d.locator('.agenda button', { hasText: 'Newsletter' }).click(); await h.shot('4-edit'); await d.getByRole('button', { name: 'Remove' }).click(); assert.match(await sum(), /^3h 30m planned/); await d.getByRole('button', { name: 'Undo' }).click(); await h.p.waitForTimeout(150); assert.match(await sum(), /^5h planned/)
  }),
  flow('week', W, async (h) => {
    const w = h.L.locator('.wk'), total = () => w.locator('[data-head=yesterday] strong').innerText(), end = () => w.locator('[data-day=yesterday] .block', { hasText: 'Client call' }).innerText()
    // Behind the check, an answer appears on the week only when it is saved.
    await h.pick(h.L, '17:00'); assert.equal(await total(), '18h 32m'); await h.L.getByRole('button', { name: 'Close and finish later' }).click(); await h.today(h.L); await h.shot('1-skipped')
    assert.equal(await total(), '18h 32m'); assert.match(await end(), /still running/); assert.equal(await w.locator('.block.lane-a, .block.lane-b').count(), 2); assert.equal(await w.getByRole('button', { name: /^Check: / }).count(), 3); assert.equal(await h.L.getByRole('button', { name: 'Open: Homepage copy' }).count(), 1)
    { const [n, r] = [await w.locator('.wk-now').boundingBox(), await w.locator('.rest').boundingBox()]; assert.ok(Math.abs(r.y + r.height - n.y) < 4, 'the timer reaches the current time') }
    // The phone saves, the week follows.
    await h.pick(h.P, '17:00', 'Save'); assert.equal(await total(), '2h 20m'); assert.match(await end(), /16:30 – 17:00/); assert.equal(await w.locator('.rest').count(), 0)
    // A block opens its settings and its problem. The icon opens the problem alone.
    await w.getByRole('button', { name: 'Open: Homepage copy' }).click(); { const d = h.L.getByRole('dialog', { name: 'Time entry' }); assert.equal(await d.getByLabel('Description').inputValue(), 'Homepage copy'); const o = d.getByRole('group', { name: 'Overlapping entries' }); await h.shot('1b-block')
      await o.getByRole('button', { name: 'Switched at 14:10' }).click(); assert.equal(await o.getByRole('button', { name: 'Switched at 14:10' }).getAttribute('aria-pressed'), 'true'); assert.equal(await total(), '2h 20m', 'not saved yet'); await d.getByRole('button', { name: 'Save' }).click(); assert.equal(await total(), '2h'); await w.getByRole('button', { name: 'Undo' }).click(); assert.equal(await total(), '2h 20m') }
    await w.getByRole('button', { name: /^Open: 14:30/ }).click(); { const d = h.L.getByRole('dialog', { name: 'New time entry' }); await d.getByRole('button', { name: 'Not worked' }).click(); await h.shot('1c-gap'); await d.getByRole('button', { name: 'Save' }).click(); assert.equal(await total(), '2h 20m'); assert.doesNotMatch(await w.locator('[data-day=yesterday]').innerText(), /Not worked/, 'blank'); await w.getByRole('button', { name: 'Undo' }).click() }
    // Skipped items can be changed on the week: click, drag, save, undo.
    await w.getByRole('button', { name: 'Check: Overlapping entries' }).click(); const pop = h.L.getByRole('dialog', { name: 'Adjust yesterday' }); await pop.waitFor(); assert.equal(await pop.getByLabel('Description').count(), 0, 'the icon opens only its problem'); await h.shot('2-overlap')
    const g = await w.locator('.handle.switch > div').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height / 2; await h.p.mouse.move(x, y); await h.p.mouse.down(); await h.p.mouse.move(x, y - 40, { steps: 5 }); await h.shot('3-drag'); await h.p.mouse.up()
    assert.equal(await total(), '2h 20m', 'a drag does not save'); await pop.getByRole('button', { name: 'Save' }).click(); assert.equal(await total(), '2h'); assert.equal(await h.phone(), '2h'); assert.equal(await w.locator('.block.lane-a').count(), 0)
    await w.getByRole('button', { name: 'Undo' }).click(); assert.equal(await total(), '2h 20m'); assert.equal(await h.phone(), '2h 20m')
    await w.getByRole('button', { name: /^Check: Planned/ }).click(); await h.shot('4-gap'); await h.pick(h.L, 'Worked 14:30 to 16:30', 'Save'); assert.equal(await total(), '4h 20m'); assert.match(await w.locator('[data-day=yesterday]').innerText(), /14:30 – 16:30/)
    // Saved answers can change again, and Undo brings the last one back.
    const side = h.L.getByRole('dialog', { name: 'Time entry' }), save = () => side.getByRole('button', { name: 'Save' }).click(), wide = (await w.boundingBox()).width
    await w.getByRole('button', { name: 'Open: Client call' }).click(); await side.waitFor(); assert.equal(await h.L.locator('.veil').count(), 0, 'nothing gets dark'); assert.equal((await w.boundingBox()).width, wide, 'the week stays in place'); await h.shot('4b-side')
    const e = w.getByRole('slider', { name: 'End of Client call' }); await e.press('PageDown'); await save(); assert.equal(await total(), '4h 35m'); await w.getByRole('button', { name: 'Undo' }).click(); assert.equal(await total(), '4h 20m')
    // Today changes here too, and on every screen.
    await w.getByRole('button', { name: 'Open: Blog images and newsletter' }).click(); await h.shot('4c-today'); await h.L.getByRole('group', { name: '2 tasks planned in one block' }).waitFor(); await h.p.keyboard.press('Escape')
    await w.getByRole('button', { name: 'Split: Blog images and newsletter' }).click(); await h.shot('5-today'); await w.locator('.choice', { hasText: 'Split at 14:30' }).click(); await w.getByRole('button', { name: 'Save' }).click(); assert.match(await w.locator('[data-day=today]').innerText(), /Newsletter/)
    await w.getByRole('button', { name: 'Open: Homepage copy' }).click(); await side.getByLabel('Description').fill('Homepage text'); await save(); assert.match(await w.locator('[data-day=yesterday]').innerText(), /Homepage text/); await h.settle(); assert.match(await h.P.locator('.phone, .day-page, .ph-app').first().innerText(), /Homepage text/)
    await w.getByRole('button', { name: 'Undo' }).click(); assert.match(await w.locator('[data-day=yesterday]').innerText(), /Homepage copy/); assert.equal(await total(), '4h 20m')
    await w.getByRole('button', { name: 'Open: Homepage design, planned' }).click(); assert.equal(await h.L.getByRole('dialog', { name: 'Planned block' }).getByRole('button', { name: 'Save' }).count(), 0)
    await w.getByRole('button', { name: 'Open: Homepage revisions' }).click(); await h.shot('6-edit'); await h.L.getByRole('dialog', { name: 'Planned block' }).getByRole('button', { name: 'Delete' }).click(); assert.match(await w.locator('[data-head=today]').innerText(), /3h/)
    await w.getByRole('button', { name: 'Undo' }).click(); assert.match(await w.locator('[data-head=today]').innerText(), /5h/); await w.getByRole('button', { name: 'Open: Newsletter' }).click(); await h.p.keyboard.press('Escape'); assert.equal(await h.L.getByRole('dialog', { name: 'Planned block' }).count(), 0)
    // Past plans can be hidden from the column itself, once the day is checked.
    await w.getByRole('button', { name: 'Check: Overlapping entries' }).click(); await h.pick(h.L, '14:10', 'Save'); assert.equal(await h.L.locator('.bar2').getByRole('button', { name: /planned/ }).count(), 0); await w.locator('[data-head=yesterday]').getByRole('img', { name: 'Checked' }).waitFor()
    // The plan for today stays, and the check follows the same choice.
    { const rec = w.locator('[data-day=yesterday] .block.rec').first(), before = (await rec.boundingBox()).width; await h.L.getByRole('button', { name: 'Hide previously planned' }).click(); await h.shot('8-no-plan')
      assert.ok((await rec.boundingBox()).width > before * 1.3, 'recorded takes the room'); assert.equal(await w.getByRole('button', { name: /^Open: .*planned$/ }).count(), 0); assert.ok(await w.locator('[data-day=today] .plan').first().isVisible())
      await w.getByRole('button', { name: 'Show previously planned' }).click(); await h.p.waitForTimeout(500); assert.ok(await w.locator('[data-day=yesterday] .plan').first().isVisible()) }
    await h.L.getByRole('button', { name: 'List' }).click(); assert.match(await h.L.locator('.log').innerText(), /Client call/); await h.shot('7-list')
  }),
  ...[900, 480].map((w) => flow(`week-${w}`, w, async (h) => {
    await h.L.getByRole('button', { name: 'Close and finish later' }).click(); await h.today(h.L); await h.shot('1'); await h.L.getByRole('button', { name: /^Check: Planned/ }).click()
    await h.L.getByRole('dialog', { name: 'Adjust yesterday' }).waitFor(); await h.shot('2-gap'); await h.pick(h.L, 'Worked 14:30 to 16:30', 'Save'); assert.equal(await h.L.locator('[data-head=yesterday] strong').innerText(), '20h 32m')
    await h.L.getByRole('button', { name: /^Open: Client call$/ }).click(); await h.L.getByRole('dialog', { name: 'Time entry' }).waitFor(); await h.shot('3-side')
  })),
  flow('sync', W, async (h) => {
    const cards = h.p.locator('.sync-card'), week = () => h.L.locator('[data-head=yesterday] strong').innerText()
    await h.L.locator('.tl .pin.timer button').click(); await h.L.locator('.choice', { hasText: '17:00' }).first().click(); await h.L.getByRole('button', { name: 'Save' }).click()
    // The laptop shows its own change at once. The phone waits for it.
    assert.equal(await h.L.locator('.sum strong').innerText(), '2h 20m'); assert.match(await h.P.locator('.hours').innerText(), /18h 32m/); assert.equal(await cards.count(), 2); assert.match(await cards.first().innerText(), /Syncing devices/); await h.shot('sync-1')
    assert.ok(await h.p.evaluate(() => { const n = document.querySelector('.wk-now').getBoundingClientRect(); return document.elementsFromPoint(n.right - 5, n.top + 1).some((e) => e.matches('.modal, .veil')) && getComputedStyle(document.querySelector('.app')).isolation === 'isolate' }), 'the page stays behind the check')
    await h.settle(); assert.match(await h.P.locator('.hours').innerText(), /2h 20m/); assert.deepEqual(await cards.allInnerTexts(), ['All devices synced', 'All devices synced']); await h.shot('sync-2'); await h.p.waitForTimeout(1900); assert.equal(await cards.count(), 0, 'it closes by itself')
    // Offline, nothing travels, and only the device that saved says so.
    await h.signal(); await h.L.getByRole('button', { name: 'Change: Timer over 8h' }).click(); await h.L.locator('.choice', { hasText: 'Remove this entry' }).click(); await h.L.getByRole('button', { name: 'Save' }).click(); assert.deepEqual((await cards.allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')), ['Another device is offline. Changes are saved and will sync when it reconnects.']); await h.shot('sync-3')
    await h.p.getByRole('switch', { name: 'Phone has signal' }).click({ force: true }); assert.match(await cards.last().innerText(), /Syncing devices/); assert.match(await h.P.locator('.hours').innerText(), /2h 20m/); await h.settle(); assert.match(await h.P.locator('.hours').innerText(), /1h 50m/); assert.equal(await week(), '1h 50m')
  }),
  flow('keep', W, async (h) => {
    await h.pick(h.L, 'Still running', 'Save'); assert.match(await h.sum(), /^18h/); assert.equal(await h.P.locator('.ph-timer').count(), 1)
    await h.pick(h.L, 'Not worked', 'Save'); await h.shot('0-overlap'); await seen(h, '.twice'); await large(h, '.twice', 90); await h.pick(h.L, '13:50', 'Save'); assert.equal(await h.sum(), '18h 12m'); assert.ok(await h.L.getByText('Yesterday is checked').isVisible()); await h.shot('1')
    await h.quiet(); await h.P.locator('.checked').getByRole('button', { name: 'Close', exact: true }).click(); await h.today(h.P); await h.P.getByRole('button', { name: 'End timer' }).click(); await h.pick(h.P, '17:00', 'Save'); assert.equal(await h.sum(), '2h')
  }),
  flow('pile', W, async (h) => {
    // More than two entries at once, apart from the main flow.
    await h.p.getByRole('button', { name: /^Situation/ }).click(); await h.p.getByRole('menuitem', { name: /4 entries at once/ }).click(); const { L, P } = h, sum = () => L.locator('.total strong').innerText(), title = (s) => s.locator('.question h2').innerText(), save = (s) => s.getByRole('button', { name: 'Save' }).click()
    await L.getByRole('dialog').waitFor(); await h.p.waitForTimeout(700); assert.equal(await title(L), '3 overlapping entries'); assert.equal(await sum(), '10h'); await h.shot('1-three'); await save(L); await L.getByText('Select an option').waitFor()
    await L.locator('.choice', { hasText: 'Last started' }).click(); assert.equal(await sum(), '8h 45m', 'the total follows the draft'); await h.shot('2-last'); await save(L); assert.equal(await title(P), '4 overlapping entries', 'the other screen follows'); await h.shot('3-four')
    await P.locator('.choice', { hasText: 'Set each interval' }).click(); await save(P); assert.equal(await P.getByText('Select a task.').count(), 5); for (const s of await P.locator('.pile-parts select').all()) await s.selectOption({ index: 1 }); await h.shot('4-parts')
    await P.locator('.choice', { hasText: 'One entry' }).click(); await P.getByLabel('Entry that counts').selectOption('Blog images'); await P.getByText('The other entries still overlap').waitFor(); await h.shot('5-one'); await save(P); assert.equal(await title(L), '3 overlapping entries'); await P.locator('.day-toast').getByRole('button', { name: 'Undo' }).click(); assert.equal(await title(L), '4 overlapping entries')
    await P.locator('.choice', { hasText: 'Last started' }).click(); await save(P); await P.getByText('Yesterday is checked').waitFor(); assert.match(await L.locator('.checked').innerText(), /6h 15m recorded/); assert.ok((await P.locator('.checked .big').boundingBox()).height < 80, 'the total stays on one line'); await h.p.waitForTimeout(4800); await h.shot('6-done')
  }, true),
  flow('pile-drag', W, async (h) => {
    // Each entry has two handles in its own column. The columns wait for the release, and the phone sets the same times.
    await h.p.getByRole('button', { name: /^Situation/ }).click(); await h.p.getByRole('menuitem', { name: /4 entries at once/ }).click(); const { L, P, p } = h, title = (s) => s.locator('.question h2').innerText(), save = (s) => s.getByRole('button', { name: 'Save' }).click()
    await L.getByRole('dialog').waitFor(); await p.waitForTimeout(900); const block = L.locator('.modal .block', { hasText: 'Homepage design' }), wide = () => block.evaluate((n) => n.offsetWidth), half = await wide(), grip = async (n) => { const b = await L.getByRole('slider', { name: n }).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }, hour = await L.locator('.tl-hours span').evaluateAll((l) => l[2].getBoundingClientRect().top - l[0].getBoundingClientRect().top)
    { const [x, y] = await grip('End of Homepage design'); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y - hour * .75, { steps: 6 }); await p.mouse.move(x, y - hour * 1.5, { steps: 6 }); await p.waitForTimeout(500); assert.equal(await wide(), half, 'still in its column'); await h.shot('1-drag'); await p.mouse.up(); await p.waitForTimeout(800); assert.ok(await wide() > half * 1.5, 'opens on release') }
    assert.match(await block.innerText(), /09:00 to 10:00/); assert.ok(await L.getByRole('radio', { name: /Set the times/ }).isChecked()); await h.shot('2-released')
    await L.getByRole('slider', { name: 'Start of Emails' }).press('PageDown'); await save(L); assert.equal(await title(P), '4 overlapping entries')
    await P.locator('.choice', { hasText: 'Set the times' }).click(); await save(P); await P.getByText('Change a start or an end.').waitFor(); assert.equal(await P.locator('.ios-time').count(), 8); await P.locator('.pile-times li', { hasText: 'Blog images' }).getByRole('button', { name: /^To, / }).click(); await p.locator('.ios-pop').waitFor(); await p.waitForTimeout(800); assert.ok(await p.locator('.ios-pop').isVisible(), 'stays open'); await h.shot('3-phone')
  }, true),
  flow('past-midnight', W, async (h) => {
    await h.pick(h.L, 'Another time'); await h.time(h.L, 'Ended at', '0100'); await h.L.getByText('8h 30m').first().waitFor(); assert.ok(await h.L.locator('.tl').getByText('Continues after midnight').isVisible()); await h.shot('1'); await h.L.getByRole('button', { name: 'Save' }).click()
    await h.pick(h.L, 'Not worked', 'Save'); await h.pick(h.L, '13:50', 'Save'); assert.equal(await h.sum(), '10h'); await h.shot('2'); await h.L.locator('.checked').getByRole('button', { name: 'Close' }).click(); await h.today(h.L); assert.equal(await h.L.locator('[data-head=today] strong').innerText(), '0m'); assert.match(await h.L.locator('[data-day=today]').innerText(), /Client call\s+Started yesterday\s+Ended at 01:00\s+Counted on Tue/, 'drawn on both days, counted on the first'); await h.shot('3-page')
  }),
  flow('lock', W, async (h) => {
    const card = h.P.locator('.lock-card'); await h.p.waitForTimeout(1200); assert.match(await card.innerText(), /^Check yesterday\s+3 alerts\. Timer still running\./); await h.shot('1')
    await h.pick(h.L, '17:00', 'Save'); assert.match(await card.innerText(), /2 alerts/); assert.ok(!/running/.test(await card.innerText()))
    await h.pick(h.L, 'Worked 14:30 to 16:30', 'Save'); await h.pick(h.L, '14:10', 'Save'); assert.match(await card.innerText(), /5h planned today\s+(now\s+)?10:00, Homepage revisions/)
    assert.equal(await h.p.evaluate(() => /(your|the) (phone|laptop)|on (phone|laptop)/i.test(document.querySelector('main').textContent)), false, 'no device is named')
    await h.L.locator('.checked').getByRole('button', { name: 'Close' }).click(); await h.enter(h.L); await h.L.getByRole('switch', { name: 'Notify me when a timer' }).click(); await h.L.getByRole('button', { name: 'Show an example' }).click(); await h.P.locator('.la').waitFor(); assert.equal(await card.count(), 1); await h.p.waitForTimeout(1500); await h.shot('2-done')
    await card.last().click(); await h.enter(h.P); assert.ok(await h.P.getByRole('dialog', { name: 'Check today' }).isVisible()); assert.equal(await h.p.evaluate(() => /\bfix/i.test(document.title + document.querySelector('main').textContent)), false, 'the product says check, not fix'); assert.equal(await h.p.evaluate(() => /welcome|maybe|\bwe(’ll)?\b|you’(re|ll)/i.test(document.querySelector('main').textContent)), false, 'the system states facts'); await h.p.waitForTimeout(1200); await h.shot('3-open')
  }, true),
  flow('clean', W, async (h) => {
    await h.situation('No problems yesterday'); assert.equal(await h.L.getByRole('dialog', { name: 'Check yesterday' }).count(), 0); await h.p.waitForTimeout(1200); assert.match(await h.P.locator('.lock-card').innerText(), /5h planned today/); await h.shot('1')
    await h.P.locator('.lock-card').click(); await h.enter(h.P); await h.shot('2-phone')
    await h.L.getByRole('switch', { name: 'Notify me when a timer' }).click(); await h.L.getByRole('button', { name: 'Show an example' }).click(); await h.P.getByRole('button', { name: 'Still working' }).click(); await h.L.getByText('Keep going!').waitFor(); await h.L.locator('.nd').waitFor({ state: 'detached', timeout: 12000 }); assert.equal(await h.P.locator('.la').count(), 0, 'an example leaves nothing behind')
    await h.today(h.P); await h.today(h.L); await h.shot('3-page'); await h.L.getByRole('button', { name: 'Check today' }).click(); await h.today(h.L)
  }, true),
  flow('once', W, async (h) => {
    await main(h); await h.L.locator('.checked').getByRole('button', { name: 'Close' }).click(); await h.today(h.L)
    await h.quiet(); await h.P.locator('.checked').getByRole('button', { name: 'Close', exact: true }).click(); await h.p.waitForTimeout(900); assert.equal(await h.P.locator('.day-page').count(), 0); assert.equal(await h.P.getByRole('dialog').count(), 0, 'already seen on another device')
    assert.equal(await h.L.getByRole('button', { name: 'See what changed' }).count(), 0); await h.p.waitForTimeout(900); assert.equal(await h.L.getByRole('dialog').count(), 0, 'once a day')
  }),
  flow('one-at-a-time', W, async (h) => {
    // One question at a time, in the order of the day. Later skips it, the last answer can be taken back, and closing keeps the rest.
    const title = () => h.P.locator('.s-ask h2').innerText(), press = async (name) => { await h.P.getByRole('button', { name, exact: true }).click(); await h.p.waitForTimeout(100) }
    assert.match(await title(), /Overlapping/); await press('Later'); assert.match(await title(), /not recorded/); await press('Later'); assert.match(await title(), /^Timer/); await press('Later'); assert.match(await title(), /Overlapping/)
    await press('Save'); assert.ok(await h.P.getByText('Select an option').isVisible()); assert.match(await h.sum(), /^18h/)
    await h.pick(h.P, '17:00', 'Save'); assert.equal(await h.sum(), '2h 20m'); assert.match(await title(), /Overlapping/); await h.P.locator('.day-toast').waitFor(); { const [x, y, z] = [await h.P.locator('.day-toast').boundingBox(), await h.P.locator('.actions').boundingBox(), await h.P.locator('.choice').last().boundingBox()]; assert.equal(await h.P.locator('.day-toast').evaluate((e) => e.scrollHeight > e.clientHeight), false, 'one line'); assert.ok(x.y >= z.y + z.height && x.y + x.height <= y.y + 17, 'the toast covers no answer and no button') } assert.ok(await h.p.evaluate(() => document.activeElement?.matches('.phone [data-question]')), 'focus goes to the question'); await h.shot('1-undo')
    await press('Undo'); assert.match(await h.sum(), /^18h/); assert.equal(await h.P.locator('.day-toast').count(), 0)
    await h.pick(h.P, '17:00', 'Save'); await h.P.locator('.day-toast').waitFor({ state: 'detached', timeout: 8000 }); await h.pick(h.P, '14:10', 'Save'); assert.match(await title(), /not recorded/); assert.equal(await h.P.getByRole('button', { name: 'Later', exact: true }).count(), 0, 'nothing else to go to')
    await noToday(h.P.locator('.day-page')); await press('Close and finish later'); await h.enter(h.P); await h.shot('2-today'); await h.today(h.P); await h.fixOnPhone(); assert.match(await title(), /not recorded/, 'what was left comes back')
  }),
  flow('gate', W, async (h) => {
    // Time to talk before anything happens. Start over goes back to it, and another situation can be chosen first.
    await h.p.getByRole('button', { name: 'Start over' }).click(); await h.p.waitForTimeout(2500); assert.equal(await h.L.getByRole('dialog').count(), 0); assert.ok(!await h.P.locator('.lock-card').isVisible(), 'no notification yet'); await h.shot('1-waiting')
    await h.p.getByRole('button', { name: /^Situation/ }).click(); await h.p.getByRole('menuitem', { name: /^Timer, different answers/ }).click(); await h.p.waitForTimeout(4200); assert.equal(await h.P.locator('.sync-card').count(), 0, 'the phone does not reconnect yet')
    await h.go(); assert.equal(await h.p.locator('.gate').count(), 0); await h.L.getByRole('dialog', { name: 'Sync conflict' }).waitFor({ timeout: 9000 })
  }),
  ...[W, 390].map((w) => flow('more' + w, w, async (h) => {
    // Under the screens, one button lists the other features, and each one opens its own situation.
    const b = h.p.getByRole('button', { name: 'Let’s see what other features Erick made' }), card = (t) => h.p.locator('.more li').filter({ hasText: t }).getByRole('button')
    const low = async (s) => (await s.boundingBox()), [x, y] = [await low(b), await low(w === W ? h.P : h.L)]; assert.ok(x.y >= y.y + y.height, 'under the screens'); assert.equal(await h.p.locator('.more li').count(), 0)
    await b.click(); assert.equal(await h.p.locator('.more li').count(), 3); await h.shot('1-list')
    await card('Live Activity').click(); await h.P.locator('.la').getByText('Planned until 12:00').waitFor(w === W ? {} : { state: 'attached' }); await h.L.locator('.nd').getByText('Still working on Homepage revisions?').waitFor(); await h.p.waitForTimeout(700); assert.equal(await h.p.evaluate(() => scrollY), 0, 'back to the screens'); await h.shot('2-live')
    await card('3 and 4 entries').click(); await h.L.locator('.pile-day').first().waitFor(); await h.shot('3-pile')
    await card('Matching answers').click(); await h.L.locator('.notice.match').waitFor({ timeout: 9000 }); assert.equal(await card('Matching answers').getAttribute('aria-current'), 'true'); await h.shot('4-merged')
    await h.p.getByRole('button', { name: 'Start over' }).click(); assert.equal(await h.p.locator('.more').count(), 0, 'nothing but the start')
  })),
  flow('shadow', 1536, async (h) => {
    // The shadow has the size of the check at rest, while it grows and when it ends as a small card. The page stays behind it, and no button covers a date.
    const same = async (what) => { const [a, b] = await h.L.locator('.modal').evaluate((m) => { const s = getComputedStyle(m.parentElement, '::before'), c = getComputedStyle(m).clipPath.match(/inset\((.*?) round/)[1], px = (v, full) => { const e = document.createElement('i'); e.style.cssText = `position:absolute;width:${v}`; m.parentElement.append(e); const box = document.createElement('i'); box.style.cssText = `position:absolute;width:${full}px`; m.parentElement.append(box); box.append(e); const r = parseFloat(getComputedStyle(e).width) || 0; box.remove(); return r }, parts = c.match(/calc\([^)]*\)|\S+/g), side = parts[1] ?? parts[0]; return [parseFloat(s.width), m.offsetWidth - 2 * px(side, m.offsetWidth)] }); assert.ok(Math.abs(a - b) < 6, `${what}: shadow ${a}, check ${b}`) }
    await same('at rest'); const apart = async () => { const l = await h.L.locator('.wk-head').evaluateAll((e) => e.filter((x) => x.querySelector('button')).map((x) => x.querySelector('button').getBoundingClientRect().right - x.getBoundingClientRect().right)); assert.ok(l.length && l.every((d) => d <= 0), `a button leaves its day: ${l}`) }; await apart(); await h.shot('1-rest')
    await h.p.getByRole('button', { name: 'Start over' }).click(); await h.go(); await h.L.locator('.modal.opening').waitFor(); await same('first words'); await h.shot('2-words')
    await h.p.waitForFunction(() => document.querySelector('.laptop .modal:not(.opening)')?.getAnimations().length); await h.p.evaluate(() => { for (const a of document.querySelector('.laptop .veil').getAnimations({ subtree: true })) if (/clip-path|width|height/.test(a.transitionProperty)) { a.pause(); a.currentTime = 90 } }); await same('growing'); if (shots) await h.p.screenshot({ path: `${shots}/shadow-3-growing.png` })
    await h.p.reload(); await h.go(); await h.open('all', 'merged'); await h.p.waitForTimeout(800); await same('small card'); await apart(); await h.shot('4-card')
    await h.p.getByRole('button', { name: /^Situation/ }).click(); await h.p.getByRole('menuitem', { name: /3 and 4 entries at once/ }).click(); await h.L.locator('.pile-day').first().waitFor(); assert.ok(await h.L.locator('.app').isVisible(), 'the page is behind'); await h.shot('5-pile')
  }),
  ...[2560, 3840].map((w) => flow('large' + w, w, async (h) => {
    // On a 4K screen the page fills the laptop, so nothing behind the check is cut.
    for (const v of ['Both', 'Laptop']) { await h.p.locator('.tabs').getByText(v, { exact: true }).click(); await h.p.waitForTimeout(500); const [a, b] = [await h.L.boundingBox(), await h.L.locator('.veil').boundingBox()]; for (const k of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(a[k] - b[k]) < 1.5, `${v} ${k}: laptop ${a[k]}, page ${b[k]}`) }
    await h.p.locator('.tabs').getByText('Both', { exact: true }).click(); const [l, r] = [await h.L.boundingBox(), await h.P.boundingBox()]; assert.ok(Math.abs(l.x - (w - r.x - r.width)) < 2, 'in the middle'); await h.shot('1')
    await h.p.locator('.tabs').getByText('Phone', { exact: true }).click(); const f = await h.P.boundingBox(); assert.ok(Math.abs(f.x + f.width / 2 - w / 2) < 2, 'the phone is in the middle')
  })),
  flow('lock-quiet', W, async (h) => {
    // The lock screen says nothing about sync, before, during or after a change made on the laptop.
    await h.L.locator('.choice', { hasText: '14:10' }).first().click(); await h.L.getByRole('button', { name: 'Save' }).click(); await h.L.locator('.sync-card').waitFor()
    for (let i = 0; i < 12; i++) { assert.equal(await h.P.locator('.sync-card, .notice').count(), 0); await h.p.waitForTimeout(200) } await h.shot('1-lock')
    await h.P.locator('.lock-card').first().click(); await h.P.locator('.notice').waitFor()
  }, true),
  flow('touch', W, async (h) => {
    // The overlap on the phone, answered with a finger on the strip. The form follows on release, a tap takes that time, and going up and down still scrolls.
    const c = await h.p.context().newCDPSession(h.p), bar = async () => h.P.locator('.strip-row > div').first().boundingBox(), send = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    const s = h.P.getByRole('slider', { name: 'Switch between tasks' }), says = () => s.getAttribute('aria-valuetext'); assert.equal(await says(), 'Not set'); await h.p.waitForTimeout(600); await h.shot('1-before')
    const g = await s.boundingBox(), [x, y] = [g.x + g.width / 2, g.y + g.height / 2], ten = (await bar()).width / 9
    await send('touchStart', x, y); for (let i = 1; i <= 8; i++) { await send('touchMove', x - ten * 2 * i / 8, y); await h.p.waitForTimeout(20) } assert.equal(await says(), '13:40'); assert.equal(await h.P.locator('.choice[data-checked]').count(), 0, 'nothing is answered before the release'); await h.shot('2-drag')
    await send('touchEnd'); await h.p.waitForTimeout(500); assert.match(await h.P.locator('.choice[data-checked]').innerText(), /another time/); assert.match(await h.P.locator('.strip').innerText(), /13:40/); await h.shot('3-released')
    { const b = await bar(); await send('touchStart', b.x + b.width * 8 / 9, b.y + b.height / 2); await send('touchEnd'); await h.p.waitForTimeout(500); assert.equal(await says(), '14:20') }
    await s.press('ArrowLeft'); await h.p.waitForTimeout(100); assert.equal(await says(), '14:19'); await h.P.getByRole('button', { name: 'Save', exact: true }).click(); await h.settle(); assert.match(await h.L.locator('.tl').innerText(), /14:19/, 'the laptop has it')
  }),
  flow('voice', W, async (h) => {
    await h.p.addInitScript(() => { window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { window.ear = this } stop() { this.onend() } abort() {} } }); await h.p.reload(); await h.go(); await h.L.getByRole('dialog').waitFor(); await h.situation('No problems yesterday')
    const hear = async (t) => { await h.p.evaluate((t) => { window.ear.onresult({ results: [[{ transcript: t }]] }); }, t); await h.p.waitForTimeout(50) }, end = () => h.p.evaluate(() => window.ear.onend())
    await h.P.locator('.lock-card').click(); const card = h.P.locator('.day-page'); await h.enter(h.P); await h.shot('1-idle')
    await card.getByRole('button', { name: 'Tell me today’s plan' }).click(); await card.getByRole('button', { name: 'Move blog images' }).waitFor(); await h.p.waitForTimeout(700); await h.shot('1-open'); await card.getByRole('button', { name: 'Start listening' }).click(); await hear('Move blog images to 2 pm'); await h.shot('2-listening'); await end(); await card.getByText('Proposed change, not applied').waitFor(); await h.shot('3-proposal'); assert.equal(await card.getByRole('button', { name: 'Done' }).count(), 0, 'only Apply or Discard'); assert.match(await card.locator('.agenda .preview').innerText(), /14:00[\s\S]*until 17:00/, 'the list shows the proposal'); assert.match(await h.L.locator('.today-cal ul').last().innerText(), /14:30 to 16:00/, 'nothing changes before Apply')
    await card.getByRole('button', { name: 'Apply' }).click(); await h.settle(); assert.match(await h.L.locator('.today-cal ul').last().innerText(), /14:00 to 15:30/); assert.ok(await h.L.getByText('Today’s plan changed on another device').isVisible()); await h.shot('4-applied')
    await card.getByRole('button', { name: 'Undo' }).click(); await h.settle(); assert.match(await h.L.locator('.today-cal ul').last().innerText(), /13:00 to 14:30/); await card.getByText('Change undone').waitFor(); await card.getByRole('button', { name: 'Close chat' }).click(); await card.getByRole('button', { name: 'Done' }).waitFor()
    await h.L.getByRole('button', { name: 'Tell me today’s plan' }).click(); await h.L.getByRole('button', { name: 'Start listening' }).click(); await h.p.evaluate(() => { window.ear.onerror({ error: 'not-allowed' }); window.ear.onend() }); await h.L.getByText('Microphone blocked').waitFor()
    await h.L.getByLabel('Change to today’s plan').fill('Move blog images to 11 am'); await h.p.keyboard.press('Enter'); await h.L.getByText('overlap for 1h').waitFor(); await h.shot('5-laptop'); await h.L.getByRole('button', { name: 'Discard' }).click()
    await h.L.getByLabel('Change to today’s plan').fill('make me a coffee'); await h.L.getByRole('button', { name: 'Send' }).click(); await h.L.getByText('Reading the request').waitFor(); await h.L.getByText('Request not recognized').waitFor(); await h.L.getByLabel('Change to today’s plan').fill('remove homepage revisions'); await h.L.getByRole('button', { name: 'Send' }).click(); await h.L.getByRole('button', { name: 'Apply' }).click(); assert.equal(await h.sum(), '3h planned'); await h.p.waitForTimeout(500); await h.shot('6-chat')
    await h.L.getByLabel('Change to today’s plan').fill('add invoice review at 4 pm for 1 hour'); await h.p.keyboard.press('Enter'); await h.L.getByRole('button', { name: 'Apply' }).waitFor(); await h.p.keyboard.press('Escape'); assert.equal(await h.L.locator('.chat').count(), 0); assert.ok(await h.L.getByRole('dialog', { name: 'Check today' }).isVisible(), 'Escape closes only the chat'); assert.equal(await h.sum(), '3h planned', 'closing discards the proposal'); assert.ok(!/invoice/i.test(await h.L.locator('.today-cal').innerText()), 'the calendar forgets it')
    await h.signal(); assert.ok(await card.getByRole('button', { name: 'Tell me today’s plan' }).isDisabled())
  }, true),
  flow('close', W, async (h) => {
    await h.p.keyboard.press('Tab'); await h.L.getByRole('button', { name: 'Close and finish later' }).click(); await h.enter(h.L); await h.shot('0-today'); await h.today(h.L); await h.shot('1'); await h.L.getByRole('button', { name: /^Check yesterday, 3/ }).click(); assert.ok(await h.L.getByRole('dialog').isVisible())
  }),
  flow('phone-all', W, async (h) => {
    await h.shot('1'); assert.equal(await h.P.getByRole('img', { name: '0 of 3 checked' }).count(), 1); assert.equal(await h.P.locator('.hours').innerText(), '18h 32m')
    await h.P.getByRole('button', { name: 'Close and finish later' }).click(); await h.today(h.P); await h.shot('0-home'); await h.fixOnPhone(); await h.p.locator('.day-page').waitFor()
    { const later = h.P.getByRole('button', { name: 'Later', exact: true }); await later.click(); await h.p.waitForTimeout(100); await later.click(); await h.P.getByRole('heading', { name: /^Timer/ }).waitFor() } await h.shot('2-timer'); await noToday(h.P.locator('.day-page')); { const [x, y] = [await h.P.locator('.choice').last().boundingBox(), await h.P.locator('.actions').boundingBox()]; assert.ok(x.y + x.height <= y.y + 1, 'all answers are in view') }
    await h.pick(h.P, '17:00'); await h.shot('2-preview'); await h.P.getByRole('button', { name: 'Save' }).click(); assert.equal(await h.sum(), '2h 20m')
    await h.shot('3-next'); await h.pick(h.P, 'Worked 14:30 to 16:30', 'Save'); await h.shot('3-overlap'); await h.pick(h.P, '14:10', 'Save'); assert.equal(await h.phone(), '4h'); assert.equal(await h.sum(), '4h'); await h.shot('4-done')
    assert.match(await h.P.locator('.checked').innerText(), /^Yesterday is checked\s+[\dhm ]+ recorded\s+\$\d+ for Luma Studio$/, 'nothing else on the card'); await h.quiet(); await h.P.locator('.checked').getByRole('button', { name: 'Close', exact: true }).click(); await h.P.getByRole('button', { name: 'See what changed' }).click(); await h.shot('5-changes'); await h.P.getByRole('button', { name: 'Change: Planned, not recorded' }).click(); await h.pick(h.P, 'Not worked', 'Save'); assert.equal(await h.sum(), '2h')
    await h.P.getByRole('button', { name: 'Undo all changes' }).click(); assert.match(await h.sum(), /^18h/)
  }),
  flow('phone-offline', W, async (h) => {
    await h.signal(); await h.fixOnPhone(); await h.pick(h.P, '17:00', 'Save'); await h.pick(h.P, 'Not worked', 'Save'); await h.pick(h.P, '13:50', 'Save')
    assert.equal(await h.phone(), '2h'); assert.match(await h.sum(), /^18h/); await main(h); await h.shot('1'); await h.signal(); assert.equal(await h.sum(), '2h')
    await h.shot('2-conflicts'); await h.pick(h.P, 'Worked 14:30', 'Save'); await h.pick(h.L, '13:50', 'Save'); assert.equal(await h.sum(), '4h'); assert.equal(await h.phone(), '4h')
  }),
  flow('wheel', W, async (h) => {
    await h.pick(h.L, 'Another time')
    // Closed, only the time is there. A click opens the wheel around it: same digits, no jump, no second copy of the time.
    { const w = h.L.locator('.wheel'), tall = async () => (await w.boundingBox()).height; assert.ok(await tall() < 95, 'only the time shows'); await h.shot('0-closed')
      // The animation is stepped by hand, so the result does not depend on how busy the computer is.
      const log = await h.p.evaluate(async () => { const box = document.querySelector('.laptop .wheel'), on = box.querySelector('.on'), at = () => [box.offsetHeight, on.getBoundingClientRect().top, on.isConnected], out = [at()]
        box.querySelector('.wheel-open').click(); await new Promise((f) => requestAnimationFrame(f)); const moves = box.getAnimations({ subtree: true }); moves.forEach((a) => a.pause()); for (let t = 0; t <= 400; t += 16) { moves.forEach((a) => (a.currentTime = t)); out.push(at()) } moves.forEach((a) => a.finish()); return out })
      const hs = log.map((x) => x[0]); assert.ok(log.every((x) => x[2]), 'the digits are never replaced'); assert.ok(new Set(hs).size > 12 && hs.at(-1) > 200, `it opens gradually: ${hs}`)
      assert.ok(Math.max(...log.map((x, i) => (i ? Math.abs(x[1] - log[i - 1][1]) : 0))) < 15, 'the digits do not jump'); assert.ok(!/\d\d:\d\d/.test(await w.locator('p').innerText()), 'the time shows once'); await h.shot('0-open')
      await h.L.locator('.question h2').click(); await h.p.waitForTimeout(600); assert.ok(await tall() < 95, 'a click outside closes it'); await w.getByRole('button', { name: /Change time/ }).click(); await h.p.waitForTimeout(500) }
    const hour = h.L.getByRole('spinbutton', { name: 'Ended at, hour' }), minute = h.L.getByRole('spinbutton', { name: 'Ended at, minute' }), reads = async (t) => { await h.p.waitForTimeout(500); assert.equal(`${(await h.L.locator('.wheel-rows .on').allTextContents()).join(':').replace(/(.*)\+1 day(.*)/, '$1$2 next day')} · ${await h.L.locator('.wheel p b').innerText()}`, t) }
    await reads('17:00 · 30m'); assert.ok(!/12|15/.test(await hour.innerText()), 'impossible hours are not offered')
    await hour.hover(); await h.p.mouse.wheel(0, 100); await reads('18:00 · 1h 30m'); await minute.hover(); await h.p.mouse.wheel(0, 100); await reads('18:05 · 1h 35m')
    const b = await hour.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, row = b.height / 5
    await h.p.mouse.move(x, y); await h.p.mouse.down(); await h.p.mouse.move(x, y - row * 2, { steps: 8 }); await h.p.mouse.up(); await reads('20:05 · 3h 35m'); await h.shot('1')
    await h.p.mouse.click(x, y - row); await reads('19:05 · 2h 35m'); await hour.focus(); await h.p.keyboard.press('Home'); await reads('16:31 · 1m'); await h.p.keyboard.press('End'); await reads('09:12 next day · 16h 42m')
    for (const [t, r] of [['2347', '23:47 · 7h 17m'], ['0305', '03:05 next day · 10h 35m'], ['1733', '17:33 · 1h 3m']]) { await hour.focus(); await h.p.keyboard.type(t); await reads(r) }
    // Typing: the closed time takes digits too, one digit is enough when nothing can follow it, and a wrong time says what is allowed.
    await h.L.locator('.question h2').click(); const shut = h.L.locator('.wheel-open'); await shut.waitFor(); await shut.focus(); await h.p.keyboard.type('1'); assert.equal(await h.L.locator('.wheel-rows .on').first().textContent(), '1_'); await h.p.keyboard.type('745', { delay: 40 }); await reads('17:45 · 1h 15m')
    await h.p.keyboard.press('Backspace'); await h.p.keyboard.type('12'); await h.L.locator('.wheel').getByText('16:31 to 09:12 next day only.').waitFor(); await h.shot('1b-bad'); await reads('17:45 · 1h 15m')
    await h.p.keyboard.type('3', { delay: 40 }); await reads('03:45 next day · 11h 15m'); assert.equal(await h.L.locator('.wheel-bad').count(), 0); assert.ok(await minute.evaluate((e) => e === document.activeElement), 'one digit was enough')
    // The middle row holds a real number field, so a phone shows its keypad.
    await h.L.locator('.wheel-list').first().click(); assert.equal(await h.p.evaluate(() => document.activeElement.inputMode), 'numeric'); await h.p.keyboard.type('1820', { delay: 40 }); await reads('18:20 · 1h 50m'); await h.shot('1c-typed')
    await h.time(h.L, 'Ended at', '1650'); await reads('16:50 · 20m'); await h.p.keyboard.press('Enter'); assert.equal(await h.sum(), '2h 10m')
    await h.pick(h.P, 'Worked part of it'); await h.P.getByRole('button', { name: /^To, .*Change time/ }).click(); await h.p.waitForTimeout(1000); { const [x, y] = [await h.P.locator('.ios-pop').boundingBox(), await h.P.boundingBox()]; assert.ok(x.y > y.y + 59 && x.y + x.height <= y.y + y.height && x.x > y.x && x.x + x.width < y.x + y.width, 'the wheel floats inside the screen') } await h.shot('2-phone')
  }),
  ...['overlap', 'gap', 'timer', 'all'].map((k) => flow('merged-' + k, W, async (h) => {
    // The same answer on two devices, one of them offline: one record, nothing to ask.
    await h.open(k, 'merged'); assert.ok(await h.L.locator('.offline-note').getByText('Another device is offline').isVisible()); await h.settle(); await h.p.waitForTimeout(500); { const [x, y] = [await h.L.locator('.offline-note').boundingBox(), await h.L.locator('.checked .scene').boundingBox()]; assert.ok(x.y > y.y + y.height + 5 && Math.abs(x.width - y.width) < 2, 'a card of its own, below the result') } await h.shot('1-offline')
    const count = k === 'all' ? 3 : 1, title = `${count} ${count === 1 ? 'change' : 'changes'} merged`; await h.L.locator('.toast').getByText(title).waitFor({ timeout: 9000 }); assert.equal(await h.L.locator('.offline-note').count(), 0); assert.equal(await h.L.getByText('Sync conflict').count(), 0); assert.equal(await h.phone(), '4h'); assert.match(await h.L.locator('.checked .big').innerText(), /^4h/); await h.shot('2-merged')
    // A click on the message opens what changed, from before to after, on each screen.
    for (const [s, name] of [[h.L.locator('.toast'), 'laptop'], [h.P, 'phone']]) { const b = s.getByRole('button', { name: new RegExp(title) }); assert.equal(await s.locator('.changes').count(), 0); await b.click(); await h.p.waitForTimeout(700); assert.equal(await s.locator('.changes li').count(), count, name); assert.ok(await s.locator('.changes').evaluate((e) => [...e.querySelectorAll('div > span, div > b')].every((x) => x.scrollWidth <= x.clientWidth)), name + ': nothing is cut') }
    if (k !== 'gap') assert.match(await h.L.locator('.changes').innerText(), k === 'overlap' ? /20m counted twice[^]*Switched at 14:10/ : /Running since 16:30[^]*Ended at 17:00/)
    await h.shot('3-summary')
  })),
  ...[['overlap', '13:50', '4h'], ['gap', 'Not worked', '2h'], ['timer', '16:50', '3h 50m'], ['all', null, null]].map(([k, theirs, sum]) => flow('conflict-' + k, W, async (h) => {
    // Different answers: named, in an alert colour, and out of the total until the person chooses.
    await h.open(k, 'conflict'); const d = h.L.getByRole('dialog', { name: 'Sync conflict' }); await d.getByRole('heading', { name: 'Sync conflict' }).waitFor({ timeout: 9000 }); await h.p.waitForTimeout(1300); await h.fixOnPhone(); assert.equal(await h.P.locator('.conflict-alert').count(), 1); assert.equal(await h.P.locator('.notice').count(), 0, 'one message at a time'); assert.match((await h.P.locator('.choice').allInnerTexts()).join('|'), /^This device · 08:40 · Offline[^|]*\|Another device · 09:05/); assert.equal(await h.P.locator('.answer-bar').count(), 2, 'both answers can be compared'); await h.shot('1-conflict')
    assert.deepEqual((await h.L.locator('.tl-head > span').allInnerTexts()).filter(Boolean), ['Another device', 'This device'], 'the timeline compares the two answers'); { const s = h.L.getByRole('button', { name: 'Select: Another device' }); await s.click(); assert.equal(await s.getAttribute('aria-pressed'), 'true'); assert.equal(await h.L.locator('.choice[data-checked]').count(), 1, 'the list follows the timeline'); assert.match(await h.L.locator('.choice[data-checked]').innerText(), /^Another device/); { const w = await h.L.locator('.side').boundingBox(); assert.ok(w.width < 260, `the sidebar keeps its width: ${w.width}`) } await h.shot('1b-side') }
    if (k === 'all') { for (const x of ['13:50', 'Not worked', '16:50']) { await h.p.locator('.laptop .choice', { hasText: x }).first().click(); await d.getByRole('button', { name: 'Save', exact: true }).click(); await h.settle() } assert.match(await h.L.locator('.checked .big').innerText(), /^1h 50m/); await h.shot('2-done'); return }
    await h.pick(h.P, theirs, 'Save'); assert.match(await h.L.locator('.checked .big').innerText(), new RegExp('^' + sum)); assert.ok(await h.L.getByText('Conflict resolved on another device').isVisible()); assert.equal(await h.L.getByText('Sync conflict').count(), 0); await h.shot('2-done')
  })),
  flow('home', W, async (h) => {
    // The alerts come first and each button opens its own question. Both days are listed in the order of the day.
    await h.P.getByRole('button', { name: 'Close and finish later' }).click(); const inv = h.P.locator('.invite'); await inv.waitFor(); await inv.getByRole('button', { name: 'Dismiss' }).click(); await h.shot('1')
    assert.equal(await h.P.locator('.ph-scroll > *').first().getAttribute('aria-label'), 'Alerts'); for (const n of ['Entries', 'Planned today']) { const t = (await h.P.getByRole('list', { name: n }).locator('small').allInnerTexts()).map((x) => x.match(/\d\d:\d\d/)[0]); assert.ok(t.length > 1); assert.deepEqual(t, [...t].sort(), n) }
    await h.P.getByRole('button', { name: 'Check: Planned time not recorded' }).click(); await h.P.locator('.choice', { hasText: 'Not worked' }).waitFor(); await h.P.getByRole('button', { name: 'Close and finish later' }).click(); await h.P.getByRole('button', { name: 'End timer' }).click(); await h.pick(h.P, '17:00', 'Save'); await h.P.getByRole('button', { name: 'Close and finish later' }).click(); assert.equal(await h.P.locator('.ph-alerts li').count(), 2)
    { const b = await h.P.boundingBox(), i = await h.P.locator('.ph-status i').boundingBox(); assert.deepEqual([b.width, b.height, i.width, i.height, i.y - b.y].map(Math.round), [393, 852, 126, 37, 11]) }
  }),
  flow('free', W, async (h) => {
    // Nothing stops an edge but another entry. Not worked is blank, and any entry can be deleted.
    await h.pick(h.L, '14:10', 'Save'); await h.pick(h.L, 'Not worked', 'Save'); assert.equal(await h.L.locator('.tl .hole:not(.gone)').count(), 0, 'not worked draws nothing')
    { const s = h.L.getByRole('slider', { name: 'Start of Client call' }); for (let i = 0; i < 4; i++) await s.press('PageUp'); await h.shot('1-start'); await h.pick(h.L, 'Ended at 17:00', 'Save'); assert.match(await h.L.locator('.checked .big').innerText(), /^3h/); assert.equal(await h.phone(), '3h') }
    await h.L.locator('.checked').getByRole('button', { name: 'Close' }).click(); await h.L.locator('.invite').waitFor(); await h.L.locator('.invite').getByRole('button', { name: 'Dismiss' }).click(); await h.settle(); await h.shot('2-week')
    await h.L.getByRole('button', { name: 'Open: Client call' }).click(); const d = h.L.getByRole('dialog', { name: 'Time entry' }); await h.time(h.L, 'From', '1430'); await h.shot('3-from'); await d.getByRole('button', { name: 'Save' }).click(); assert.match(await h.L.locator('[data-head=yesterday]').innerText(), /4h/)
    for (const n of ['Homepage layout', 'Homepage copy', 'Client call']) { await h.L.getByRole('button', { name: 'Open: ' + n }).click(); await d.getByRole('button', { name: 'Delete' }).click(); await h.L.getByRole('button', { name: 'Open: ' + n }).waitFor({ state: 'detached' }) }
    await h.shot('4-deleted'); await h.L.getByRole('button', { name: 'Undo' }).click(); await h.L.getByRole('button', { name: 'Open: Client call' }).waitFor()
  }),
  flow('why', W, async (h) => {
    // The icons on the calendar say why they are there.
    await h.L.getByRole('button', { name: 'Skip' }).click(); await h.L.locator('.wk .pin.overlap i').hover(); await h.p.getByRole('tooltip').getByText('20m counted twice').waitFor(); await h.p.mouse.move(5, 5); await h.p.getByRole('tooltip').waitFor({ state: 'detached' }); await h.L.locator('.wk .pin.tip i').hover(); await h.p.getByRole('tooltip').getByText('2 tasks planned in one block').waitFor(); await h.shot('1')
    { const [i, s] = [await h.L.locator('.wk .pin.tip i').boundingBox(), await h.L.locator('[data-head=yesterday] small svg').boundingBox()]; assert.ok(i.width < 30 && Math.abs(i.width - i.height) < 1 && s.width < 20, 'the icons keep their size') }
    assert.ok(await h.L.locator('.app > .side, .side').first().evaluate((e) => e.getBoundingClientRect().height > 400), 'the sidebar is in its place')
  }),
  flow('notes', W, async (h) => {
    // Notes only show next to a single device, level with what is on it. The bar turns them off.
    const n = h.p.locator('.note'), has = (t) => n.filter({ has: h.p.getByRole('heading', { name: t, exact: true }) }), tab = (t) => h.p.locator('.tabs').getByText(t, { exact: true }).click()
    const clear = async (d) => { const f = await h.p.locator(d).boundingBox(), l = []; await h.p.waitForTimeout(700); for (const x of await n.all()) l.push(await x.boundingBox()); for (const [i, a] of l.entries()) { assert.ok(a.x >= f.x + f.width || a.x + a.width <= f.x, 'outside the device'); assert.ok(a.x >= 0 && a.x + a.width <= W); for (const b of l.slice(i + 1)) assert.ok(a.x !== b.x || a.y + a.height <= b.y || b.y + b.height <= a.y, 'one over another') } }
    assert.equal(await n.count(), 0, 'none with both devices'); await tab('Laptop'); await has('Overlapping entries').waitFor(); await has('Timeline adjustment').waitFor(); await clear('.laptop'); await h.shot('1-laptop')
    assert.equal(await n.getByRole('button').count(), 0, 'nothing to review');
    await h.L.locator('.choice').nth(1).click(); await has('Total before saving').waitFor()
    await h.p.reload(); await tab('Phone'); await h.go(); await has('System notification').waitFor(); await h.P.locator('.lock-card').click(); await has('Daily reminder').waitFor(); await h.P.locator('.hello').click(); await has('One question at a time').waitFor(); await clear('.phone'); await h.shot('2-phone')
    await h.p.getByRole('switch', { name: 'Notes' }).click({ force: true }); assert.equal(await n.count(), 0); await h.p.getByRole('button', { name: /^Situation/ }).click(); await h.p.waitForTimeout(400); assert.equal(await h.p.getByRole('menuitem').count(), 12); await h.shot('5-situations')
  }),
  flow('neither', W, async (h) => {
    await h.open('timer', 'conflict'); await h.L.getByRole('button', { name: 'Neither is correct' }).click({ timeout: 9000 })
    await h.pick(h.L, 'Another time'); await h.time(h.L, 'Ended at', '1655'); await h.L.getByRole('button', { name: 'Save' }).click(); assert.match(await h.L.locator('.checked .big').innerText(), /^3h 55m/); assert.equal(await h.phone(), '3h 55m')
  }),
  flow('keyboard', W, async (h) => {
    await h.L.locator('.tl .pin.timer button').focus(); await h.p.keyboard.press('Enter'); await h.L.getByRole('heading', { name: /^Timer/ }).waitFor(); await h.L.getByRole('radio').nth(1).focus(); await h.p.keyboard.press('Space')
    for (let i = 0; i < 6 && !(await h.p.evaluate(() => document.activeElement?.textContent === 'Save')); i++) await h.p.keyboard.press('Tab')
    await h.p.keyboard.press('Enter'); assert.equal(await h.sum(), '2h 20m'); await h.p.keyboard.press('Escape'); await h.L.getByRole('dialog', { name: 'Check yesterday' }).waitFor({ state: 'detached', timeout: 1000 })
  }),
  ...[1440, 1000, 390].map((w) => flow(`w${w}`, w, async (h) => { await h.shot('1'); await main(h); assert.equal(await h.sum(), '4h'); await h.shot('2'); await h.p.locator('.tabs').getByText('Phone', { exact: true }).click(); await h.shot('3') })),
])
await b.close(); console.log(results.join('\n'))
