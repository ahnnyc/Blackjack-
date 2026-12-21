// The money side, after the rank rework: the $1,000 start, prestige from play, Guy's rank offers (a thing, a deal,
// a home, a credit line), borrowing on a line, interest once a day, the daily bills and the sponsor, the juice man
// (cut, taking stuff, the grave), out of chips, leaving town, the Stuff cards, and the books adding up.
// Usage: node tools/cg-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get history(){ return history; }, OFFERS, fenceOffer, stayBill, sponsorDay, prestige, minBet, rankNo, availableOffers, hideSheets, openStuff, render, applyMotion, stayAfterHand, debtsAfterHand }; FEATURES.sponsors = true;   /* these checks cover the sponsor, which is on hold in the game */\nRANK_LUCK.roll = () => 2 / 3;   // the rank roll fixed at what offers gave before the range (2026-12-05); tools/rank-range-test.js tests the roll\n";
fs.writeFileSync(dir + '/cg-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;").replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const isChip = l => /^(5|25|100|500|1K|5K|25K|100K)$/.test(l);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/cg-page.html'); await p.waitForTimeout(1500);
  const out = {}; const fails = [];
  const check = (name, ok, got) => { out[name] = got; if (!ok) fails.push(name); };
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.textContent('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  const closeAll = async () => { for (let k = 0; k < 8; k++) { await p.waitForTimeout(350); if (!(await p.isVisible('#fenceSheet'))) break; await p.evaluate(() => __bj.hideSheets()); } };
  const books = () => p.evaluate(() => { const S = __bj.S, H = __bj.history.filter(r => r.s === S.session), sess = S.sessions.find(x => x.s === S.session);
    const sum = sess.start + H.reduce((a, r) => a + r.n, 0) + S.cash.filter(c => c.s === S.session).reduce((a, c) => a + c.a, 0); return Math.abs(sum - S.bankroll) < 0.01; });
  const playHand = async () => {
    for (let k = 0; k < 20 && await p.evaluate(() => __bj.S.bet < __bj.minBet()); k++){ await p.click('#actions .chip:not([disabled])'); await p.waitForTimeout(40); }
    await p.click('#actions button:has-text("Deal")');
    for (let i = 0; i < 300; i++) {
      const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (labels.some(isChip) || labels.includes('Borrow') || labels.includes('See what happened')) break;
      if (!labels.length) { await p.waitForTimeout(40); continue; }
      const pick = ['No insurance', 'No thanks'].find(l => labels.includes(l)) || (labels.includes('Stand') ? 'Stand' : labels[0]);
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
      if (await p.isVisible('#warnOk')) await p.click('#warnOk');
    }
    await p.waitForTimeout(900);
  };
  // 1) the start
  check('welcome', await p.evaluate(() => __bj.S.bankroll === 1000), await p.evaluate(() => __bj.S.bankroll));   // no opening card since 2026-12-21: straight to the table with $1,000
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.S.fenceLast = 1e9; });
  await playHand(); await closeAll();
  const s1 = await p.evaluate(() => ({ bank: __bj.S.bankroll, pres: __bj.S.playPres, min: __bj.minBet(), level: document.getElementById('levelBtn').textContent,
    won: __bj.history[__bj.history.length - 1].n > 0, right: __bj.S.play.right === __bj.S.play.all }));
  // a $25 bet at Guppy (the $5 minimum until 2026-12-19): 1/100 of the $1,000 gap to Minnow (2026-12-14: Minnow inside the first hour; it was 1/150, and 1/300 for "Two hours"), then (Mike, 2026-12-12: "Both,
  // wrong moves earn nothing.") twice that for a win, nothing after a wrong move, all over 1.2155: $16.45 won, $8.23 not, $0 wrong
  // 1/90 since 2026-12-16 (no things to buy, so play moves the rank faster): $18.28 won, $9.14 not
  s1.want = !s1.right ? 0 : s1.won ? 18.28 : 9.14;
  check('prestigeFromPlay', s1.pres === s1.want && s1.min === 25 && s1.level === 'Guppy', s1);
  // 2) a store card from Guy, then borrowing on it through the real cashier
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'storecard'))); await p.waitForSelector('#fenceSheet:not([hidden])', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);   // an offer waits for the table to clear (2026-12-14)
  check('creditOffer', /^Players club card \| ◆ \/ .+ \/ CREDIT LINE \/ \$2,000 \/ INTEREST \/ 1\.5% \/ a day \/ WHAT YOU GET \/ Borrow up to \$2,000 whenever you like \/ 5% fee on each withdrawal$/.test(await sheet() || ''), await sheet());
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300);
  // taking the line opens the cashier with the whole line filled in, and only amounts you can borrow on offer
  check('cashierOpensFilled', (await p.isVisible('#cashSheet')) && (await p.inputValue('#cardInput')) === '1904' && (await p.textContent('#cardH')) === 'Casino credit' && (await p.textContent('#cardSub')) === 'Your players club card'
    && JSON.stringify(await p.$$eval('#cardPresets button', bs => bs.map(x => x.textContent))) === '["+$1,000","All $1,904"]',
    { open: await p.isVisible('#cashSheet'), filled: await p.inputValue('#cardInput'), head: await p.textContent('#cardH'), sub: await p.textContent('#cardSub'), presets: await p.$$eval('#cardPresets button', bs => bs.map(x => x.textContent)) });
  check('feeOnButton', (await p.textContent('#cardBorrow')) === 'Borrow $1,904 (+$95 fee)', await p.textContent('#cardBorrow'));
  await p.fill('#cardInput', '1000'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(500); await closeAll();
  const s2 = await p.evaluate(() => ({ bank: __bj.S.bankroll, owed: __bj.S.card }));
  check('borrowed', s2.owed === 1050, s2);   // $1,000 plus the 5% cash-advance fee
  // 3) things bought while your chips still cover what you owe count in full (bought outright with borrowed money they don't: tools/debt-chips-test.js)
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'shirt'))); await p.waitForSelector('#fenceSheet:not([hidden])', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);   // an offer waits for the table to clear (2026-12-14)
  check('shirtOffer', /^Ray-Ban Wayfarers \| ◆ \/ [^/]+ \/ PRICE \/ \$191 \/ YOUR CASH \/ \$[\d,]+(\.\d\d)? \/ WHAT YOU GET \/ Worth \d+ to \d+ pts toward Minnow( \/ Earns you a players club card \(\$2,000\))? \/ Yours to keep$/.test(await sheet() || ''), await sheet());   // the offer card (2026-12-11)
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(500); await closeAll();
  const s3 = await p.evaluate(() => ({ prestige: __bj.prestige(), stash: __bj.S.stash.map(x => x.item) }));
  check('shirtCountsLater', s3.prestige === Math.floor(s1.pres + 43.57) &&   // the hand's play (above) plus the sunglasses' $43.57 (2026-12-10: 1% to 10% by price); the $1,050 owed is covered by the chips still in hand (2026-11-30), so the $191 sunglasses count in full
    s3.stash.includes('a pair of Ray-Ban Wayfarers'), s3);
  await p.click('#openCredit'); await p.waitForTimeout(200); await p.fill('#cardPayIn', '1050'); await p.dispatchEvent('#cardPayIn', 'input'); await p.click('#cardPay'); await p.waitForTimeout(500); await closeAll();
  check('books', await books(), await books());   // start + hands + borrowing, paying back and buying (before the test sets any amounts by hand)
  check('shirtCountsWhenPaid', (await p.evaluate(() => __bj.prestige())) === Math.floor(s1.pres + 43.57), await p.evaluate(() => __bj.prestige()));
  // with no debts, a thing says what it does for you in words: how much closer to the next rank, and what that rank gets you
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'shirt'))); await p.waitForSelector('#fenceSheet:not([hidden])', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);   // an offer waits for the table to clear (2026-12-14)
  check('shirtBenefit', /^Ray-Ban Wayfarers \| ◆ \/ [^/]+ \/ PRICE \/ \$191 \/ YOUR CASH \/ \$[\d,]+(\.\d\d)? \/ WHAT YOU GET \/ Worth \d\d to \d\d pts toward Minnow( \/ Earns you a players club card \(\$2,000\))? \/ Yours to keep$/.test(await sheet() || '') && !/where you can get/.test(await sheet() || ''), await sheet());   // no next-rank perks (Mike, 2026-12-11); 2% or 3% at the low end, by how far the first hands moved the bar (twice as far since "Two hours", 2026-12-12)
  { const rb = await p.evaluate(() => { return { lbl: document.getElementById('levelBtn').getAttribute('aria-label'), n: document.getElementById('rbN').textContent, fill: document.getElementById('rbFill').style.width, from: document.getElementById('levelBtn').textContent, to: document.getElementById('rbTo').textContent, inBar: !!document.querySelector('#levelPct #levelBtn') }; });
    const pts = Math.round(await p.evaluate(() => __bj.prestige())), pc = Math.floor(pts / 10);   // the play and the shirt, out of the 1,000 points to Minnow (in points since Mike, 2026-12-19)
    check('rankBarUnderBadge', rb.inBar && rb.lbl === 'Rank: Guppy, ' + pts + ' of 1,000 pts toward Minnow' && rb.n === pts + ' / 1,000 pts' && new RegExp(pc + '%').test(rb.fill) && rb.from === 'Guppy' && rb.to === 'Minnow', rb); }
  await p.evaluate(() => __bj.hideSheets());
  // 4) a deal: the weekly meal deal makes meals free for a week
  await p.evaluate(() => { __bj.S.bankroll = 2000; __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'mealdeal')); }); await p.waitForTimeout(200);
  check('dealOffer', /Saves \$55 on your meals this week/.test(await sheet() || ''), await sheet());
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300); await closeAll();
  await p.evaluate(() => { __bj.S.settings.rules.stay = true; __bj.S.day = { ok: 0, all: 0, bills: 0 }; __bj.stayBill(2, 1); }); await p.waitForTimeout(200);
  check('mealFree', / \/ Your (dinner|supper), on your weekly food court pass \/ [^|]+ \/ FREE \/ Nothing taken from your chips\.$/.test(await sheet() || ''), await sheet());
  await closeAll();
  // 5) the room on a friend's couch is free; once the deal is gone a meal is charged; no sponsor below Shark
  await p.evaluate(() => { __bj.S.deals = {}; __bj.S.day = { ok: 0, all: 0, bills: 0 }; __bj.stayBill(3, 1); }); await p.waitForTimeout(200);
  check('couchFree', /A night on a friend’s couch: free/.test(await sheet() || ''), await sheet()); await closeAll();
  await p.evaluate(() => { __bj.S.day = { ok: 0, all: 0, bills: 0 }; __bj.stayBill(2, 1); }); await p.waitForTimeout(200);
  const billed = await p.evaluate(() => __bj.S.day.bills);
  check('mealBilled', billed === 11, billed); await closeAll();
  await p.evaluate(() => { __bj.S.day = { ok: 98, all: 100, bills: 100 }; __bj.sponsorDay(1); }); await p.waitForTimeout(300);
  check('noSponsorBelowShark', (await sheet()) === null, await sheet()); await closeAll();
  // at Shark the sponsor pays 75% for good play, nothing for bad
  const pp = await p.evaluate(() => __bj.S.playPres);
  await p.evaluate(() => { __bj.S.presHigh = 0, __bj.S.playPres = 30000; __bj.S.day = { ok: 98, all: 100, bills: 100 }; __bj.sponsorDay(1); }); await p.waitForTimeout(300);
  check('sponsorPays', /Your sponsor, an energy drink, pays \$75/.test(await sheet() || ''), await sheet()); await closeAll();
  await p.evaluate(() => { __bj.S.day = { ok: 80, all: 100, bills: 100 }; __bj.sponsorDay(2); }); await p.waitForTimeout(300);
  check('sponsorWithholds', /nothing today/.test(await sheet() || ''), await sheet()); await closeAll();
  await p.evaluate(pp => { __bj.S.presHigh = 0, __bj.S.playPres = pp; }, pp);
  // 6) interest once a day on what you owe
  await p.evaluate(() => { const S = __bj.S, H = __bj.history; S.card = 1000; const last = H[H.length - 1]; while (H.filter(r => r.s === S.session).length < 149) H.push({ ...last, t: Date.now() }); S.staySeen = 149; S.settings.rules.stay = false; });
  await playHand(); await closeAll();
  check('dailyInterest', (await p.evaluate(() => __bj.S.card)) === 1015, await p.evaluate(() => __bj.S.card));
  // 7) no minimum by rank: a Barracuda at the 6-deck table can bet the table's $25
  await p.evaluate(() => { __bj.S.card = 0; __bj.S.presHigh = 0, __bj.S.playPres = 5000; __bj.render(); }); await closeAll();
  check('rankMinimum', (await p.evaluate(() => [__bj.rankNo(), __bj.minBet()])).join() === '2,25', await p.evaluate(() => [__bj.rankNo(), __bj.minBet()]));
  check('limitsSign', /\$25–\$250/.test(await p.textContent('#limitsV')), await p.textContent('#limitsV'));
  // 8a) the juice man would rather lend: when you can't pay his cut he offers a rescue loan at 2% a hand more
  // (a Barracuda's $10,000: debt no longer pulls the rank down, so he lends at your rank; it was a Minnow's $2,500 before 2026-12-12, "My rank dropped. It should never drop.")
  await p.evaluate(() => { const S = __bj.S; S.stash = []; S.card = S.line.limit; S.shark = 2000; S.sharkRescues = 0; S.sharkNext = __bj.history.filter(x => x.s === S.session).length + 1; S.bankroll = 60; __bj.render(); });
  await playHand(); await p.waitForTimeout(500);
  const rescue = await sheet(), rb = await p.$$eval('#fenceBtns button', bs => bs.map(b => b.textContent));
  check('rescueOffered', /^A bridge loan \| You can’t pay his \$400 interest\. He’ll lend it to you at 6% a hand\. Say no and he hurts you\.$/.test(rescue || '') && rb.join('|') === 'Cover his interest: $400|His interest plus $10,000 to play with|His interest plus your casino credit ($2,000)|No thanks', [rescue, rb]);
  const bank0 = await p.evaluate(() => __bj.S.bankroll);
  await p.click('#fenceBtns button:has-text("Cover his interest")'); await p.waitForTimeout(400);
  const after = await p.evaluate(() => ({ owe: __bj.S.shark, n: __bj.S.sharkRescues, bank: __bj.S.bankroll }));
  check('rescueTaken', after.owe === 2400 && after.n === 1 && after.bank === bank0, [after, bank0]);
  // 8) cut off after two loans (a bridge loan, then a steeper one): he hurts you, matched to what you owe, and the game is
  // over. But first he takes your things for his cut (Mike, 2026-12-03: "if the juice man needs money and you run out, he
  // automatically takes your stuff"): a gold watch ($8,000, counted at $2,000) covers his $800 cut, and the $1,200 over comes off.
  await p.evaluate(() => { const S = __bj.S; S.shark = 2000; S.sharkRescues = 2; S.sharkNext = __bj.history.filter(x => x.s === S.session).length + 1; S.bankroll = 60; S.stash = [{ id: 'z', oid: 'watch', item: 'a gold watch', art: '⌚', paid: 8000 }]; __bj.render(); });
  await playHand(); await p.waitForTimeout(1500);
  const took = await p.evaluate(() => ({ stash: __bj.S.stash.length, shark: __bj.S.shark, dead: !!__bj.S.dead, text: [...document.querySelectorAll('.sheet:not([hidden]) .panel')].map(e => e.innerText.replace(/\s+/g, ' ')).join(' | ') }));
  check('juiceTakesThings', took.stash === 0 && took.shark === 800 && !took.dead && /took a gold watch, counted at a quarter of what you paid \(\$2,000\)/.test(took.text), took);
  // with nothing left to take, cut off: he hurts you
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.shark = 2000; S.sharkRescues = 2; S.sharkNext = __bj.history.filter(x => x.s === S.session).length + 1; S.bankroll = 60; S.stash = []; __bj.render(); });
  await closeAll(); await playHand(); await p.waitForTimeout(2500);
  check('grave', /You owed him \$2,000\. He breaks both your hands\./.test(await p.textContent('#deadText')) && await p.isVisible('#deadSheet'), await p.textContent('#deadText'));
  // 9) start over from game over: the opening message, everything wiped
  await p.click('#deadStart'); await p.waitForTimeout(400); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  const s9 = await p.evaluate(() => ({ bank: __bj.S.bankroll, owed: __bj.S.card + __bj.S.shark, line: __bj.S.line, stash: __bj.S.stash.length, pres: __bj.prestige(), session: __bj.S.session }));
  check('freshGame', s9.bank === 1000 && s9.owed === 0 && !s9.line && s9.stash === 0 && s9.pres === 0 && s9.session === 2, s9);
  // 10) out of chips with no credit: leave town or borrow from the shark
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.S.fenceLast = 1e9; });
  for (let k = 0; k < 30; k++) { await p.evaluate(() => { __bj.S.bankroll = 25; __bj.render(); }); await playHand(); if (await p.isVisible('#fenceSheet')) break; }
  const ob = await p.$$eval('#fenceBtns button', bs => bs.map(b => b.textContent));
  check('outOfChips', /^Out of chips \| Leave town and you lose:/.test(await sheet() || '') && ob.join('|') === 'Leave town|Go to the juice man', [await sheet(), ob]);
  out.errors = errs; out.fails = fails;
  console.log(JSON.stringify(out, null, 1)); await b.close();
  if (fails.length || errs.length) process.exit(1);
})();
