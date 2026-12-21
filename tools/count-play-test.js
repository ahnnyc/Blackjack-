// Playing by the count (Mike, 2026-12-02): with the Count panel open, the right play is basic strategy changed by the true
// count, read again after every card. Real hands from a stacked shoe (c % 13: 0 ace, 1 a 2, 3 a 4, 6 a 7, 9 a 10):
// (Since 2026-12-03 the panel shows only a bar, no tips; the count's plays are checked through the warning on a wrong tap.)
// 1) hard 12 against a 2 at a true count of +3: tapping Hit warns "Best move with this count: stand";
// 2) 12 against a 10, hit, draw a 4: the 4 lifts the count to 0, so the panel now says "Stand, not Hit" for the 16;
// 3) the same hands at a low count: no count play, and no warning on Hit;
// 4) the dealer's ace at +3: "take insurance", and No insurance warns; at 0, taking it warns as before.
// Usage: node tools/count-play-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render };\n";
fs.writeFileSync(dir + '/cp-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/cp-page.html'); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; S.settings.rules.dealerTalk = false; S.settings.rules.fence = false; S.settings.rules.stay = false; S.fenceLast = 1e9; });
  await p.waitForSelector('#countBox:not([hidden])');   // the count bar is on by default (no Count button since 2026-12-04)
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = { ok, got }; if (!ok) fails.push(n); };
  const panel = () => p.evaluate(() => { return { tc: document.getElementById('tcV').textContent, text: document.getElementById('countBox').innerText.replace(/[−+\s\d]/g, '') }; });
  const warn = () => p.evaluate(() => { const b = document.getElementById('dealerSay'), r = document.querySelector('#actions .btn.suggest');   // the dealer's advice and its ringed button (2026-12-11)
    const t = !b.hidden && r ? b.innerText.replace(/\n+/g, ' ') + ' [' + r.textContent + ']' : null; b.hidden = true; return t; });
  // a shoe: `pre` cards first (to set the count), then the hand p, d, p, d(hole), then sevens
  const deal = async (pre, hand) => {
    await p.evaluate(([pre, hand]) => { const S = __bj.S; __bj.hideSheets(); S.round = null; S.table = 0; S.settings.decks = 6; S.bankroll = 10000; S.bet = 25;
      S.shoe = pre.concat(hand, Array(312 - pre.length - hand.length).fill(6)); S.pos = pre.length; S.shoeDecks = 6; __bj.render(); }, [pre, hand]);
    await p.click('#actions button:has-text("Deal")');
    for (let i = 0; i < 100; i++){ const l = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent)); if (l.includes('Hit') || l.some(x => /Insur|insurance/.test(x))) break; await p.waitForTimeout(60); }
    await p.waitForTimeout(400);
  };
  const tapAct = async label => { await p.click(`#actions button:text-is("${label}")`); await p.waitForTimeout(700); };
  const twos = n => Array(n).fill(1), tens = n => Array(n).fill(9);
  // 1) 12 v 2 at +3
  await deal(twos(20), [9, 1, 1, 6]);
  const p1 = await panel();
  check('twelveVsTwoHigh', Number(p1.tc) >= 3 && !/stand|hit|insur|double|split|surrender/i.test(p1.text), p1);
  if (shots) await p.screenshot({ path: shots + '/count-play.png' });
  await tapAct('Hit'); const w1 = await warn();
  check('warnSaysCount', /Best move with this count: stand\. \[Stand\]/.test(w1 || ''), w1);
  if (w1){ await tapAct('Stand'); } await p.waitForTimeout(1800);   // close, then play what it advised (2026-12-10)
  // 2) 12 v 10, hit a 4: the count moves with the card
  await deal([], [9, 9, 1, 6, 3]);
  const before = await panel();
  await p.evaluate(() => { __bj.S.settings.rules.warn = false; });
  await tapAct('Hit'); await p.waitForTimeout(500);
  const after = await panel();
  await p.evaluate(() => { __bj.S.settings.rules.warn = true; });
  await tapAct('Hit'); const w2 = await warn();
  check('countMovesWithCard', Number(before.tc.replace('−', '-')) < 0 && after.tc === '0' && /Best move with this count: stand\./.test(w2 || ''), { before, after, w2 });
  if (w2){ await tapAct('Stand'); } await p.waitForTimeout(1800);
  // 3) 12 v 2 at a low count: plain basic strategy
  await deal(tens(10), [9, 1, 1, 6]);
  const p3 = await panel();
  await tapAct('Hit'); const w3 = await warn();
  check('lowCountBasic', !/stand|hit|insur|double|split|surrender/i.test(p3.text) && !w3, { p3, w3 });
  await p.waitForTimeout(1800);
  // 4) insurance by the count
  await deal(twos(20), [9, 0, 6, 9]);
  const p4 = await panel();
  check('insureHigh', !/stand|hit|insur|double|split|surrender/i.test(p4.text) && Number(p4.tc) >= 3, p4);
  await p.click('#actions button:text-is("No insurance")'); await p.waitForTimeout(600); const w4 = await warn();
  check('warnNoInsurance', /Best move with this count: take insurance\. \[Insure/.test(w4 || ''), w4);
  if (w4){ await p.click('#actions button:has-text("Insure")').catch(() => {}); }
  await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(2500);
  await deal([], [9, 0, 6, 9]);
  const p5 = await panel();
  await p.click('#actions button:has-text("Insure")'); await p.waitForTimeout(600); const w5 = await warn();
  check('lowCountInsuranceWarns', !/stand|hit|insur|double|split|surrender/i.test(p5.text) && /Best move: no insurance\. \[No insurance\]/.test(w5 || ''), { p5, w5 });
  out.errors = errs; if (errs.length) fails.push('errors');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  await b.close(); fs.unlinkSync(dir + '/cp-page.html'); process.exit(fails.length ? 1 : 0);
})();
