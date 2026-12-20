// The marker on your parents' house (Mike, 2026-12-19: "offer the marker against the parent's house when player runs out of
// first marker"). Checks, through the real Credit screen and the game's own end-of-day code:
//  - at Minnow, with the casino's $10,000 line fully drawn, the offer waits until you're out of chips (2026-12-20): "Use credit"
//    on the Out of chips choices brings it up, "No thanks" goes back to those choices, and it's offered again each time you're broke: the card Mike approved, for $10,000
//    (on the old game no offer came below Whale, so this fails there);
//  - not while the line has room; "No thanks" waits a game day, the Credit screen's button stays meanwhile;
//  - accepting opens a marker of the same size on the parents' house: no fee, its own due date, the first line untouched;
//  - it is cashed from your chips when due; unpaid and bounced, the casino takes your chips and then the parents' house, the
//    game is over, and the end screen lists only what was lost;
//  - the Shark's $100,000 marker gets a $100,000 one; the Whale's ($305,000) gets $300,000, never more.
// Usage: node tools/parents-marker-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, giveRankLine, hideSheets, render, openCashier, folksAfterHand, brokeAfterHand, pumpSheets, needFolks, stayAfterHand, applyMotion, pmRoom, pmLimit, cardLimit, cardLeft, get history(){ return history; }, get queue(){ return sheetQueue; } };\n";
const url = require('./test-page')('pmk-page.html', HOOK, s => s.replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;"));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(1200); await p.click('#bankStart'); await p.waitForTimeout(400);
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') + ' | ' + (await p.$$eval('#fenceBtns button', bs => bs.map(x => x.textContent).join(' / '))) : null;
  const afterHand = async () => { await p.evaluate(() => { __bj.folksAfterHand(); __bj.brokeAfterHand(); __bj.pumpSheets(0); }); await p.waitForTimeout(500); return sheet(); };
  // out of chips: the Out of chips choices, then "Use credit" brings up the offer (2026-12-20)
  const broke = async () => { await p.evaluate(() => { __bj.hideSheets(); __bj.S.bankroll = 0; __bj.render(); }); return afterHand(); };
  const useCredit = async () => { await p.click('#fenceBtns button:has-text("Use credit")'); await p.waitForTimeout(400); return sheet(); };
  const playTo = async to => { const seen = [];   // hands up to `to`, then the game's end-of-day code, collecting each message
    await p.evaluate(to => { const S = __bj.S, H = __bj.history; const last = H[H.length - 1] || { s: S.session, t: Date.now(), w: 25, n: 0 };
      while (H.filter(r => r.s === S.session).length < to) H.push({ ...last, s: S.session, t: Date.now() }); __bj.stayAfterHand(); }, to);
    for (let i = 0; i < 6; i++){ await p.waitForTimeout(700); const s = await sheet(); if (!s) break; seen.push(s); await p.evaluate(() => __bj.hideSheets()); }
    return seen; };
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.stay = false; S.playPres = 1500; S.presHigh = 0; S.gifted = 1; S.staySeen = 0;
    S.line = null; S.card = 0; __bj.giveRankLine(1); S.bankroll = 2000; __bj.hideSheets(); __bj.render(); });
  const line = await p.evaluate(() => ({ id: __bj.S.line.id, lim: __bj.cardLimit() }));
  ok(line.id === 'card' && line.lim === 10000, 'a Minnow has the casino’s $10,000 line (' + JSON.stringify(line) + ')');
  ok(!(await afterHand()), 'no offer while the line has room');
  await p.evaluate(() => { __bj.S.card = 10000; __bj.render(); });
  ok(!(await afterHand()), 'line fully drawn but chips left: no offer after a hand (2026-12-20)');
  await p.evaluate(() => __bj.openCashier('cardH')); await p.waitForTimeout(300);
  ok(!(await p.isVisible('#folksBtn')), 'and no parents’-house button on the Credit screen while you have chips');
  const brk = await broke();
  ok(/^Out of chips \|/.test(brk || '') && /Use credit/.test(brk || ''), 'out of chips: the choices include "Use credit": ' + brk);
  if (shots) await p.screenshot({ path: shots + '/parents-broke-choices.png' });
  const offer = await useCredit();
  ok(offer === 'Your marker is used up | The casino will lend another $10,000 against your parents’ house. / • No fee · Due tomorrow, from your chips | No thanks / Borrow against your parents’ house',
    '"Use credit" brings up the offer: ' + offer);
  if (shots) await p.screenshot({ path: shots + '/parents-offer-minnow.png' });
  await p.click('#fenceBtns button:has-text("No thanks")'); await p.waitForTimeout(400);
  const back = await sheet();
  ok(/^Out of chips \|/.test(back || '') && !/Use credit/.test(back || ''), '"No thanks": back to the Out of chips choices, without it: ' + back);
  await p.evaluate(() => __bj.openCashier('cardH')); await p.waitForTimeout(300);
  ok(await p.isVisible('#folksBtn'), 'the Credit screen keeps "Borrow against your parents’ house"');
  ok(!(await p.isVisible('#pmBox')), 'no parents’-house marker on the Credit screen before it is accepted');
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.bankroll = 2000; __bj.render(); });
  ok(!(await afterHand()), 'chips again: nothing offered');
  ok(/Use credit/.test((await broke()) || ''), 'broke again: offered again');
  await useCredit();
  await p.click('#fenceBtns button:has-text("Borrow against")'); await p.waitForTimeout(500);
  ok(await p.isVisible('#cashSheet') && await p.isVisible('#pmBox'), 'accepting opens the Credit screen at the marker on the parents’ house');
  const pmText = await p.innerText('#pmBox');
  ok(/Marker on your parents’ house/.test(pmText) && /You can borrow\s*Limit \$10,000\.\s*\$10,000/.test(pmText) && /No fee\. Due end of tomorrow, from your chips\./.test(pmText) && !/Can’t pay|game is over/.test(pmText), 'it lends $10,000, no fee: ' + pmText.replace(/\s+/g, ' ').slice(0, 260));
  await p.fill('#pmInput', '25000'); await p.dispatchEvent('#pmInput', 'input'); await p.waitForTimeout(100);
  ok((await p.innerText('#pmBorrow')) === 'Borrow $10,000', 'asking for more than its size borrows only $10,000: ' + await p.innerText('#pmBorrow'));
  if (shots) await p.locator('#pmBox').screenshot({ path: shots + '/parents-marker-credit.png' });
  await p.evaluate(() => { __bj.S.bankroll = 2000; });   // the rest of this test was written starting from $2,000 in chips
  await p.click('#pmBorrow'); await p.waitForTimeout(500);
  const s1 = await p.evaluate(() => ({ pm: __bj.S.pm, card: __bj.S.card, chips: __bj.S.bankroll, due: __bj.S.pmDue, room: __bj.pmRoom(), line: __bj.cardLimit() }));
  ok(s1.pm === 10000 && s1.card === 10000 && s1.chips === 12000 && s1.room === 0 && s1.line === 10000, 'borrowed $10,000: no fee, the first line unchanged (' + JSON.stringify(s1) + ')');
  // due at the end of the next day: cashed from chips
  const n0 = await p.evaluate(() => __bj.history.filter(r => r.s === __bj.S.session).length), due = s1.due * 75;
  const remind = await playTo(due - 75);
  ok(remind.some(x => /^Your marker is due tomorrow \| You owe \$10,000 on the marker on your parents’ house/.test(x)), 'a reminder the day before: ' + remind.join(' || '));
  const cashed = await playTo(due);
  const s2 = await p.evaluate(() => ({ pm: __bj.S.pm, chips: __bj.S.bankroll, dead: !!__bj.S.dead }));
  ok(s2.pm === 0 && s2.chips === 2000 && !s2.dead && cashed.some(x => /came due\. The casino cashed it: \$10,000 taken from your chips/.test(x)), 'cashed from your chips when due (' + JSON.stringify(s2) + ') ' + cashed.join(' || '));
  // borrow again, can't pay: it bounces, then the parents' house goes and the game is over
  await p.evaluate(() => { __bj.openCashier('pmBor'); }); await p.waitForTimeout(300);
  await p.fill('#pmInput', '10000'); await p.dispatchEvent('#pmInput', 'input'); await p.click('#pmBorrow'); await p.waitForTimeout(400);
  const due2 = await p.evaluate(() => { __bj.S.bankroll = 700; __bj.render(); return __bj.S.pmDue * 75; });
  const bounced = await playTo(due2);
  ok(bounced.some(x => /^Your marker bounced \| Your marker on your parents’ house for \$10,000 came due, and you have \$700 in chips\..*the casino takes your chips, then your parents’ house\. Game over\./.test(x)), 'can’t pay when due: it bounces, with one more day: ' + bounced.join(' || '));
  await playTo(due2 + 75); await p.waitForTimeout(1200);
  const d = await p.evaluate(() => ({ dead: __bj.S.dead, savings: __bj.S.savings, home: __bj.S.home }));
  ok(d.dead && d.dead.house && d.dead.pm && d.dead.mchips === 700 && d.dead.owed === 9300, 'a day later: chips and then the parents’ house, game over (' + JSON.stringify(d.dead) + ')');
  ok(await p.isVisible('#deadSheet'), 'the end screen shows');
  const end = (await p.innerText('#deadSheet')).replace(/\n+/g, ' / ');
  ok(/Your parents lost their house/i.test(end) && /What you lost: parents’ house \$300,000/.test(end), 'it says what was lost: ' + end.slice(0, 400));
  ok(!/savings/i.test(end) && !/ house \$300,000 ·|What you lost:.*(?<!parents’ )house \$/.test(end) && !/kept|still have/i.test(end), 'and nothing that was kept (savings and own house untouched)');
  if (shots) await p.locator('#deadSheet .panel').screenshot({ path: shots + '/parents-lost-end.png' });
  // Shark and Whale: the same size as the line, never more than $300,000
  const sizes = await p.evaluate(() => { const S = __bj.S, out = {};
    for (const r of [4, 5]){ S.dead = null; S.folks = undefined; S.pmLine = undefined; S.pm = 0; S.folksAsk = null; S.line = null; S.card = 0; S.savings = undefined; S.home = undefined; S.mStop = false; S.bankroll = 0;
      __bj.giveRankLine(r); S.card = __bj.cardLimit(); out[S.line.id] = { line: __bj.cardLimit(), offered: __bj.needFolks() }; }
    return out; });
  ok(sizes.marker && sizes.marker.line === 100000 && sizes.marker.offered, 'Shark: $100,000 marker used up, offer made (' + JSON.stringify(sizes.marker) + ')');
  await p.evaluate(() => { const S = __bj.S; S.dead = null; S.folks = undefined; S.pmLine = undefined; S.folksAsk = null; S.line = null; S.card = 0; __bj.giveRankLine(4); S.card = 100000; __bj.queue.length = 0; __bj.hideSheets(); document.getElementById('deadSheet').hidden = true; });
  await broke(); const shark = await useCredit();
  ok(/another \$100,000 against/.test(shark || ''), 'Shark: the offer is for $100,000: ' + shark);
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.folks = undefined; S.pmLine = undefined; S.folksAsk = null; S.line = null; S.card = 0; __bj.giveRankLine(5); S.card = 305000; });
  await broke(); const whale = await useCredit();
  ok(sizes.marker2 && sizes.marker2.line === 305000 && /another \$300,000 against/.test(whale || ''), 'Whale: $305,000 marker, the offer is capped at $300,000: ' + whale);
  await p.click('#fenceBtns button:has-text("Borrow against")'); await p.waitForTimeout(400);
  const w2 = await p.evaluate(() => ({ room: __bj.pmRoom(), lim: __bj.pmLimit(), line: __bj.cardLimit() }));
  ok(w2.room === 300000 && w2.lim === 300000 && w2.line === 305000, 'Whale: $300,000 on the parents’ house, the marker itself still $305,000 (' + JSON.stringify(w2) + ')');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); fs.unlinkSync(__dirname + '/pmk-page.html');
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
