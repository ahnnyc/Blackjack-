// The players club (Mike, 2026-12-11: "they can join the player's club ... $1,000 buys $2,000 in casino credit, and you get a free
// gift - sunglasses", then "Make the chips theirs to keep as reward for playing at the casino"). Played through on a phone-size
// screen: the club is offered only when $1,000 is at most half your chips; joining costs $1,000, gives the Ray-Bans free and starts
// the count; the Credit screen says how much more to bet; after $5,000 of real hands the $2,000 lands in your chips with a message;
// the old players club card is no longer offered but a game that has it keeps it; the Ray-Bans are no longer sold on their own;
// the scarf says "Unlocks $10,000 of casino credit".
// Usage: node tools/club-test.js [shotsdir]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('club-page.html', { hook: 'FIRST_DAY_HOLD.on = true; window.__bj = { get S(){ return S; }, get history(){ return history; }, OFFERS, CLUB, fenceOffer, availableOffers, openCashier, hideSheets, render, applyMotion, prestige, rankPct, borrow, cardLeft };', rules: { warn: false } });
const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500); await p.click('#bankStart'); await p.waitForTimeout(400);
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceSheet')).replace(/\n+/g, ' / ') : null;
  const shot = async n => { if (shots) await p.screenshot({ path: shots + '/' + n + '.png' }); };
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.stay = false; __bj.hideSheets(); });
  const ids = () => p.evaluate(() => __bj.availableOffers().map(x => x.o.id));
  // offered only once $1,000 is at most half your chips
  await p.evaluate(() => { __bj.S.bankroll = 1999; });
  check('notOfferedUnder2000', !(await ids()).includes('club'), await ids());
  await p.evaluate(() => { __bj.S.bankroll = 2000; });
  const at2000 = await ids();
  check('offeredAt2000', at2000.includes('club'), at2000);
  check('rayBansNotSoldAlone', !at2000.includes('shirt') && !at2000.includes('storecard'), at2000);
  // the offer card
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'club'))); await p.waitForTimeout(400);
  const card = await sheet(); await shot('club-1-offer');
  check('offerCard', /Join the players club/.test(card) && /\$1,000/.test(card) && /A free pair of Ray-Ban Wayfarers, yours to keep/.test(card)
    && /\$2,000 of club credit, yours to keep: no interest, never paid back/.test(card) && /Paid into your chips once you’ve bet \$2,000 in all after joining/.test(card) && /Join for \$1,000/.test(card), card);
  const p0 = await p.evaluate(() => __bj.prestige());
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(500);
  const joined = await p.evaluate(() => { const S = __bj.S, g = S.stash.find(x => x.oid === 'shirt'); return { chips: S.bankroll, club: S.club, gift: g && { paid: g.paid, gift: g.gift }, p: __bj.prestige(), msg: document.getElementById('msg').textContent }; });
  check('joined', joined.chips === 1000 && joined.club && joined.club.bet === 0 && joined.gift && joined.gift.paid === 0 && joined.gift.gift, joined);
  check('feeCountsTowardRank', joined.p > p0, { p0, p1: joined.p });
  check('notOfferedAgain', !(await ids()).includes('club'), '');
  // bet through real hands at $250; look at the Credit screen part way
  await p.evaluate(() => { __bj.S.bankroll = 8000; __bj.render(); });
  let paidSheet = null, hands = 0, chipsBefore = 0;
  for (let i = 0; i < 40 && !paidSheet; i++){
    chipsBefore = await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; if (S.bankroll < 1000) S.bankroll = 8000; S.bet = 250; __bj.render(); return S.bankroll; });
    await p.click('#actions button:has-text("Deal")'); hands++;
    for (let j = 0; j < 300; j++){
      const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (labels.some(isChip) || labels.includes('Borrow')) break;
      if (!labels.length){ await p.waitForTimeout(40); continue; }
      const pick = ['No insurance', 'No thanks'].find(l => labels.includes(l)) || (labels.includes('Stand') ? 'Stand' : labels[0]);
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
    }
    await p.waitForTimeout(700);
    const s = await sheet(); if (s && /club credit is paid/.test(s)) paidSheet = s;
    if (i === 3){
      await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier(); }); await p.waitForTimeout(300);
      await p.evaluate(() => document.getElementById('cardBox').scrollIntoView({ block: 'start' })); await p.waitForTimeout(150);
      const note = await p.innerText('#clubNote'), left = await p.evaluate(() => __bj.CLUB.need - __bj.S.club.bet);
      await shot('club-2-progress');
      check('progressShown', note === 'Players club: bet $' + left.toLocaleString('en-US') + ' more to unlock your $2,000. It’s yours to keep.', note);
      await p.evaluate(() => __bj.hideSheets());
    }
  }
  await shot('club-3-paid');
  const after = await p.evaluate(() => { const S = __bj.S, c = S.cash.filter(x => x.k === 'club'); return { club: S.club, entries: c.map(x => x.a), bet: S.club.bet }; });
  check('paidAfter2000', !!paidSheet && after.club.paid && after.bet >= 2000 && after.bet - 250 < 2000 && after.entries.length === 1 && after.entries[0] === 2000, { paidSheet, after, hands });
  check('paidMessage', /You’ve bet \$2,000 since you joined the players club, so your \$2,000 of club credit is now in your chips\. It’s yours to keep\./.test(paidSheet || ''), paidSheet);
  await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier(); }); await p.waitForTimeout(300);
  check('creditScreenSaysPaid', (await p.innerText('#clubNote')) === 'Players club: your $2,000 of club credit was paid into your chips.', await p.innerText('#clubNote'));
  await p.evaluate(() => document.getElementById('cardBox').scrollIntoView({ block: 'start' })); await shot('club-4-credit-after');
  // a game that already has the old players club card keeps it and can borrow on it
  const old = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.line = { id:'storecard', name:'a players club card', limit:2000, rate:0.015 }; S.card = 0; __bj.render(); return __bj.cardLeft(); });
  check('oldCardStillWorks', old > 0, old);
  // the scarf (and the other credit things) say what they unlock
  await p.evaluate(() => { const S = __bj.S; S.line = null; S.playPres = 1200; S.bankroll = 3000; __bj.render(); __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'suit')); }); await p.waitForTimeout(300);
  check('scarfUnlocks', /Unlocks \$10,000 of casino credit/.test(await sheet() || ''), await sheet());
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
