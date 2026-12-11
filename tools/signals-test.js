// One-handed play (Mike, 2026-12-09: "Build tap and swipe only"): during your move a tap on the felt hits and a sideways
// swipe stands. Checks on a phone with a real touch screen: the one-time explanation shows on the first move and never
// again; a tap hits and shows HIT; an up-and-down drag does nothing; a tap on the dealer's bubble only closes it; an
// "Are you sure?" question still comes first, with no HIT word; a sideways swipe stands and shows STAND.
// Usage: node tools/signals-test.js [folder for pictures]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, dealerSay, get busy(){ return busy; } };\n";
fs.writeFileSync(dir + '/sig-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const shots = process.argv[2];
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [w, h] of [[390, 844], [375, 667]]){
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { window.__signalsIntro = true; });
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const cdp = await ctx.newCDPSession(p);
    const drag = async (x0, y0, x1, y1) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
      for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8 }] }); await p.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await p.goto('file://' + dir + '/sig-page.html'); await p.waitForTimeout(1000);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    const deal = async () => {
      await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { dealerTalk: false, fence: false, stay: false, insurance: false, evenMoney: false });
        S.shoe = [2, 9, 3, 6].concat(Array(300).fill(1)); S.pos = 0; S.shoeDecks = S.settings.decks; S.bet = 20; __bj.render(); });
      await p.click('#actions button:has-text("Deal")'); await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'player', null, { timeout: 8000 });
    };
    const cards = () => p.evaluate(() => __bj.R.hands[__bj.R.active].cards.length);
    // an empty patch of felt: right of your cards, level with them
    const spot = () => p.evaluate(() => { const t = document.getElementById('table').getBoundingClientRect(), y = document.getElementById('hands').getBoundingClientRect(); return { x: Math.round(t.right - 40), y: Math.round((y.top + y.bottom) / 2) }; });
    await p.evaluate(() => localStorage.removeItem('vw-signals-seen'));
    await deal(); await p.waitForTimeout(900);
    ok(await p.isVisible('#signalSheet'), w + 'x' + h + ': explanation shows on the first move');
    if (shots) await p.screenshot({ path: shots + '/sig-intro-' + w + '.png' });
    const c0 = await cards(); let s = await spot(); await p.touchscreen.tap(s.x, s.y); await p.waitForTimeout(400);
    ok(await cards() === c0, 'a tap while the explanation is up does nothing');
    await p.click('#signalOk'); await p.waitForTimeout(300);
    ok(!(await p.isVisible('#signalSheet')) && await p.evaluate(() => localStorage.getItem('vw-signals-seen') === '1'), 'Got it closes it and remembers');
    s = await spot(); await p.touchscreen.tap(s.x, s.y); await p.waitForTimeout(150);
    ok(await cards() === c0 + 1, 'a tap on the felt hits (' + c0 + ' cards to ' + (await cards()) + ')');
    ok(await p.evaluate(() => { const f = document.getElementById('signal'); return !f.hidden && f.textContent === 'HIT' && getComputedStyle(f).opacity > 0.5; }), 'HIT shows on the felt');
    if (shots) await p.screenshot({ path: shots + '/sig-hit-' + w + '.png' });
    await p.waitForFunction(() => !__bj.busy, null, { timeout: 5000 }); await p.waitForTimeout(1200);
    const c1 = await cards(); s = await spot(); await drag(s.x, s.y - 60, s.x + 6, s.y + 60); await p.waitForTimeout(500);
    ok(await cards() === c1 && await p.evaluate(() => __bj.R.phase === 'player'), 'an up-and-down drag does nothing');
    await p.evaluate(() => __bj.dealerSay('Take your time.')); await p.waitForTimeout(500);
    const bub = await p.evaluate(() => { const r = document.getElementById('dealerSay').getBoundingClientRect(); return { x: Math.round((r.left + r.right) / 2), y: Math.round((r.top + r.bottom) / 2) }; });
    await p.touchscreen.tap(bub.x, bub.y); await p.waitForTimeout(400);
    ok(await cards() === c1, 'a tap on the dealer’s bubble does not hit');
    const lim = await p.evaluate(() => { const r = document.getElementById('limits').getBoundingClientRect(); return { x: Math.round((r.left + r.right) / 2), y: Math.round((r.top + r.bottom) / 2) }; });
    await p.touchscreen.tap(lim.x, lim.y); await p.waitForTimeout(400);
    ok(await cards() === c1 && await p.isVisible('#tablesSheet'), 'a tap on the Limits sign opens the tables, and does not hit');
    await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(300);
    // switch the warnings on and make the next tap a bad one (a hard 19)
    await p.evaluate(() => { const S = __bj.S, R = __bj.R; R.hands[R.active].cards.push({ c: 9, id: R.uid++ }); __bj.render(); for (const k in S.settings.rules) if (/^warn/.test(k)) S.settings.rules[k] = true; __bj.render(); });
    await p.waitForTimeout(300); const c2 = await cards(); s = await spot(); await p.touchscreen.tap(s.x, s.y); await p.waitForTimeout(1000);   // the advice waits for the pushed card to land
    const warned = await p.evaluate(() => !document.getElementById('dealerSay').hidden && /Best move/.test(document.getElementById('dealerSayT').textContent) && !!document.querySelector('#actions .btn.suggest'));
    ok(warned && await cards() === c2 && await p.evaluate(() => document.getElementById('signal').textContent === 'HIT' ? getComputedStyle(document.getElementById('signal')).opacity < 0.5 || document.getElementById('signal').hidden : true), 'a bad hit gets the dealer’s advice first, with no HIT word');
    if (shots && warned) await p.screenshot({ path: shots + '/sig-warn-' + w + '.png' });
    await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(800);
    s = await spot(); await drag(s.x - 20, s.y, Math.max(30, s.x - 230), s.y + 10); await p.waitForTimeout(150);
    ok(await p.evaluate(() => __bj.R.phase !== 'player'), 'a sideways swipe stands');
    ok(await p.evaluate(() => { const f = document.getElementById('signal'); return !f.hidden && f.textContent === 'STAND'; }), 'STAND shows on the felt');
    if (shots) await p.screenshot({ path: shots + '/sig-stand-' + w + '.png' });
    await p.waitForFunction(() => !__bj.busy && __bj.R.phase === 'done', null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(1500); await deal(); await p.waitForTimeout(1000);
    ok(!(await p.isVisible('#signalSheet')), 'the explanation does not come back on the next hand');
    await ctx.close();
  }
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); fs.unlinkSync(dir + '/sig-page.html');
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
