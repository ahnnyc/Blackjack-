// The casino's marker works like a real one (Mike, 2026-11-30): no interest and no fee; what you owe falls due at the end
// of the next game day after you first borrow (one day since 2026-12-06; it was 7); the day before, a reminder; on the day, the casino cashes it from your chips;
// if your chips can't cover it, it bounces (credit stopped, one more day to pay); then the casino takes your chips and
// your things at half what they're worth (what you paid unless it has moved), gives back anything over, and keeps the credit stopped until you owe nothing.
// Borrowing and paying back go through the real Loans screen buttons; days pass through the game's own end-of-day code.
// Usage: node tools/marker-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, get msg(){ return msgOverride; }, hideSheets, render, applyMotion, openCashier, fenceOffer, OFFERS, cardLeft, cardRate, handsThisGame, stayAfterHand, renderStoryCredit, get history(){ return history; }, get queued(){ return sheetQueue.length; } };\n";
fs.writeFileSync(dir + '/mk-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;").replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/mk-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  const shot = async n => { if (shots && await p.isVisible('#fenceSheet')) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/mk-' + n + '.png' }); };
  const st = () => p.evaluate(() => { const S = __bj.S; return { card: S.card, chips: S.bankroll, due: S.mDue, late: S.mLate, stop: !!S.mStop, stash: S.stash.map(x => x.item) }; });
  const closeAll = async () => { for (let i = 0; i < 6; i++){ await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(450); if (!(await p.isVisible('#fenceSheet'))) break; } };
  // play up to hand `to` (one end-of-day check per hand, as after a real hand), collecting every message that shows
  const playTo = async to => { const seen = [];
    await p.evaluate(to => { const S = __bj.S, H = __bj.history; const last = H[H.length - 1] || { s: S.session, t: Date.now() };
      while (H.filter(r => r.s === S.session).length < to) H.push({ ...last, s: S.session, t: Date.now() }); __bj.stayAfterHand(); }, to);
    for (let i = 0; i < 6; i++){ await p.waitForTimeout(700); const s = await sheet(); if (!s) break; seen.push(s); out['_last'] = s; await shot(to + '-' + i); await p.evaluate(() => __bj.hideSheets()); }
    return seen; };
  const borrow = async amt => { await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier('cardBor'); document.getElementById('cardBorAct').hidden = false; }); await p.waitForTimeout(300);   // the fold is shown even when stopped, to read the button
    await p.fill('#cardInput', String(amt)); await p.dispatchEvent('#cardInput', 'input');
    const label = await p.innerText('#cardBorrow'), dis = await p.isDisabled('#cardBorrow'); if (!dis) await p.click('#cardBorrow'); await p.waitForTimeout(400); return { label, dis }; };
  const payBack = async amt => { await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier('cardPay'); }); await p.waitForTimeout(300); await p.fill('#cardPayIn', String(amt)); await p.dispatchEvent('#cardPayIn', 'input');
    await p.click('#cardPay'); await p.waitForTimeout(400); };
  const ledger = async () => { await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier('cardH'); }); await p.waitForTimeout(300); const l = (await p.$$eval('#cardLedger .er', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()))); return l; };

  await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.fence = true; S.settings.rules.stay = false; S.presHigh = 0, S.playPres = 3000000; S.bankroll = 1000; S.line = null; S.card = 0; S.deals = {}; S.stash = []; S.staySeen = 0; __bj.hideSheets(); __bj.render(); __bj.hideSheets(); });
  await closeAll();

  // 1. the offer says no interest, no fee, and when it's due
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'openmarker'))); await p.waitForTimeout(900);
  const offer = await sheet(); await shot('0-offer');
  check('offerTerms', /CREDIT LINE \/ \$305,000 \/ INTEREST \/ None \/ WHAT YOU GET \/ No fee \/ Due tomorrow, from your chips \/ Your savings and your house back \$305,000\. Can’t pay\? The casino takes them/.test(offer || '') && !/%/.test(offer || ''), offer);
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(600); await closeAll();

  // 2. borrowing: no fee, the due date set, said as you borrow, on the statement
  // the open marker is backed by your things (2026-12-08): a $200,000 yacht lets you borrow $100,000
  const yacht = () => p.evaluate(() => { __bj.S.stash = [{ id:'y1', oid:'yacht', item:'a yacht', art:'🛥️', paid:200000 }]; });
  await yacht();
  const b1 = await borrow(20000);
  check('noFeeButton', b1.label === 'Borrow $20,000', b1.label);
  check('borrowedNoFee', JSON.stringify(await st()).includes('"card":20000') && (await st()).due === 2, await st());
  check('saysDue', /Due after hand 150\.$/.test(await p.evaluate(() => __bj.msg)), await p.evaluate(() => __bj.msg));
  const led1 = await ledger();
  check('ledgerDue', led1.includes('Due after hand 150') && !led1.some(x => /Interest|fee/i.test(x)), led1);
  await p.evaluate(() => { __bj.hideSheets(); }); await p.waitForTimeout(300);
  // borrowing more later the same game doesn't move the date
  await p.evaluate(() => __bj.hideSheets()); await playTo(40);
  await borrow(5000);
  check('moreSameDate', (await st()).due === 2 && (await st()).card === 25000, await st());

  // 3. no interest at the end of a day, and 4. the reminder: the day before it's due
  const d7 = await playTo(75);
  check('noInterest', (await st()).card === 25000 && !d7.some(s => /Interest/.test(s)), d7);
  check('reminder', d7.some(s => /^Your marker is due tomorrow \| You owe \$25,000 on your open marker\. It’s due at the end of tomorrow \(after hand 150\), when the casino cashes it from your chips\.$/.test(s)), d7);

  // 5. due, with chips to cover it: cashed
  await p.evaluate(() => { __bj.S.bankroll = 50000; });
  const d8 = await playTo(150);
  check('cashed', d8.some(s => /^End of day 2 \| Your marker came due\. The casino cashed it: \$25,000 taken from your chips\. You owe nothing on it now\.$/.test(s)), d8);
  check('cashedState', JSON.stringify(await st()) === JSON.stringify({ card: 0, chips: 25000, due: null, late: null, stop: false, stash: ['a yacht'] }), await st());
  const led2 = await ledger();
  check('ledgerPaid', led2.includes('Paid back −$25,000') && led2.includes('You owe $0'), led2);

  // 6. borrow again; due, without the chips: it bounces
  await borrow(40000);
  check('newClock', (await st()).due === 4, await st());
  await p.evaluate(() => { const S = __bj.S; S.bankroll = 5000; S.stash = [{ id:'a1', oid:'x', item:'a painting', art:'🖼️', paid:30000 }, { id:'a2', oid:'y', item:'a gold watch', art:'⌚', paid:10000 }, { id:'a3', oid:'z', item:'a hat', art:'🎩', paid:100 }]; });
  const d16 = await playTo(300);
  check('bounced', d16.some(s => /^Your marker bounced \| Your marker for \$40,000 came due, and you have \$5,000 in chips\. The casino has stopped your credit\. \/ • Pay it back by the end of tomorrow \(after hand 375\)\. \/ • If you don’t, the casino takes your chips, then your things, your savings and your house, to cover it\.$/.test(s)), d16);
  check('stopped', (await st()).stop && (await p.evaluate(() => __bj.cardLeft())) === 0, await st());
  const b2 = await borrow(1000);
  check('cantBorrowWhileStopped', b2.dis === true, b2);
  const led3 = await ledger();
  check('ledgerBounced', led3.includes('Left to borrow Stopped') && led3.includes('Bounced. Pay it back after hand 375'), led3);
  await payBack(1000);
  check('partPayStaysStopped', (await st()).card === 39000 && (await st()).stop, await st());

  // 7. a day later, still unpaid: the casino collects chips, then things, most valuable first; what they don't cover was
  // backed by your parents' house, so the casino takes it and the game is over (Mike, 2026-12-16)
  // (since 2026-12-16 your savings and house come before your parents' house, which is in only once you put it up: set that here)
  await p.evaluate(() => { const S = __bj.S; S.savings = 0; S.home = 0; S.folks = 300000; });
  await playTo(375);
  const dead = await p.evaluate(() => ({ dead: __bj.S.dead, text: document.getElementById('deadText').innerText, art: document.getElementById('deadArt').innerText, shown: !document.getElementById('deadSheet').hidden }));
  check('houseTaken', !!dead.dead && dead.dead.house === true && dead.dead.owed === 14950 && dead.art.toLowerCase() === 'your parents lost their house'
    && /^Your marker for \$39,000 bounced, and you didn’t pay it\. The casino took your \$4,000 in chips, a painting, a gold watch and a hat \(\$20,050\), your savings and your house, but you still owed \$14,950\. Your parents’ house backed that, so the casino took it\.$/.test(dead.text), dead);
  await shot('house-taken');
  // the rest goes on from a stopped marker, as before the house: the game is put back as it was
  await p.evaluate(() => { const S = __bj.S; S.dead = null; S.card = 14950; S.bankroll = 0; S.mDue = 4; S.mLate = 5; S.mStop = true; S.stash = []; document.getElementById('deadSheet').hidden = true; __bj.render(); });
  const led4 = await ledger();
  check('ledgerStopped', led4.includes('Left to borrow Stopped'), led4);
  // the Credit screen (it replaced Your story's credit part, 2026-12-03) says the borrowing has stopped
  check('creditSaysStopped', led4.includes('Left to borrow Stopped'), led4);
  // paying it all back opens the credit again
  await p.evaluate(() => { __bj.S.bankroll = 20000; });
  await payBack(14950);
  check('paidOff', /Your marker is paid off\.$/.test(await p.evaluate(() => __bj.msg)) && JSON.stringify(await st()) === JSON.stringify({ card: 0, chips: 5050, due: null, late: null, stop: false, stash: [] }), [await p.evaluate(() => __bj.msg), await st()]);
  await yacht();
  const b3 = await borrow(1000);
  check('borrowAgain', !b3.dis && (await st()).card === 1000, b3);

  // 8. collecting more than you owe: the extra comes back as chips
  await p.evaluate(() => { const S = __bj.S; S.card = 10000; S.mDue = 5; S.mStop = true; S.mLate = 6; S.bankroll = 0; S.stash = [{ id:'a4', oid:'x', item:'a painting', art:'🖼️', paid:30000 }]; });
  const d19 = await playTo(450);
  check('changeBack', d19.some(s => /It gave you back \$5,000, the amount over what you owed\. \/ • You owe nothing on it now, and your credit is open again\./.test(s)) && JSON.stringify(await st()) === JSON.stringify({ card: 0, chips: 5000, due: null, late: null, stop: false, stash: [] }), [d19, await st()]);

  // 9. a game saved before markers fell due: owing on a marker with no date gets one, counted from now
  await p.evaluate(() => { const S = __bj.S; S.line = { id:'marker2', name:'a bigger casino marker', limit:1000000, rate:0.009 }; S.card = 30000; delete S.mDue; delete S.mStop; delete S.mLate; __bj.stayAfterHand(); });
  check('oldSaveClock', (await st()).due === 8 && (await p.evaluate(() => __bj.cardRate())) === 0, await st());

  // 10. an ordinary card is untouched: interest and fee as before, no due date
  // (since 2026-12-12 the gold card lends against your things too: a $10,000 thing backs this $1,000)
  await p.evaluate(() => { const S = __bj.S; S.line = { id:'gold', name:'a gold card', limit:50000, rate:0.012 }; S.card = 0; S.bankroll = 1000; S._stash0 = S.stash; S.stash = (S.stash || []).concat([{ id:'g10', oid:'x10', item:'a thing', art:'🎁', paid:10000 }]); __bj.stayAfterHand(); });
  const b4 = await borrow(1000);
  await p.evaluate(() => { const S = __bj.S; S.stash = S._stash0; delete S._stash0; });
  check('cardKeepsFee', b4.label === 'Borrow $1,000 (+$50 fee)' && (await st()).card === 1050 && (await st()).due == null, [b4, await st()]);

  // 11. the reminder warns when your chips won't cover it
  await p.evaluate(() => { const S = __bj.S; S.line = { id:'openmarker', name:'an open marker', limit:1e12, rate:0.006 }; S.card = 5000; S.bankroll = 300; S.mStop = false; S.mLate = null; S.mDue = 8; });
  const d20 = await playTo(525);
  check('reminderShort', d20.some(s => /^Your marker is due tomorrow \| .* \/ You have \$300 in chips\. If that can’t cover it, the marker bounces and your credit is stopped\. \/ \$5,000 of it is on your (savings|house|savings and your house|parents’ house)\.$/.test(s)), d20);
  out.errors = errs; out.fails = fails; delete out._last; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/mk-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
