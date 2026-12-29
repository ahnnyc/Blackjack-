// Paying your marker back is offered when you're short of chips (Mike, a Super Whale, 2026-12-29: "have no way of paying back the
// marker. Instead I have to borrow against my parents' house"): a button in Short for this table, Short for your usual bet and Out of
// chips whenever you owe the casino and have chips; and Pay back sits above the house choices on the Credit screen.
// Usage: node tools/pay-marker-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs');
const shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const HOOK = "window.__bj = { get S(){ return S; }, giveRankLine, hideSheets, render, openCashier, brokeAfterHand, tablesAfterHand, betsAfterHand, pumpSheets, applyMotion, cardLimit, cardRoom, folksPart, lostNow, newGame, markerCollect, get queue(){ return sheetQueue; } };\n";
const url = require('./test-page')('paymarker-page.html', HOOK, s => s.replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;"));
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
  const at = async o => { await rank(5, {}); await p.evaluate(o => { const S = __bj.S; S.playPres = 1e7; S.gifted = 6; S.line = null; __bj.giveRankLine(6); __bj.queue.length = 0;
      Object.assign(S, { table: 3, openSeen: 99, shark: 0, sharkOffer: null, betAsked: false, shortAt: null, upTold: null, bet: 0, mDue: null }, o); S.settings.decks = [6, 4, 2, 1, 1][S.table]; __bj.hideSheets(); __bj.render();
      __bj.brokeAfterHand(); if (!__bj.tablesAfterHand()) __bj.betsAfterHand(); __bj.pumpSheets(0); }, o); await p.waitForTimeout(900); };
  const btns = () => p.$$eval('#fenceBtns button', x => x.map(y => y.textContent)), title = () => p.innerText('#fenceH');
  const pay = '#fenceBtns button[data-k="pay"]', HI = { recent: Array(10).fill(50000), lastBet: 50000, prevBet: 50000 };
  const fits = () => p.evaluate(() => [...document.querySelectorAll('#fenceBtns button')].every(x => { x.scrollIntoView({ block: 'center' }); const r = x.getBoundingClientRect(); return x.scrollWidth <= x.clientWidth + 1 && x.scrollHeight <= x.clientHeight + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; }));

  await at({ ...HI, bankroll: 40000, card: 305000 }); let t = await btns();
  ok(await title() === 'Short for your usual bet' && t.length === 3 && t[1] === 'Pay back your marker You owe $305,000 and have $40,000.' && /^Borrow against your parents’ house/.test(t[2]), 'usual bet, house fully borrowed: ' + t.join(' | '));
  if (shots) await p.screenshot({ path: shots + '/short.png' });
  for (const [w, h] of [[375, 667], [320, 568]]){ await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); ok(await fits(), w + 'x' + h + ': every button fits'); }
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300);
  await p.click(pay); await p.waitForTimeout(500);
  ok(await p.isVisible('#cardPayAct') && await p.evaluate(() => { const r = document.querySelector('#cardPay').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'the button opens Pay back, on the screen');
  ok(await p.evaluate(() => { const y = s => document.querySelector(s).getBoundingClientRect(); return y('#moreOpts button').top >= y('#cardPay').bottom + 8; }), 'the parents’ house choice is under Pay back, clear of it');
  if (shots) await p.screenshot({ path: shots + '/credit.png' });
  await type('#cardPayIn', 30000); await p.click('#cardPay'); await p.waitForTimeout(900);
  let s = await st(); ok(s.chips === 10000 && s.card === 275000 && s.home === 300000 && s.sav === 5000 && s.folks == null && s.room === 30000, 'paid $30,000: both houses untouched, $30,000 can be borrowed again (' + JSON.stringify(s) + ')');

  await at({ bankroll: 3000, card: 305000 }); t = await btns();
  ok(await title() === 'Short for this table' && /^Pay back your marker/.test(t[1]) && t.some(x => /parents/.test(x)), 'short for the table: ' + t.join(' | '));
  await at({ bankroll: 3000, card: 100000 }); t = await btns();
  ok(await title() === 'Short for this table' && t[1] === 'Borrow to stay' && /^Pay back your marker/.test(t[2]) && await fits(), 'credit left: there too: ' + t.join(' | '));
  if (shots) await p.screenshot({ path: shots + '/table.png' });
  await at({ bankroll: 3000, card: 0 }); ok(!(await btns()).some(x => /Pay back/.test(x)), 'nothing owed: no pay button');
  await at({ bankroll: 0, card: 305000 }); t = await btns(); ok(await title() === 'Out of chips' && !t.some(x => /Pay back/.test(x)), 'no chips: no pay button: ' + t.join(' | '));
  await at({ bankroll: 20, card: 305000 }); t = await btns(); ok(await title() === 'Out of chips' && t.some(x => /^Pay back your marker/.test(x)), '$20 left: offered: ' + t.join(' | '));
  await p.click(pay); await p.waitForTimeout(400); await type('#cardPayIn', 20); await p.click('#cardPay'); await p.waitForTimeout(1500);
  s = await st(); ok(s.chips === 0 && s.card === 304980 && !s.dead, 'paid the last $20 (' + JSON.stringify(s) + ')');
  ok((await p.isVisible('#fenceSheet')) || (await p.$$eval('#actions button:not([disabled])', x => x.length)) > 0, 'and there is still a way on: ' + (await p.isVisible('#fenceSheet') ? await btns() : await p.$$eval('#actions button', x => x.map(y => y.textContent))));
  await at({ bankroll: 400000, card: 305000, ...HI }); await open(); await p.click('#cardPayOpts button:has-text("Pay it all")'); await p.waitForTimeout(600);
  s = await st(); ok(s.card === 0 && s.chips === 95000 && s.home === 300000 && s.room === 305000, 'enough chips: marker cleared, house whole (' + JSON.stringify(s) + ')');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); fs.unlinkSync(__dirname + '/paymarker-page.html');
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
