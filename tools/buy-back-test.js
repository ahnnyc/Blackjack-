// Buying back what the casino kept (Mike, 2026-12-28: "When I pay back the marker, shouldn't I be able to borrow against the
// house for full value again?", then "Yes, build the buy-back and put it live"). Plays it through the real screens:
//  - the house choices say what the casino keeps and that you can buy it back, and what they say is what happens;
//  - nothing to buy in a new game; while you owe the casino, only a line saying what it kept and to pay the marker off first;
//  - your house bought back whole: costs what was kept, backs the full $300,000 again, and the rank's limit is unchanged;
//  - part of it, by typing an amount: your house first, then your savings, then your parents' house, never more than your chips;
//  - buying a little of your own back while your parents' house carries your credit never lowers what you can borrow;
//  - it is saved, listed in the record, not counted as lost at the end, and gone from a new game.
// Usage: node tools/buy-back-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const HOOK = "window.__bj = { get S(){ return S; }, giveRankLine, hideSheets, render, openCashier, brokeAfterHand, pumpSheets, applyMotion, cardLimit, cardRoom, folksPart, lostNow, newGame, markerCollect, get queue(){ return sheetQueue; } };\n";
const url = require('./test-page')('buyback-page.html', HOOK, s => s.replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;"));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const calm = () => p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.stay = false; });
  const rank = (r, o) => p.evaluate(([r, o]) => { const S = __bj.S; __bj.queue.length = 0; __bj.hideSheets(); S.playPres = [0, 1000, 5000, 10000, 25000, 250000][r]; S.gifted = r; S.line = null; S.card = 0; __bj.giveRankLine(r); __bj.queue.length = 0;
    Object.assign(S, { savings: 5000, home: 300000, folks: null, pmLine: false, folksLost: false, twin: undefined, mix: false, mStop: false, dead: null, stash: [], recent: [], lastBet: 0, prevBet: 0 }, o); __bj.hideSheets(); __bj.render(); }, [r, o]);
  const st = () => p.evaluate(() => { const S = __bj.S; return { chips: S.bankroll, card: S.card, sav: S.savings, home: S.home, folks: S.folks, room: __bj.cardRoom(), dead: !!S.dead }; });
  const open = async () => { await p.evaluate(() => { __bj.queue.length = 0; __bj.hideSheets(); __bj.openCashier('cardH'); }); await p.waitForTimeout(300); };
  const broke = async () => { await p.evaluate(() => { __bj.queue.length = 0; __bj.hideSheets(); __bj.S.bankroll = 0; __bj.render(); __bj.brokeAfterHand(); __bj.pumpSheets(0); }); await p.waitForTimeout(500); return p.$$eval('#fenceBtns button', x => x.map(y => y.textContent)); };
  const type = async (id, v) => { await p.fill(id, String(v)); await p.dispatchEvent(id, 'input'); };
  await calm();
  await rank(4, { bankroll: 50000 }); await open();
  ok(!(await p.isVisible('#buyBox')), 'nothing lost: no Buy back');

  // Mike's case, a Shark: borrow $100,000, lose it, tap the house, win, pay the marker, buy the house back
  await rank(4, { bankroll: 0, card: 100000 }); let t = await broke();
  ok(t.some(x => /^Borrow against your house \$205,000 left\. Up to \$100,000 now\. The casino keeps \$5,000 of your savings and \$95,000 of your house\. You can buy it back\.$/.test(x)), 'the button says what the casino keeps: ' + t.join(' | '));
  for (const [w, h] of [[390, 844], [375, 667], [320, 568]]){
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
    const f = await p.evaluate(() => { const pn = document.querySelector('#fenceSheet .panel'); return [...document.querySelectorAll('#fenceBtns button')].map(x => { x.scrollIntoView({ block: 'center' }); const r = x.getBoundingClientRect(); return x.scrollWidth <= x.clientWidth + 1 && x.scrollHeight <= x.clientHeight + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; }); });
    ok(f.every(Boolean), w + 'x' + h + ': every button holds its words and can be reached');
  }
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200);
  if (shots) await p.screenshot({ path: shots + '/choices.png' });
  await p.click('#fenceBtns button[data-k="own"]'); await p.waitForTimeout(400);
  let s = await st(); ok(s.sav === 0 && s.home === 205000, 'and that is what it keeps (' + JSON.stringify(s) + ')');
  await type('#cardInput', 100000); await p.click('#cardBorrow'); await p.waitForTimeout(400);
  await p.evaluate(() => { __bj.S.bankroll = 260000; __bj.render(); }); await open();
  ok(await p.isVisible('#buyNote') && !(await p.isVisible('#buyOpts')) && !(await p.isVisible('#buyGo')) && /kept \$95,000 of your house and \$5,000 of your savings\. Pay off your marker/.test(await p.innerText('#buyNote')), 'owing the casino: pay the marker first: ' + await p.innerText('#buyNote'));
  await p.click('#cardPayOpts button:has-text("Pay it all")'); await p.waitForTimeout(400);
  await open(); s = await st(); ok(s.card === 0 && s.chips === 160000 && s.home === 205000, 'marker paid (' + JSON.stringify(s) + ')');
  await p.locator('#buyBox').scrollIntoViewIfNeeded();
  if (shots) await p.screenshot({ path: shots + '/buy.png' });
  await p.click('#buyOpts button[data-k="home"]'); await p.waitForTimeout(400);
  s = await st(); ok(s.home === 300000 && s.sav === 0 && s.chips === 65000 && s.room === 100000, 'house bought back for $95,000, still up to $100,000 at a time (' + JSON.stringify(s) + ')');
  ok(/Your house: \$95,000 bought back\. All yours again\./.test(await p.innerText('#fenceText')), 'and it says so: ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / '));
  if (shots) await p.screenshot({ path: shots + '/bought.png' });
  await open(); ok(await p.$$eval('#buyOpts button', x => x.map(y => y.dataset.k).join()) === 'savings' && /\$300,000/.test(await p.innerText('#cardSum')), 'the Credit screen shows the whole house again; only the savings left to buy');
  await p.click('#buyOpts button[data-k="savings"]'); await p.waitForTimeout(300); await open();
  ok(!(await p.isVisible('#buyBox')) && (await st()).chips === 60000, 'savings back too: Buy back is gone');
  ok(await p.evaluate(() => { const l = __bj.lostNow(null, false); return l.house === 0 && l.savings === 0; }), 'nothing counts as lost at the end');
  ok(await p.evaluate(() => __bj.S.cash.filter(c => c.k === 'buyback').map(c => c.item + ' ' + c.a).join()) === 'your house -95000,your savings -5000', 'both are in the record');

  // part of it, by amount
  await rank(4, { bankroll: 40000, savings: 0, home: 270000 }); await open();
  await type('#buyIn', 32000);
  ok(await p.innerText('#buyWhat') === 'Buys $30,000 of your house and $2,000 of your savings.' && await p.innerText('#buyGo') === 'Buy back $32,000', 'says what the amount buys: ' + await p.innerText('#buyWhat'));
  await p.click('#buyGo'); await p.waitForTimeout(300); s = await st();
  ok(s.home === 300000 && s.sav === 2000 && s.chips === 8000, 'house first, then savings (' + JSON.stringify(s) + ')');
  await rank(4, { bankroll: 1000, home: 200000 }); await open();
  ok(await p.isDisabled('#buyOpts button[data-k="home"]') && await p.isDisabled('#buyGo'), 'short of the whole: that button can’t be used');
  await type('#buyIn', 999999); await p.click('#buyGo'); await p.waitForTimeout(300); s = await st();
  ok(s.home === 201000 && s.chips === 0, 'never more than your chips (' + JSON.stringify(s) + ')');
  await rank(4, { bankroll: 1000, home: 200000 }); await open(); await type('#buyIn', -500);
  ok(await p.isDisabled('#buyGo'), 'a negative amount buys nothing');

  // your parents' house too; and your credit never drops for buying your own back
  await rank(4, { bankroll: 200000, savings: 0, home: 0, folks: 200000, twin: false }); s = await st();
  ok(s.room === 100000, 'parents’ house carrying your credit: $100,000'); await open();
  ok(await p.$$eval('#buyOpts button', x => x.map(y => y.dataset.k).join()) === 'home,savings,folks', 'house, savings and parents’ house can all be bought back');
  if (shots){ await p.locator('#buyBox').scrollIntoViewIfNeeded(); await p.screenshot({ path: shots + '/buy-all-three.png' }); }
  await type('#buyIn', 10000); await p.click('#buyGo'); await p.waitForTimeout(300); s = await st();
  ok(s.home === 10000 && s.room === 100000, '$10,000 of your house back: still $100,000 to borrow (' + JSON.stringify(s) + ')');
  await p.evaluate(() => { __bj.S.card = 100000; }); ok(await p.evaluate(() => __bj.folksPart()) === 90000, 'borrowed: $10,000 on yours, $90,000 on your parents’');
  const c = await p.evaluate(() => { const S = __bj.S; S.bankroll = 0; S.mStop = true; __bj.markerCollect(5); return { home: S.home, folks: S.folks, card: S.card, dead: !!S.dead }; });
  ok(c.home === 0 && c.folks === 110000 && c.card === 0 && !c.dead, 'unpaid: each pays its own part (' + JSON.stringify(c) + ')');
  await rank(4, { bankroll: 200000, savings: 0, home: 0, folks: 200000, twin: false }); await open();
  await p.click('#buyOpts button[data-k="folks"]'); await p.waitForTimeout(300); s = await st();
  ok(s.folks === 300000 && s.home === 0 && s.chips === 100000 && s.room === 100000, 'parents’ house bought back whole (' + JSON.stringify(s) + ')');
  await open(); await type('#buyIn', 100000); await p.click('#buyGo'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => { const S = __bj.S; S.card = 100000; return S.home === 100000 && !S.mix && __bj.folksPart() === 0; }), 'once your own covers the limit, your parents’ house is out of it');

  // a Whale: the limit is what you own, so buying back raises it
  await rank(5, { bankroll: 300000, savings: 5000, home: 100000 }); s = await st(); await open();
  await p.click('#buyOpts button[data-k="home"]'); await p.waitForTimeout(300); const w = await st();
  ok(s.room === 105000 && w.room === 305000 && /up to \$305,000, up from \$105,000/.test(await p.innerText('#fenceText')), 'Whale: $105,000 to borrow becomes $305,000 again');

  // saved, and gone from a new game
  await rank(4, { bankroll: 50000, home: 250000 }); await open(); await type('#buyIn', 20000); await p.click('#buyGo'); await p.waitForTimeout(400);
  await p.reload(); await p.waitForTimeout(1500); s = await st(); ok(s.home === 270000 && s.chips === 30000, 'closed and reopened: the same (' + JSON.stringify(s) + ')');
  await p.evaluate(() => { __bj.hideSheets(); __bj.newGame(); }); await p.waitForTimeout(500); await open();
  ok(!(await p.isVisible('#buyBox')), 'a new game has nothing to buy back');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); fs.unlinkSync(__dirname + '/buyback-page.html');
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
