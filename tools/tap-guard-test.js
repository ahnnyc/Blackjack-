// A message that pops up while you're tapping can't be closed or answered by that tap: tapping the dimmed area
// (where Rebet and Deal sit) never closes a pop-up message, and its buttons ignore taps for a moment after it appears.
// Screens you open yourself (Loans) still close when you tap outside them.
// Usage: node tools/tap-guard-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const testPage = require('./test-page');
const PAGE = 'tap-guard-test-page.html';
const HOOK = "window.__bj = { get S(){ return S; }, OFFERS, fenceOffer, hideSheets, render, applyMotion, openCashier, minBet };\n";
(async () => {
  const url = testPage(PAGE, HOOK, s => s.replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;"));
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(1500);
  const out = {}, fails = [], names = []; const check = (n, ok, got) => { out[n] = got; names.push(n); if (!ok) fails.push(n); };
  await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.bankroll = 5000; S.playPres = 12000; S.bet = 0; S.lastBet = Math.max(25, __bj.minBet()); __bj.hideSheets(); __bj.render(); });   // a last bet, so Rebet is on screen (it only shows when there is one to repeat)
  const shown = () => p.evaluate(() => !document.getElementById('fenceSheet').hidden);
  const rebet = await p.evaluate(() => { const r = [...document.querySelectorAll('#actions button')].find(x => /Rebet/.test(x.textContent)).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  // an offer appears; a tap where Rebet is, right away, leaves it open
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'carrental')));
  const offerHead = await p.textContent('#fenceH'); out.offerHead = offerHead;
  await p.mouse.click(rebet.x, rebet.y);
  check('rebetTapKeepsOffer', await shown(), await shown());
  // a tap on its own button in the first moment does nothing either
  const btnBox = await p.evaluate(() => { const r = document.querySelector('#fenceBtns button:last-child').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await p.mouse.click(btnBox.x, btnBox.y);
  check('earlyButtonTapIgnored', (await shown()) && (await p.evaluate(() => __bj.S.bankroll)) === 5000, [await shown(), await p.evaluate(() => __bj.S.bankroll)]);
  // after a moment, the dimmed area still doesn't close it, but its button works
  await p.waitForTimeout(900);
  await p.mouse.click(rebet.x, rebet.y);
  check('laterRebetTapStillKeepsOffer', await shown(), await shown());
  await p.mouse.click(btnBox.x, btnBox.y); await p.waitForTimeout(300);
  // the offer is answered and gone; a message the purchase itself brings on (since 2026-12: "Moved up" to a better table,
  // queued behind it) may follow in the same pop-up, so the offer's own heading is what must be gone
  const after = await p.evaluate(() => ({ shown: !document.getElementById('fenceSheet').hidden, head: document.getElementById('fenceH').textContent, bank: __bj.S.bankroll }));
  check('buttonWorksAfterMoment', (!after.shown || after.head !== offerHead) && after.bank === 4100, after);
  // Loans still closes with a tap outside it
  await p.evaluate(() => __bj.openCashier()); await p.waitForTimeout(300);
  await p.mouse.click(5, 5); await p.waitForTimeout(200);
  check('loansClosesOnOutsideTap', await p.evaluate(() => document.getElementById('cashSheet').hidden), await p.evaluate(() => document.getElementById('cashSheet').hidden));
  check('noPageErrors', !errs.length, errs);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1));
  for (const n of names) console.log((fails.includes(n) ? 'FAIL ' : 'PASS ') + n);
  await b.close(); fs.unlinkSync(path.join(__dirname, PAGE));
  process.exitCode = fails.length ? 1 : 0;
})().catch(e => { console.error(e); try { fs.unlinkSync(path.join(__dirname, PAGE)); } catch (_) {} process.exitCode = 1; });
