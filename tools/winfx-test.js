// The won-hand light (Mike, 2026-12-12: "Create a feel good animation when player wins", then "The animation should be
// less than one second"). For each version (a, b, c, d), on a win and a blackjack, with motion and with the iPhone's
// Reduce Motion, plays the real hand from the preview link (?winfx=..&deal=..) and times the light from the moment it
// starts to the moment the last of it is gone: it must be under 1 second. Also times a five-card hand (the longest
// ripple), checks the light is off and play goes on afterwards, and that without the link nothing is rigged or shown.
// Usage: node tools/winfx-test.js
const { chromium } = require('playwright');
const HOOK = "window.__fx = { get R(){ return R; }, startWinFx, render };\n";
const url = require('./page')('winfx-page.html', { hook: HOOK, rules: { fence: false, warn: false }, autoClose: true });
// in the page: from the first frame the light is on, the last frame any of its animations is still running
const WATCH = () => new Promise(res => {
  let t0 = null, last = null, cleared = null;
  const live = () => document.getAnimations().some(a => {
    if (!a.animationName || !a.animationName.startsWith('wfx')) return false;
    const c = a.effect.getComputedTiming(); return c.localTime >= c.delay && c.localTime < c.delay + c.activeDuration; });
  const tick = () => {
    const now = performance.now(), on = !!document.querySelector('#hands .hand.wfx');
    if (t0 === null && on) t0 = now;
    if (t0 !== null){ if (live()) last = now; if (!on && cleared === null) cleared = now - t0; }
    if (t0 !== null && now - t0 > 2000) return res({ ms: last === null ? null : Math.round(last - t0), cleared: cleared === null ? null : Math.round(cleared) });
    if (t0 === null && performance.now() > window.__fxGiveUp) return res({ ms: null, cleared: null, never: true });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
(async () => {
  const b = await chromium.launch(); const fails = [], out = [];
  const open = async (q, mode) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: mode === 'still' ? 'reduce' : 'no-preference' });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url + q); await p.waitForTimeout(1500);
    await p.click('#bankStart').catch(() => {}); await p.waitForTimeout(400);
    await p.evaluate(() => { document.querySelectorAll('.sheet').forEach(s => s.hidden = true); });
    return { ctx, p, errs };
  };
  for (const v of ['a', 'b', 'c', 'd']) for (const deal of ['win', 'bj']) for (const mode of ['motion', 'still']) {
    const { ctx, p, errs } = await open(`?winfx=${v}&deal=${deal}`, mode);
    await p.click('.chip.c25'); await p.click('#actions button:has-text("Deal")');
    await p.evaluate('window.__fxGiveUp = performance.now() + 25000; window.__fxRun = (' + WATCH.toString() + ')(); 0');
    if (deal === 'win') { await p.waitForSelector('#actions button:text-is("Stand"):not([disabled])', { timeout: 8000 }); await p.click('#actions button:text-is("Stand")'); }
    const r = await p.evaluate(() => window.__fxRun);
    const cards = await p.$$eval('#hands .card', cs => cs.map(c => c.getAttribute('aria-label')).join(', '));
    // the five-card ripple, the longest there is: the same won hand redrawn with five cards
    await p.waitForTimeout(1500);
    const r5 = await p.evaluate('window.__fxGiveUp = performance.now() + 3000; (() => { const w = (' + WATCH.toString() + ')(); const h = __fx.R.hands[0]; for (let k = 0; k < 3; k++) h.cards.push({ c: 1 + k, id: 900 + k }); __fx.startWinFx(); __fx.render(); return w; })()');
    await p.waitForTimeout(300);
    const after = await p.evaluate(() => ({ fx: !!document.querySelector('.wfx'), light: !!(document.getElementById('winLight') && !document.getElementById('winLight').hidden),
      bet: [...document.querySelectorAll('#actions button')].some(x => /Rebet|Deal/.test(x.textContent)) }));
    const row = { v, deal, mode, ms: r.ms, cleared: r.cleared, fiveCards: r5.ms, fiveCleared: r5.cleared, cards, after, errs };
    out.push(row);
    const ok = r.ms !== null && r.ms < 1000 && r.cleared !== null && r.cleared < 1000 && r5.ms !== null && r5.ms < 1000 && r5.cleared < 1000
      && !after.fx && !after.light && after.bet && !errs.length && (deal === 'bj' ? /^A of spades, K of hearts/.test(cards) : /^K of spades, Q of hearts/.test(cards));
    if (!ok) fails.push(v + '-' + deal + '-' + mode);
    console.log(`${v} ${deal.padEnd(3)} ${mode.padEnd(6)} light ${r.ms} ms (off at ${r.cleared}), five cards ${r5.ms} ms (off at ${r5.cleared})${ok ? '' : '  FAIL ' + JSON.stringify(row)}`);
    await ctx.close();
  }
  // without the link: no chooser, and the deals are not the rigged ones
  { const { ctx, p } = await open('', 'motion'); const hands = [];
    for (let k = 0; k < 3; k++) {
      await p.click('.chip.c25').catch(() => {}); await p.click('#actions button:has-text("Deal")').catch(() => {}); await p.waitForTimeout(2500);
      hands.push(await p.$$eval('#hands .card', cs => cs.slice(0, 2).map(c => c.getAttribute('aria-label')).join(', ')));
      for (let i = 0; i < 30 && await p.evaluate(() => !!__fx.R && __fx.R.phase !== 'done'); i++) { for (const l of ['Stand', 'No insurance', 'No thanks']) await p.click(`#actions button:text-is("${l}")`, { timeout: 200 }).catch(() => {}); await p.waitForTimeout(200); }
      await p.waitForTimeout(2500);
    }
    const chooser = !!(await p.$('#fxPick'));
    const rigged = hands.filter(h => /^(K of spades, Q of hearts|A of spades, K of hearts)$/.test(h)).length;
    console.log('no link: chooser ' + chooser + ', hands ' + JSON.stringify(hands));
    if (chooser || rigged === hands.length) fails.push('noLink');
    await ctx.close(); }
  const worst = Math.max(...out.map(r => Math.max(r.ms, r.fiveCards)));
  console.log('longest: ' + worst + ' ms');
  require('fs').unlinkSync(__dirname + '/winfx-page.html');
  await b.close();
  if (fails.length) { console.log('FAILED: ' + fails.join(' ')); process.exit(1); }
  console.log('all passed');
})();
