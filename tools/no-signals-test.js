// The thumb swipe is gone (Mike, 2026-12-21: "Remove the thumb swipe feature and the instructions that appear at the start of
// the game"). On a phone with a real touch screen, during your move: no "Play with one thumb" card shows, a tap on the felt
// does not hit, a sideways swipe does not stand, and the Hit and Stand buttons still work. Fails on the old game.
// Usage: node tools/no-signals-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, get busy(){ return busy; } };\n";
fs.writeFileSync(dir + '/nosig-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.__signalsIntro = true; });   // the old game showed its card to the checks only with this on
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const cdp = await ctx.newCDPSession(p);
  const drag = async (x0, y0, x1, y1) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8 }] }); await p.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await p.goto('file://' + dir + '/nosig-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => localStorage.removeItem('vw-signals-seen'));
  const deal = async () => {
    await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { dealerTalk: false, fence: false, stay: false, insurance: false, evenMoney: false });
      for (const k in S.settings.rules) if (/^warn/.test(k)) S.settings.rules[k] = false;
      S.shoe = [2, 9, 3, 6].concat(Array(300).fill(1)); S.pos = 0; S.shoeDecks = S.settings.decks; S.bet = 25; __bj.render(); });
    await p.click('#actions .betrow button:first-child'); await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'player', null, { timeout: 8000 });
  };
  const cards = () => p.evaluate(() => __bj.R.hands[__bj.R.active].cards.length);
  const spot = () => p.evaluate(() => { const t = document.getElementById('table').getBoundingClientRect(), y = document.getElementById('hands').getBoundingClientRect(); return { x: Math.round(t.right - 40), y: Math.round((y.top + y.bottom) / 2) }; });
  await deal(); await p.waitForTimeout(1200);
  ok(!(await p.evaluate(() => [...document.querySelectorAll('.sheet')].some(s => !s.hidden && /one thumb/i.test(s.textContent)))), 'no "Play with one thumb" card on the first move');
  ok(!(await p.evaluate(() => /one thumb|Swipe sideways/i.test(document.body.innerText))), 'nothing on screen mentions swiping');
  const c0 = await cards(); let s = await spot(); await p.touchscreen.tap(s.x, s.y); await p.waitForTimeout(600);
  ok(await cards() === c0 && await p.evaluate(() => __bj.R.phase === 'player'), 'a tap on the felt does not hit');
  s = await spot(); await drag(s.x - 120, s.y, s.x, s.y + 4); await p.waitForTimeout(600);
  ok(await p.evaluate(() => __bj.R && __bj.R.phase === 'player'), 'a sideways swipe does not stand');
  await p.click('#actions button:has-text("Hit")'); await p.waitForTimeout(900);
  ok(await cards() === c0 + 1, 'the Hit button still hits');
  await p.waitForFunction(() => !__bj.busy, null, { timeout: 5000 });
  await p.click('#actions button:has-text("Stand")'); await p.waitForTimeout(600);
  ok(await p.evaluate(() => !__bj.R || __bj.R.phase !== 'player'), 'the Stand button still stands');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); fs.unlinkSync(dir + '/nosig-page.html');
  console.log(fails ? fails + ' failed' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
