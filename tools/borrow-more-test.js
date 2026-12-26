// Every rank borrows on a marker, and out of chips you "Borrow more against" what you own (Mike, 2026-12-20: "option 2, which
// is just like a real casino", "Borrow more against your house, or borrow more against your savings", "Keep parents' house as
// last step; limit grows with rank", "Yes, build it"). Checks, through the real Out of chips choices and Credit screen:
//  - Minnow's casino credit charges no interest and no fee, and falls due the next day;
//  - with chips left and the marker used up, nothing is offered;
//  - out of chips, both choices show at once (Mike, 2026-12-25: "the player will see the options sooner"): your house, or your
//    house and your parents' house, each with what's left and the most you can borrow now ("Do the rank limit");
//  - your house covers what you owe and lends the rank's limit again; both lend twice that, half of it on your parents' house;
//  - paying the loan back ends the double limit; a bounced one takes each house's own part;
//  - with your house gone, only your parents' house is offered; the game ends only when everything is used up;
//  - Swordfish and Shark show their own limits; a saved game comes back the same; a new game forgets it.
// Usage: node tools/borrow-more-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const HOOK = "window.__bj = { get S(){ return S; }, giveRankLine, hideSheets, render, openCashier, brokeAfterHand, pumpSheets, applyMotion, cardLimit, cardRoom, lineFee, cardRate, markerCollect, moreFrom, borrowChoices, folksPart, payOff: n => { S.card -= n; loanDone(); }, get queue(){ return sheetQueue; } };\n";
const url = require('./test-page')('bmore-page.html', HOOK, s => s.replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;"));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') + ' | ' + (await p.$$eval('#fenceBtns button', bs => bs.map(x => x.textContent).join(' / '))) : null;
  const broke = async () => { await p.evaluate(() => { __bj.queue.length = 0; __bj.hideSheets(); __bj.S.bankroll = 0; __bj.render(); __bj.brokeAfterHand(); __bj.pumpSheets(0); }); await p.waitForTimeout(500); return sheet(); };
  const st = () => p.evaluate(() => { const S = __bj.S; return { card: S.card, sav: S.savings, home: S.home, folks: S.folks, room: __bj.cardRoom(), dead: !!S.dead }; });
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.stay = false; S.playPres = 1500; S.presHigh = 0; S.gifted = 1;
    S.line = null; S.card = 0; __bj.giveRankLine(1); S.bankroll = 2000; __bj.hideSheets(); __bj.render(); });
  const terms = await p.evaluate(() => ({ id: __bj.S.line.id, lim: __bj.cardLimit(), fee: __bj.lineFee(5000), rate: __bj.cardRate() }));
  ok(terms.id === 'card' && terms.lim === 10000 && terms.fee === 0 && terms.rate === 0, 'Minnow: $10,000, no fee, no interest (' + JSON.stringify(terms) + ')');
  await p.evaluate(() => __bj.openCashier('cardBor')); await p.waitForTimeout(300);
  await p.fill('#cardInput', '10000'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(500);
  const bor = await p.evaluate(() => ({ card: __bj.S.card, chips: __bj.S.bankroll }));
  ok(bor.card === 10000 && bor.chips === 12000, 'borrowed $10,000 with no fee (' + JSON.stringify(bor) + ')');
  await p.evaluate(() => { __bj.hideSheets(); __bj.render(); __bj.brokeAfterHand(); __bj.pumpSheets(0); }); await p.waitForTimeout(400);
  ok(!(await sheet()), 'chips left, marker used up: nothing offered');
  ok(await p.evaluate(() => __bj.S.mDue != null), 'what you owe has a due date');
  const pick = async k => { await p.click('#fenceBtns button[data-k="' + k + '"]'); await p.waitForTimeout(500); };
  const set = o => p.evaluate(o => { const S = __bj.S; __bj.hideSheets(); Object.assign(S, { savings: 5000, home: 300000, folks: null, pmLine: false, twin: undefined, card: 0, mStop: false, dead: null, stash: [] }, o); }, o);
  const b1 = await broke();
  ok(/Borrow against your house \$295,000 left\. Up to \$10,000 now\./.test(b1 || ''), 'your house, with amounts: ' + b1);
  ok(/Borrow against your house and your parents’ house \$595,000 left\. Up to \$20,000 now\./.test(b1 || ''), 'both houses, first time you go broke');
  const fit = await p.evaluate(() => [...document.querySelectorAll('#fenceBtns button')].every(x => { const r = x.getBoundingClientRect(); return x.scrollWidth <= x.clientWidth + 1 && x.scrollHeight <= x.clientHeight + 1 && r.bottom <= innerHeight && r.top >= 0; }));
  ok(fit, 'every button fits its words and the screen');
  if (shots) await p.screenshot({ path: shots + '/broke.png' });
  await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier('cardH'); }); await p.waitForTimeout(400);
  if (shots) await p.locator('#moreOpts').scrollIntoViewIfNeeded();
  ok(await p.$$eval('#moreOpts button', x => x.filter(y => y.offsetParent).length) === 2, 'the Credit screen shows both too');
  if (shots) await p.screenshot({ path: shots + '/credit.png' });
  await broke(); await pick('own');
  const s1 = await st();
  ok(s1.card === 0 && s1.sav === 0 && s1.home === 295000 && s1.folks == null && s1.room === 10000 && !s1.dead, 'your house: covers the $10,000, lends $10,000 (' + JSON.stringify(s1) + ')');
  ok(await p.isVisible('#cashSheet'), 'the Credit screen opens to borrow');
  // both, from the first time broke
  await set({ card: 10000 }); await broke(); await pick('both');
  const s2 = await st();
  ok(s2.card === 0 && s2.home === 295000 && s2.folks === 300000 && s2.room === 20000, 'both: $20,000 to borrow (' + JSON.stringify(s2) + ')');
  if (shots) await p.screenshot({ path: shots + '/both.png' });
  await p.fill('#cardInput', '20000'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(500);
  const got = await p.evaluate(() => ({ chips: __bj.S.bankroll, card: __bj.S.card, part: __bj.folksPart(), room: __bj.cardRoom() }));
  ok(got.chips === 20000 && got.card === 20000 && got.part === 10000 && got.room === 0, 'borrowed $20,000, half on each house (' + JSON.stringify(got) + ')');
  await p.reload(); await p.waitForTimeout(1500);
  const again = await p.evaluate(() => ({ card: __bj.S.card, part: __bj.folksPart(), lim: __bj.cardLimit(), twin: __bj.S.twin }));
  ok(again.card === 20000 && again.part === 10000 && again.lim === 20000, 'closed and reopened: the same loan (' + JSON.stringify(again) + ')');
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; });
  const b3 = await broke();
  ok(/your house \$285,000 left\. Up to \$10,000/.test(b3 || '') && /\$575,000 left\. Up to \$20,000/.test(b3 || ''), 'broke again: what is left has gone down: ' + b3);
  await pick('own'); const s4 = await st();
  ok(s4.home === 285000 && s4.folks === 290000 && s4.room === 10000, 'each house paid its own half; your house alone lends $10,000 (' + JSON.stringify(s4) + ')');
  // paid back: the double limit ends
  await set({ card: 10000 }); await broke(); await pick('both');
  const paid = await p.evaluate(() => { __bj.S.card = 20000; __bj.payOff(20000); return { room: __bj.cardRoom(), twin: __bj.S.twin }; });
  ok(paid.room === 10000 && paid.twin === false, 'paid back: back to $10,000 (' + JSON.stringify(paid) + ')');
  // bounced: each house its own part, chips first
  const c = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S, { savings: 0, home: 200000, folks: 300000, pmLine: false, twin: true, card: 20000, bankroll: 4000, mStop: true }); __bj.markerCollect(5); return { home: S.home, folks: S.folks, card: S.card, chips: S.bankroll, dead: !!S.dead }; });
  ok(c.home === 190000 && c.folks === 294000 && c.card === 0 && c.chips === 0 && !c.dead, 'bounced $20,000 with $4,000 in chips: $10,000 of yours, $6,000 of theirs (' + JSON.stringify(c) + ')');
  // your house nearly gone, then gone
  await set({ savings: 0, home: 4000, card: 10000 }); const b5 = await broke();
  ok(!/Borrow against your house/.test(b5 || '') && /Borrow against your parents’ house \$294,000 left\. Up to \$10,000/.test(b5 || ''), 'your house can’t cover it: only your parents’ is offered: ' + b5);
  await pick('folks'); const s5 = await st();
  ok(s5.home === 0 && s5.folks === 294000 && s5.card === 0 && s5.room === 10000 && !s5.dead, 'play on (' + JSON.stringify(s5) + ')');
  // your parents' house used up while yours is left: not over
  await set({ savings: 0, home: 100000, folks: 8000, twin: true, card: 18000 }); const b6 = await broke();
  await pick('own'); const s6 = await st();
  ok(s6.folks === 0 && s6.home === 90000 && !s6.dead && s6.room === 10000, 'your parents’ house gone, yours left: play on (' + JSON.stringify(s6) + ')');
  await p.evaluate(() => { __bj.S.card = 10000; }); const b7 = await broke();
  ok(/Borrow against your house \$80,000/.test(b7 || '') && !/parents/.test(b7 || ''), 'then only your house is offered: ' + b7);
  // other ranks' limits
  for (const [r, one, two] of [[3, '$50,000', '$100,000'], [4, '$100,000', '$200,000']]){
    await p.evaluate(r => { const S = __bj.S; S.gifted = r; S.line = null; S.card = 0; S.twin = undefined; S.folks = null; S.savings = 5000; S.home = 300000; __bj.giveRankLine(r); S.card = __bj.cardLimit(); }, r);
    const t = await broke();
    ok((t || '').includes('Up to ' + one + ' now') && (t || '').includes('Up to ' + two + ' now'), 'rank ' + r + ': ' + one + ' or ' + two + ': ' + t);
  }
  // used up: the game is over
  await p.evaluate(() => { const S = __bj.S; S.gifted = 1; S.line = null; S.card = 0; S.twin = undefined; S.savings = 0; S.home = 0; S.folks = null; __bj.giveRankLine(1); S.folks = 3000; S.card = 10000; });
  const b8 = await broke(); ok(/It can’t cover the \$10,000 you owe\. Game over\./.test(b8 || ''), 'the last button says so: ' + b8);
  await pick('folks'); await p.waitForTimeout(1500);
  const d = await p.evaluate(() => ({ dead: __bj.S.dead, text: document.getElementById('deadText').innerText }));
  ok(d.dead && d.dead.house && d.dead.all && /all used up/.test(d.text), 'everything used up: game over: ' + d.text);
  await p.waitForTimeout(2200); await p.click('#deadStart'); await p.waitForTimeout(800);
  const n = await st(); const tw = await p.evaluate(() => __bj.S.twin);
  ok(!n.dead && !tw && n.folks == null && n.home == null, 'a new game starts fresh (' + JSON.stringify(n) + ')');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); fs.unlinkSync(__dirname + '/bmore-page.html');
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
