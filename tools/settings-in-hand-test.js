// Settings in the middle of a hand (Mike, 2026-12-23: "The slider for dealer comment frequency doesn't move"): with a hand being
// played, a finger drags the dealer's slider up and down and turns every switch on Settings over and back; the table rules stay
// locked, and the hand can still be finished with its bet and cards untouched. Usage: node tools/settings-in-hand-test.js [picture.png]
const { chromium } = require('playwright');
const url = require('./page')('settings-in-hand-page.html', { autoClose: true, rules: { fence: false }, hook: "window.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, hideSheets };" });
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const [w, h] of [[390, 797], [320, 568]]){
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage(), cd = await c.newCDPSession(p); p.on('pageerror', e => errs.push(e.message));
    await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(1000); if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    const act = re => p.evaluate(re => { const vis = e => !e.disabled && e.offsetParent && getComputedStyle(e).visibility !== 'hidden', a = [...document.querySelectorAll('#actions button')].filter(vis).find(x => new RegExp(re).test(x.textContent.trim())); if (a && !__bj.busy) a.click(); else if (!__bj.S.round && !__bj.busy){ const c = document.querySelector('.chip:not([disabled])'); if (c) c.click(); } }, re);
    const inHand = () => p.evaluate(() => !!__bj.S.round && !__bj.busy && __bj.R.phase === 'player');
    for (let i = 0; i < 120 && !(await inHand()); i++){ await act('^(Deal|Repeat last bet|Place your bet|Bet at least|No insurance|No thanks)'); await p.waitForTimeout(250); }
    const k = w + ' ', snap = () => p.evaluate(() => JSON.stringify([__bj.S.bankroll, __bj.R.hands.map(x => [x.bet, x.cards.map(c => c.c)]), __bj.R.dealer.map(c => c.c)])), before = await snap(); check(k + 'inAHand', await inHand(), await p.evaluate(() => [document.getElementById('actions').innerText, __bj.busy, __bj.R && __bj.R.phase].join(' | ')));
    await p.tap('#openMenu'); await p.tap('#openSettings');
    const drag = async (from, to) => { await p.evaluate(() => document.getElementById('sl-talk').scrollIntoView({ block: 'center' })); await p.waitForTimeout(150);
      const r = await p.locator('#sl-talk').boundingBox(), y = r.y + r.height / 2, x = f => r.x + 10 + (r.width - 20) * f, at = X => [{ x: X, y }];
      await cd.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(x(from)) }); for (let i = 1; i <= 10; i++){ await cd.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x(from + (to - from) * i / 10)) }); await p.waitForTimeout(16); }
      await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(200); return p.evaluate(() => [__bj.S.settings.rules.talk, document.getElementById('sv-talk').textContent]); };
    const up = await drag(0.5, 1), down = await drag(1, 0); check(k + 'sliderMoves', up[0] === 4 && up[1] === 'Every hand' && down[0] === 0 && down[1] === 'Off', [up, down]);
    if (process.argv[2] && w === 390) await p.screenshot({ path: process.argv[2] });
    const ids = await p.$$eval('#settingsList .sw', a => a.map(x => x.id)), bad = [], on = id => p.getAttribute('#' + id, 'aria-checked');
    for (const id of ids){ const a = await on(id); await p.tap('#' + id); const m = await on(id); await p.tap('#' + id); if (m === a || await on(id) !== a) bad.push(id); }
    check(k + 'everySwitchWorks', ids.length >= 5 && !bad.length, { ids, bad }); check(k + 'handUntouched', await snap() === before, '');
    await p.evaluate(() => { __bj.hideSheets(); document.getElementById('openMenu').click(); document.getElementById('openRules').click(); });
    check(k + 'rulesStillLocked', await p.$$eval('#ruleList .sw', a => a.length > 0 && a.every(x => x.disabled)), ''); await p.evaluate(() => __bj.hideSheets());
    for (let i = 0; i < 80 && await p.evaluate(() => !!__bj.S.round); i++){ await act('^(Stand|No insurance|No thanks)'); await p.waitForTimeout(200); } check(k + 'handFinishes', await p.evaluate(() => !__bj.S.round), '');
    await c.close(); }
  await b.close(); require('fs').rmSync(__dirname + '/settings-in-hand-page.html', { force: true }); check('noErrors', !errs.length, errs);
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
