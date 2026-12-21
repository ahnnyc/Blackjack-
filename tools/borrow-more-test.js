// Every rank borrows on a marker, and out of chips you "Borrow more against" what you own (Mike, 2026-12-20: "option 2, which
// is just like a real casino", "Borrow more against your house, or borrow more against your savings", "Keep parents' house as
// last step; limit grows with rank", "Yes, build it"). Checks, through the real Out of chips choices and Credit screen:
//  - Minnow's casino credit charges no interest and no fee, and falls due the next day;
//  - with chips left and the marker used up, nothing is offered;
//  - out of chips, "Borrow more against your savings" covers the $10,000 from savings ($5,000) and the house ($5,000), and the
//    Credit screen opens with the $10,000 free again;
//  - then "Borrow more against your house"; once savings and house are used up, "Borrow more against your parents' house",
//    which takes only what is owed and lets you play on; the Credit screen shows the same button;
//  - when the casino collects a bounced marker, it takes only what is owed from the parents' house too;
//  - when the parents' house is used up, the game is over and says so.
// Usage: node tools/borrow-more-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const HOOK = "window.__bj = { get S(){ return S; }, giveRankLine, hideSheets, render, openCashier, brokeAfterHand, pumpSheets, applyMotion, cardLimit, cardRoom, lineFee, cardRate, markerCollect, moreFrom, get queue(){ return sheetQueue; } };\n";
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
  const b1 = await broke();
  ok(/^Out of chips/.test(b1 || '') && /Borrow more against your savings/.test(b1 || ''), 'out of chips: "Borrow more against your savings": ' + b1);
  if (shots) await p.screenshot({ path: shots + '/borrow-more-savings.png' });
  await p.click('#fenceBtns button:has-text("Borrow more")'); await p.waitForTimeout(500);
  const s1 = await st();
  ok(s1.card === 0 && s1.sav === 0 && s1.home === 295000 && s1.room === 10000 && !s1.dead, 'covered from savings and house, $10,000 free again (' + JSON.stringify(s1) + ')');
  ok(await p.isVisible('#cashSheet'), 'the Credit screen opens to borrow again');
  await p.evaluate(() => { const S = __bj.S; S.card = 10000; S.home = 4000; });
  const b2 = await broke();
  ok(/Borrow more against your house/.test(b2 || ''), 'then "Borrow more against your house": ' + b2);
  await p.click('#fenceBtns button:has-text("Borrow more")'); await p.waitForTimeout(500);
  const s2 = await st();
  ok(s2.home === 0 && s2.card === 6000 && s2.room === 0 && !s2.dead, 'the house is used up, $6,000 still owed (' + JSON.stringify(s2) + ')');
  const b3 = await broke();
  ok(/Borrow more against your parents’ house/.test(b3 || ''), 'last step: "Borrow more against your parents’ house": ' + b3);
  if (shots) await p.screenshot({ path: shots + '/borrow-more-parents.png' });
  await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier('cardH'); }); await p.waitForTimeout(300);
  ok(await p.isVisible('#folksBtn') && /Borrow more against your parents’ house/.test(await p.innerText('#folksBtn')), 'the Credit screen shows the same button');
  await p.click('#folksBtn'); await p.waitForTimeout(500);
  const s3 = await st();
  ok(s3.folks === 294000 && s3.card === 0 && s3.room === 10000 && !s3.dead, 'only what is owed is taken from the parents’ house, play on (' + JSON.stringify(s3) + ')');
  // the casino collecting a bounced marker takes only what is owed from it too
  const c = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.card = 10000; S.bankroll = 0; S.mStop = true; __bj.markerCollect(5); return { folks: S.folks, card: S.card, dead: !!S.dead }; });
  ok(c.folks === 284000 && c.card === 0 && !c.dead, 'a bounced marker: $10,000 of the parents’ house, play on (' + JSON.stringify(c) + ')');
  // used up: the game is over
  await p.evaluate(() => { const S = __bj.S; S.folks = 3000; S.card = 10000; });
  await broke(); await p.click('#fenceBtns button:has-text("Borrow more")'); await p.waitForTimeout(1500);
  const d = await p.evaluate(() => ({ dead: __bj.S.dead, text: document.getElementById('deadText').innerText, all: document.getElementById('deadSheet').innerText }));
  ok(d.dead && d.dead.house && d.dead.all && /all used up/.test(d.text) && !/part of/.test(d.all), 'parents’ house used up: game over: ' + d.text);
  if (shots) await p.locator('#deadSheet .panel').screenshot({ path: shots + '/borrow-more-end.png' });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); fs.unlinkSync(__dirname + '/bmore-page.html');
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
