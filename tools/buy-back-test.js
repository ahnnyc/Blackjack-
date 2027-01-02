// Buying back what the casino kept (Mike, 2026-12-28: "When I pay back the marker, shouldn't I be able to borrow against the
// house for full value again?", then "Yes, build the buy-back and put it live"). Plays it through the real screens:
//  - the house choices say what the casino keeps and that you can buy it back, and what they say is what happens;
//  - nothing to buy in a new game; while you owe the casino, only a line saying what it kept and to pay the marker off first;
//  - your house bought back whole: costs what was kept, backs the full $300,000 again, and the rank's limit is unchanged;
//  - your own house costs 20% more than what was kept, savings and your parents' house what was kept (Mike, 2027-01-02: "i can
//    buy it back later but at a premium. Say 20%"); a real default says so, and the house is won back from there;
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
  const shot = async n => { if (shots) await p.screenshot({ path: shots + '/' + n + '.png' }); };
  await calm();
  await rank(4, { bankroll: 50000 }); await open();
  ok(!(await p.isVisible('#buyBox')), 'nothing lost: no Buy back');

  // Mike's case, a Shark: borrow $100,000, lose it, tap the house, win, pay the marker, buy the house back
  await rank(4, { bankroll: 0, card: 100000 }); let t = await broke();
  ok(t.some(x => /^Borrow against your house \$205,000 left\. Up to \$100,000 now\. The casino keeps \$5,000 of your savings and \$95,000 of your house\. You can buy it back, your house for 20% more\.$/.test(x)), 'the button says what the casino keeps: ' + t.join(' | '));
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
  s = await st(); ok(s.home === 300000 && s.sav === 0 && s.chips === 46000 && s.room === 100000, 'the $95,000 of your house bought back for $114,000, still up to $100,000 at a time (' + JSON.stringify(s) + ')');
  ok(/Your house: \$95,000 bought back for \$114,000\. All yours again\./.test(await p.innerText('#fenceText')), 'and it says so: ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / '));
  if (shots) await p.screenshot({ path: shots + '/bought.png' });
  await open(); ok(await p.$$eval('#buyOpts button', x => x.map(y => y.dataset.k).join()) === 'savings' && /\$300,000/.test(await p.innerText('#cardSum')), 'the Credit screen shows the whole house again; only the savings left to buy');
  await p.click('#buyOpts button[data-k="savings"]'); await p.waitForTimeout(300); await open();
  ok(!(await p.isVisible('#buyBox')) && (await st()).chips === 41000, 'savings back too: Buy back is gone');
  ok(await p.evaluate(() => { const l = __bj.lostNow(null, false); return l.house === 0 && l.savings === 0; }), 'nothing counts as lost at the end');
  ok(await p.evaluate(() => __bj.S.cash.filter(c => c.k === 'buyback').map(c => c.item + ' ' + c.a).join()) === 'your house -114000,your savings -5000', 'both are in the record');

  // a real default (Mike, 2027-01-02): a Whale's marker for everything bounces, the casino takes the house, and it's won back
  const collect = async o => { await rank(5, o); await p.evaluate(() => { const S = __bj.S; S.mStop = true; __bj.markerCollect(5); __bj.pumpSheets(0); }); await p.waitForTimeout(500); return (await p.innerText('#fenceText')).replace(/\n+/g, ' / '); };
  t = await collect({ bankroll: 0, card: 305000 }); s = await st();
  ok(s.home === 0 && s.card === 0 && !s.dead && /You can buy your house back on the Credit screen for \$360,000, 20% more than the casino took\./.test(t), 'default: the house is gone, and the message gives the price: ' + t);
  for (const [w, h] of [[320, 568], [375, 667], [390, 844]]){ await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
    ok(await p.evaluate(() => { const f = document.querySelector('#fenceText'); return f.scrollWidth <= f.clientWidth + 1 && parseFloat(getComputedStyle(f).fontSize) >= 16; }), w + ' wide: the message fits, 16px or more'); }
  await shot('default');
  await p.evaluate(() => { __bj.S.bankroll = 359999; }); await open(); await p.locator('#buyBox').scrollIntoViewIfNeeded();
  ok(await p.isDisabled('#buyOpts button[data-k="home"]') && /^Your house: \$360,000/.test(await p.innerText('#buyOpts button[data-k="home"]')), 'a dollar short of $360,000: not the whole house: ' + (await p.innerText('#buyOpts button[data-k="home"]')).replace(/\n+/g, ' / '));
  { const c = await p.evaluate(() => { const lum = v => { const a = v.slice(0, 3).map(x => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; }, rgb = t => t.match(/[\d.]+/g).map(Number);
      const bt = document.querySelector('#buyOpts button[data-k="home"]'), op = +getComputedStyle(bt).opacity, bg = rgb(getComputedStyle(document.querySelector('#cashSheet .panel, .sheet:not([hidden]) .panel')).backgroundColor), fg = rgb(getComputedStyle(bt.querySelector('span')).color).slice(0, 3).map((x, i) => x * op + bg[i] * (1 - op));
      const a = lum(fg), b = lum(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); });
    ok(c >= 4.5, 'its price can be read while it can’t be tapped: contrast ' + c.toFixed(1) + ' to 1'); }
  await type('#buyIn', 120000); await p.locator('#buyGo').scrollIntoViewIfNeeded();
  for (const w of [320, 375, 390]){ await p.setViewportSize({ width: w, height: 844 }); await p.waitForTimeout(250);
    ok(await p.evaluate(() => [...document.querySelectorAll('#buyBox button, #buyBox p')].filter(x => x.offsetParent).every(x => x.scrollWidth <= x.clientWidth + 1 && x.scrollHeight <= x.clientHeight + 2)), w + ' wide: Buy back holds its words'); }
  await p.locator('#buyGo').scrollIntoViewIfNeeded(); await shot('buy-part');
  await p.click('#buyGo'); await p.waitForTimeout(400); s = await st();
  ok(s.home === 100000 && s.chips === 239999, '$120,000 buys back $100,000 of it (' + JSON.stringify(s) + ')');
  await p.evaluate(() => { __bj.S.bankroll = 240000; }); await open(); await p.click('#buyOpts button[data-k="home"]'); await p.waitForTimeout(400); s = await st();
  ok(s.home === 300000 && s.chips === 0, 'and $240,000 the rest (' + JSON.stringify(s) + ')'); await shot('bought');
  t = await collect({ bankroll: 0, card: 400000 }); ok(/You still owe \$95,000.*Once that’s paid, you can buy your house back on the Credit screen for \$360,000/.test(t), 'still owing: only once that is paid: ' + t);
  await rank(4, { bankroll: 1000, home: 299983 }); await open(); await type('#buyIn', 1000); await p.click('#buyGo'); await p.waitForTimeout(300); s = await st();
  ok(s.home === 300000 && s.chips === 979.6, 'the last $17 costs $20.40, no more (' + JSON.stringify(s) + ')');
  await rank(4, { bankroll: 100, home: 299900 }); for (const v of [7, 50, 30, 20, 20]){ await open(); if (await p.isVisible('#buyGo')){ await type('#buyIn', v); if (await p.isEnabled('#buyGo')) await p.click('#buyGo'); await p.waitForTimeout(200); } }
  s = await st(); ok(s.chips >= 0 && Math.abs(s.home - 299983.33) < .03, 'odd amounts never buy more than was paid for (' + JSON.stringify(s) + ')');

  // Mike's own sequence (2027-01-02): house and savings lost, borrowed on his parents' house, won, paid it back, and couldn't
  // find Buy back. Credit now has a button near the top, in view as it opens, that goes straight to it.
  await rank(4, { bankroll: 0, savings: 0, home: 0 }); await broke(); await p.click('#fenceBtns button[data-k="folks"]'); await p.waitForTimeout(400);
  await type('#cardInput', 100000); await p.click('#cardBorrow'); await p.waitForTimeout(400);
  await p.evaluate(() => { __bj.queue.length = 0; __bj.hideSheets(); __bj.S.bankroll = 500000; __bj.render(); });
  await p.click('#openCredit'); await p.waitForTimeout(400);
  ok(!(await p.isVisible('#buyJump')), 'still owing on the parents’ house: no button yet');
  await p.click('#cardPayOpts button:has-text("Pay it all")'); await p.waitForTimeout(500);
  await p.evaluate(() => { __bj.queue.length = 0; __bj.hideSheets(); });
  for (const [w, h] of [[320, 568], [375, 667], [390, 844]]){ await p.setViewportSize({ width: w, height: h }); await p.evaluate(() => __bj.hideSheets()); await p.click('#openCredit'); await p.waitForTimeout(300);
    const v = await p.evaluate(() => { const x = document.querySelector('#buyJump'), r = x.getBoundingClientRect(), pn = document.querySelector('#cashSheet .panel').getBoundingClientRect(); return { t: x.textContent, in: r.height > 0 && r.top >= pn.top && r.bottom <= pn.bottom, pad: (() => { const g = document.createRange(); g.selectNodeContents(x); const q = g.getBoundingClientRect(); return Math.round(Math.min(q.top - r.top, r.bottom - q.bottom)); })(), fits: x.scrollWidth <= x.clientWidth + 1, size: parseFloat(getComputedStyle(x).fontSize) }; });
    ok(v.t === 'Buy back your house and savings' && v.in && v.pad >= 8 && v.fits && v.size >= 16, w + 'x' + h + ': paid back, the button is in view as Credit opens (' + JSON.stringify(v) + ')'); }
  await shot('credit-top');
  await p.click('#buyJump'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => { const r = document.querySelector('#buyOpts button').getBoundingClientRect(), pn = document.querySelector('#cashSheet .panel').getBoundingClientRect(); return r.top >= pn.top && r.bottom <= pn.bottom; }), 'and it goes to Buy back'); await shot('credit-jumped');
  await p.click('#buyOpts button[data-k="home"]'); await p.waitForTimeout(300); await p.evaluate(() => { __bj.queue.length = 0; __bj.hideSheets(); }); await p.click('#openCredit'); await p.waitForTimeout(300);
  ok(await p.innerText('#buyJump') === 'Buy back your savings', 'house back: only the savings left'); await p.click('#buyJump'); await p.click('#buyOpts button[data-k="savings"]'); await p.waitForTimeout(300); s = await st();
  ok(s.home === 300000 && s.sav === 5000 && s.folks === 300000 && s.chips === 35000, 'house for $360,000 and savings for $5,000, all his again (' + JSON.stringify(s) + ')');
  await p.evaluate(() => { __bj.queue.length = 0; __bj.hideSheets(); }); await p.click('#openCredit'); ok(!(await p.isVisible('#buyJump')), 'nothing left to buy: no button');

  // part of it, by amount
  await rank(4, { bankroll: 40000, savings: 0, home: 270000 }); await open();
  await type('#buyIn', 38000);
  ok(await p.innerText('#buyWhat') === 'Buys $30,000 of your house for $36,000 and $2,000 of your savings.' && await p.innerText('#buyGo') === 'Buy back for $38,000', 'says what the amount buys: ' + await p.innerText('#buyWhat'));
  await p.click('#buyGo'); await p.waitForTimeout(300); s = await st();
  ok(s.home === 300000 && s.sav === 2000 && s.chips === 2000, 'house first, then savings (' + JSON.stringify(s) + ')');
  await rank(4, { bankroll: 1000, home: 200000 }); await open();
  ok(await p.isDisabled('#buyOpts button[data-k="home"]') && await p.isDisabled('#buyGo'), 'short of the whole: that button can’t be used');
  await type('#buyIn', 999999); await p.click('#buyGo'); await p.waitForTimeout(300); s = await st();
  ok(s.home === 200833.33 && s.chips === 0, 'never more than your chips (' + JSON.stringify(s) + ')');
  await rank(4, { bankroll: 1000, home: 200000 }); await open(); await type('#buyIn', -500);
  ok(await p.isDisabled('#buyGo'), 'a negative amount buys nothing');

  // your parents' house too; and your credit never drops for buying your own back
  await rank(4, { bankroll: 200000, savings: 0, home: 0, folks: 200000, twin: false }); s = await st();
  ok(s.room === 100000, 'parents’ house carrying your credit: $100,000'); await open();
  ok(await p.$$eval('#buyOpts button', x => x.map(y => y.dataset.k).join()) === 'home,savings,folks', 'house, savings and parents’ house can all be bought back');
  if (shots){ await p.locator('#buyBox').scrollIntoViewIfNeeded(); await p.screenshot({ path: shots + '/buy-all-three.png' }); }
  await type('#buyIn', 12000); await p.click('#buyGo'); await p.waitForTimeout(300); s = await st();
  ok(s.home === 10000 && s.room === 100000, '$10,000 of your house back: still $100,000 to borrow (' + JSON.stringify(s) + ')');
  await p.evaluate(() => { __bj.S.card = 100000; }); ok(await p.evaluate(() => __bj.folksPart()) === 90000, 'borrowed: $10,000 on yours, $90,000 on your parents’');
  const c = await p.evaluate(() => { const S = __bj.S; S.bankroll = 0; S.mStop = true; __bj.markerCollect(5); return { home: S.home, folks: S.folks, card: S.card, dead: !!S.dead }; });
  ok(c.home === 0 && c.folks === 110000 && c.card === 0 && !c.dead, 'unpaid: each pays its own part (' + JSON.stringify(c) + ')');
  await rank(4, { bankroll: 200000, savings: 0, home: 0, folks: 200000, twin: false }); await open();
  await p.click('#buyOpts button[data-k="folks"]'); await p.waitForTimeout(300); s = await st();
  ok(s.folks === 300000 && s.home === 0 && s.chips === 100000 && s.room === 100000, 'parents’ house bought back whole (' + JSON.stringify(s) + ')');
  await p.evaluate(() => { __bj.S.bankroll = 120000; }); await open(); await type('#buyIn', 120000); await p.click('#buyGo'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => { const S = __bj.S; S.card = 100000; return S.home === 100000 && !S.mix && __bj.folksPart() === 0; }), 'once your own covers the limit, your parents’ house is out of it');

  // a Whale: the limit is what you own, so buying back raises it
  await rank(5, { bankroll: 300000, savings: 5000, home: 100000 }); s = await st(); await open();
  await p.click('#buyOpts button[data-k="home"]'); await p.waitForTimeout(300); const w = await st();
  ok(s.room === 105000 && w.room === 305000 && /up to \$305,000, up from \$105,000/.test(await p.innerText('#fenceText')), 'Whale: $105,000 to borrow becomes $305,000 again');

  // saved, and gone from a new game
  await rank(4, { bankroll: 50000, home: 250000 }); await open(); await type('#buyIn', 24000); await p.click('#buyGo'); await p.waitForTimeout(400);
  await p.reload(); await p.waitForTimeout(1500); s = await st(); ok(s.home === 270000 && s.chips === 26000, 'closed and reopened: the same (' + JSON.stringify(s) + ')');
  await p.evaluate(() => { __bj.hideSheets(); __bj.newGame(); }); await p.waitForTimeout(500); await open();
  ok(!(await p.isVisible('#buyBox')), 'a new game has nothing to buy back');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); fs.unlinkSync(__dirname + '/buyback-page.html');
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
