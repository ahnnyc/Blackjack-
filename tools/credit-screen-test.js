// The Credit screen (Mike, 2026-12-03: "clean up the credit section so it's much easier to see what I owe and what I need
// to pay back and what I can borrow"): a summary at the top, one box per lender with its own summary, Pay back and Borrow
// each behind a button, daily costs on their own screen. Usage: node tools/credit-screen-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, openCashier, sharkCut, handsThisGame, renderRecord, cashList };\ngiveRankLine = () => '';   // this test keeps the gold card at Shark; the rank's own line is given automatically since 2026-12-17\n";
fs.writeFileSync(dir + '/cs-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const fails = [], out = {}, errs = [];
  const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/cs-page.html'); await p.waitForTimeout(1000); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.settings.rules.fence = false; S.presHigh = 0, S.playPres = 70000; S.bankroll = 2800; S.stash = [{ id:'cs1', oid:'x1', item:'a thing', art:'🎁', paid:100000 }];   // the gold card lends against your things (2026-12-12): $100,000 of them backs its full $50,000
   
    S.line = { id:'gold', name:'a gold card', limit:50000, rate:0.04 }; S.card = 12000; S.shark = 3000; S.sharkNext = __bj.handsThisGame() + 3; __bj.hideSheets(); __bj.render(); __bj.hideSheets();
    S.line = { id:'gold', name:'a gold card', limit:50000, rate:0.04 }; S.mDue = null; __bj.render(); __bj.hideSheets(); });   // keep the gold card: since 2026-12-05 reaching Shark gives the casino's marker
  const rows = id => p.$$eval('#' + id + ' .er', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
  const vis = id => p.isVisible('#' + id);
  await p.click('#openCredit'); await p.waitForTimeout(300);
  const g = await rows('borrowH');
  check('glance', /^Your chips \$[\d,]+$/.test(g[0]) && /^You owe \$12,000 on your gold card and \$3,000 to the juice man\. \$15,000$/.test(g[1]) && /^The juice man’s next interest payment In 3 hands\. \$600$/.test(g[2]) && /^Your marker comes due In \d+ hands \(after hand \d+\)\. \$12,000$/.test(g[3]) && g[4] === 'You can borrow from the casino $38,000' && g[5] === 'You can borrow from the juice man 20% interest every 5 hands. $97,000', g);   // no fee since 2026-12-20: every rank's credit is a marker
  const c = await rows('cardSum'), k = await rows('sharkSum');
  check('cardBox', c[0] === 'You owe $12,000' && /^Due In \d+ hands \(after hand \d+\)\. Taken from your chips\. \$12,000$/.test(c[1]) && c[2] === 'You can borrow Limit $50,000. $38,000', c);
  check('sharkBox', k[0] === 'You owe $3,000' && /^His next interest payment In 3 hands\. (Short of chips, he takes your things\. )?\$600$/.test(k[1]) && k[2] === 'You can borrow $97,000', k);
  // nothing folds away (Mike, 2026-12-08): pay back, borrow and the statement are all on show, with no tabs
  check('allOpen', (await vis('cardPayAct')) && (await vis('cardBorAct')) && (await vis('sharkPayAct')) && (await vis('sharkBorAct')) && (await vis('cardLedger'))
    && !(await vis('cardPayTab')) && !(await vis('cardBorTab')) && !(await vis('sharkPayTab')) && !(await vis('sharkBorTab')), '');
  check('noDailyCosts', !(await vis('expList')) && (await p.innerText('#cashH')) === 'Credit', await p.innerText('#cashH'));
  // paying back a typed amount from the card's box
  await p.fill('#cardPayIn', '1000'); await p.dispatchEvent('#cardPayIn', 'input');
  check('payLabel', (await p.innerText('#cardPay')) === 'Pay back $1,000', await p.innerText('#cardPay'));
  await p.click('#cardPay'); await p.waitForTimeout(500);
  check('paid', await p.evaluate(() => __bj.S.card === 11000), await p.evaluate(() => [__bj.S.card, __bj.S.bankroll]));
  // an error shows in the box you used
  await p.evaluate(() => { __bj.S.bankroll = 100; __bj.openCashier('sharkPay'); }); await p.waitForTimeout(300);
  await p.click('#sharkPayOpts button:has-text("Pay his interest now")', { force: true }).catch(() => {});
  await p.evaluate(() => document.querySelector('#sharkPayOpts button').disabled = false); await p.click('#sharkPayOpts button'); await p.waitForTimeout(200);
  check('errInBox', (await vis('cashErr')) && await p.evaluate(() => document.getElementById('sharkBox').contains(document.getElementById('cashErr'))), await p.innerText('#cashErr'));
  // the places that send you here show the right part
  for (const [at, want] of [['cardPay', 'cardPayAct'], ['cardBor', 'cardBorAct'], ['sharkPay', 'sharkPayAct'], ['sharkBor', 'sharkBorAct']]){
    await p.evaluate(at => { __bj.S.bankroll = 2800; __bj.openCashier(at); }, at); await p.waitForTimeout(200);
    check('opens ' + at, await vis(want), '');
  }
  // the day's costs open on their own
  await p.evaluate(() => __bj.openCashier('expTop')); await p.waitForTimeout(200);
  check('dailyCosts', (await vis('expList')) && !(await vis('cardBox')) && !(await vis('borrowH')) && (await p.innerText('#cashH')) === 'Daily costs', '');
  // no debts: plain
  await p.evaluate(() => { const S = __bj.S; S.card = 0; S.shark = 0; __bj.openCashier('borrowH'); }); await p.waitForTimeout(200);
  const g2 = await rows('borrowH');
  check('noDebts', g2.length === 4 && g2[1] === 'You owe $0' && !(await vis('cardPayAct')) && (await vis('cardBorAct')), g2);
  // no "can't pay" lines on the Credit screen (Mike, 2026-12-21: "Remove the can't pay lines from the Credit screen too")
  const bad = /Pay it, or the casino takes|Lose it and the game is over|or your parents lose their house/;
  await p.evaluate(() => { const S = __bj.S; S.line = { id:'marker', name:'a casino marker', limit:100000, rate:0 }; S.card = 40000; S.bankroll = 0; S.mDue = 1; S.mLate = 99; S.mStop = true; S.folks = 300000; delete S.pmLine; S.savings = 0; S.home = 0; __bj.openCashier('cardPay'); });
  await p.waitForTimeout(200);
  const t1 = await p.innerText('#cashSheet');
  check('noCantPayMarker', /Bounced|bounced/.test(t1) && /Your parents’ house/.test(t1) && !bad.test(t1), t1.slice(0, 1200));
  await p.evaluate(() => { const S = __bj.S; S.pmLine = { id:'pm' }; S.pm = 5000; S.pmStop = true; S.pmLate = 99; S.pmDue = 1; S.mStop = false; __bj.openCashier('pmPay'); });
  await p.waitForTimeout(200);
  const t2 = await p.innerText('#cashSheet');
  check('noCantPayParents', /Bounced/.test(t2) && !bad.test(t2), t2.slice(0, 1200));
  // nor in the money history: a bounced marker on your parents' house reads "$5,000 owed. Credit stopped" (Mike, 2026-12-21: "Yes")
  const hist = await p.evaluate(() => { const S = __bj.S; __bj.cashList().push({ t: Date.now(), s: S.session, a: 0, b: 0, k: 'pmbounce', amt: 5000 }); __bj.renderRecord(); return document.getElementById('recordSheet').textContent; });
  check('noCantPayHistory', /\$5,000 owed\. Credit stopped/.test(hist) && !/parents lose their house/.test(hist), (hist.match(/.{0,80}owed.{0,60}/g) || []).join(' | '));
  // nothing wider than the phone
  for (const W of [320, 390]){ await p.setViewportSize({ width: W, height: 800 }); await p.waitForTimeout(150);
    check('fits ' + W, await p.evaluate(() => { const pn = document.querySelector('#cashSheet .panel'); return pn.scrollWidth <= pn.clientWidth + 1; }), ''); }
  check('noErrors', !errs.length, errs);
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK');
  await b.close(); fs.unlinkSync(dir + '/cs-page.html'); process.exit(fails.length ? 1 : 0);
})();
