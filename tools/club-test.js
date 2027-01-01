// The players club card, earned by play (Mike, 2026-12-11: "we never charge for the club card - it's earned", "Set the card to
// whenever the player has reached $2k in bets. The card can be loaded with $500 in credit", "Chips to gamble with", "Don't show any
// offer until the offer for the club card"). Played through on a phone-size screen from a fresh game: nothing is offered (and the
// dealer only mentions the card) before $2,000 is bet; after the hand that reaches it the card arrives with $500 of free play and the
// no free item (the Ray-Bans went 2026-12-13); free play can be bet but not spent on offers, a lost bet uses it first; offers start afterward; the bank area and the
// Credit screen show it; a game that paid for the old club keeps it; the scarf no longer mentions credit (credit comes with rank since 2026-12-12).
// Usage: node tools/club-test.js [shotsdir]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('club-page.html', { hook: 'CARD_HOLD.on = true; window.__bj = { get S(){ return S; }, OFFERS, CARD, fenceOffer, fenceBuy, availableOffers, openCashier, hideSheets, render, applyMotion, prestige, dealerUpsell, cardUpgrade, rankNo, freePlay, spendable, cardBet, cardLeft };', rules: { warn: false } });
const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceSheet')).replace(/\n+/g, ' / ') : null;
  const shot = async n => { if (shots) await p.screenshot({ path: shots + '/' + n + '.png' }); };
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.settings.rules.stay = false; __bj.hideSheets(); });
  const ids = () => p.evaluate(() => __bj.availableOffers().map(x => x.o.id));
  const start = await p.evaluate(() => ({ chips: __bj.S.bankroll, bet: __bj.cardBet(), card: !!__bj.S.clubCard }));
  check('freshGame', start.chips === 3000 && start.bet === 0 && !start.card, start);
  // the dealer, before the card, mentions only the card
  const tips = await p.evaluate(() => [...Array(30)].map(() => __bj.dealerUpsell()));
  check('dealerTipsOnlyCard', tips.filter(Boolean).length === 1 && /Bet \$1,000 here and the players club card is yours — free\./.test(tips[0]), tips);   // once, then not again for 25 hands
  // one hand: bet, play it out, close any message; returns what happened
  const hand = async bet => {
    const before = await p.evaluate(bet => { __bj.hideSheets(); const S = __bj.S; S.bet = bet; __bj.render(); return { b: S.bankroll, fp: __bj.freePlay() }; }, bet);
    await p.click('#actions .betrow button:first-child');
    for (let j = 0; j < 300; j++){
      const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (labels.some(isChip) || labels.includes('Borrow')) break;
      if (!labels.length){ await p.waitForTimeout(40); continue; }
      const pick = ['No insurance', 'No thanks'].find(l => labels.includes(l)) || (labels.includes('Stand') ? 'Stand' : labels[0]);
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
    }
    await p.waitForTimeout(700);
    const after = await p.evaluate(() => { const S = __bj.S; return { b: S.bankroll, fp: __bj.freePlay(), n: S.hist ? 0 : null, bet: __bj.cardBet(), card: !!S.clubCard, offers: __bj.availableOffers().length }; });
    return { before, after, sheet: await sheet() };
  };
  // fresh game: bet $25 a hand at the 6-deck table (chips topped up if they run low) until the card arrives
  let award = null, early = [], hands = 0, betAtAward = 0;
  for (let i = 0; i < 70 && !award; i++){
    await p.evaluate(() => { const S = __bj.S; S.fenceLast = -1e9; if (S.bankroll < 300) S.bankroll = 1000; });   // offers as often as the game allows
    const h = await hand(25); hands++;   // $25 a hand: the $1,000 card (2026-12-15) comes on about the 40th
    if (h.sheet && /Your players club card/.test(h.sheet)){ award = h; betAtAward = h.after.bet; await shot('club-1-award'); break; }
    if (h.after.offers || (h.sheet && /No thanks|Buy for|Tip \$|Hire|Take it/.test(h.sheet))) early.push(h);
  }
  check('noOffersBeforeCard', early.length === 0 && hands > 1, early);
  check('cardAt1000', !!award && betAtAward >= 1000 && betAtAward - 25 * 3 < 1000, { betAtAward, hands });   // a split or double can add more than one bet
  check('awardSheet', /Your players club card/.test(award && award.sheet) && /\$500 of free play: chips to bet at the tables, never paid back/.test(award && award.sheet)
    && !/yours to keep/.test(award && award.sheet) && /People will start coming to you/.test(award && award.sheet)
    && /Free play can’t buy things/.test(award && award.sheet), award && award.sheet);
  const got = await p.evaluate(() => { const S = __bj.S, g = S.stash.find(x => x.oid === 'shirt'), c = S.cash.filter(x => x.k === 'freeplay'); return { fp: S.clubCard.fp, gift: g && { paid: g.paid, gift: g.gift }, entries: c.map(x => x.a) }; });
  check('cardContents', got.fp === 500 && !got.gift && got.entries.length === 1 && got.entries[0] === 500, got);
  // the award sheet: every text at least 16px, every text at least 4.5:1 against what's behind it
  const design = await p.evaluate(() => {
    const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return { L: 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]), a: m[3] == null ? 1 : m[3] }; };
    const bgOf = el => { const layers = []; for (let e = el; e; e = e.parentElement){ const c = getComputedStyle(e).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) layers.push(c); if (layers.length && lum(layers[layers.length - 1]).a === 1) break; } return layers; };
    const mix = layers => { let r = [0, 0, 0]; for (const c of layers.reverse()){ const m = c.match(/[\d.]+/g).map(Number), a = m[3] == null ? 1 : m[3]; r = r.map((v, i) => v * (1 - a) + m[i] * a); } return 'rgb(' + r.join(',') + ')'; };
    const out = [];
    document.querySelectorAll('#fenceSheet .panel *').forEach(e => {
      const t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(''); if (!t || !e.offsetParent || e.closest('[aria-hidden="true"]')) return;   // decoration, not text
      const cs = getComputedStyle(e), fg = lum(cs.color).L, bg = lum(mix(bgOf(e))).L, ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      if (parseFloat(cs.fontSize) < 16 || ratio < 4.5) out.push({ t: t.slice(0, 40), size: cs.fontSize, ratio: +ratio.toFixed(2) });
    });
    return out;
  });
  check('awardSheetReadable', design.length === 0, design);
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(600);
  const bank = await p.innerText('#bank'); await shot('club-2-bank');
  check('bankShowsFreePlay', /Free play \$500/.test(bank), bank);
  check('offersAfterCard', (await ids()).length > 0, await ids());
  // free play can't buy things: $600 of chips with $500 of free play leaves $100 to spend
  const buy = await p.evaluate(() => {
    const S = __bj.S; __bj.hideSheets(); S.bankroll = 600; S.clubCard.fp = 500; __bj.render();
    const o = __bj.OFFERS.find(x => x.id === 'v07');   // $73: more than half of $100, so not offered
    const offered = __bj.availableOffers().some(x => x.o.id === 'v07');
    const tip = __bj.OFFERS.find(x => x.id === 'mob'); const n = S.stash.length;
    __bj.fenceBuy(Object.assign({}, __bj.OFFERS.find(x => x.id === 'cigar'), { price: 150 }));   // $150: more than your own $100
    return { offered, spend: __bj.spendable(), chips: S.bankroll, bought: S.stash.length !== n || S.bankroll !== 600 };
  });
  check('freePlayCantBuy', !buy.offered && buy.spend === 100 && buy.chips === 600 && !buy.bought, buy);
  await p.evaluate(() => { const S = __bj.S; S.bankroll = 900; __bj.render(); __bj.fenceOffer(__bj.OFFERS.find(x => x.id === 'cigar')); }); await p.waitForTimeout(300);
  const offer = await sheet(); await shot('club-3-offer');
  check('offerShowsOwnCash', /Your cash: \$400/i.test(offer || ''), offer);
  await p.evaluate(() => __bj.hideSheets());
  // free play can be bet: all of it, at $250 a hand; a lost bet uses it first, a win leaves it
  let betOk = true, seen = [];
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.fence = false; S.bankroll = 500; S.clubCard.fp = 500; __bj.render(); });   // no offers mid-check: since 2026-12-14 collectibles come often enough to land over the Deal button
  for (let i = 0; i < 4; i++){
    const h = await hand(250); const net = h.after.b - h.before.b;
    const want = Math.max(0, Math.min(h.before.fp + Math.min(0, net), h.after.b));
    seen.push({ net, fp0: h.before.fp, fp1: h.after.fp, b1: h.after.b });
    if (Math.abs(h.after.fp - want) > 0.001) betOk = false;
    await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); if (S.bankroll < 250){ S.bankroll = 500; S.clubCard.fp = 500; } __bj.render(); });
  }
  check('freePlayBets', betOk, seen);
  await p.evaluate(() => { __bj.S.settings.rules.fence = true; });
  // the Credit screen
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.bankroll = 1340; S.clubCard.fp = 320; __bj.render(); __bj.openCashier(); }); await p.waitForTimeout(400);
  const cred = (await p.innerText('#borrowH')).replace(/\n+/g, ' / '); await shot('club-4-credit');
  check('creditShowsFreePlay', /Free play \/ .*\$320/.test(cred) && /For betting only; it can’t buy anything/.test(cred) && !/club credit|more to unlock/.test(await p.innerText('#cashSheet')), cred);
  // the dealer stops mentioning the card once you have it
  const tips2 = await p.evaluate(() => { __bj.hideSheets(); return [...Array(30)].map(() => __bj.dealerUpsell()).join(' | '); });
  check('dealerNoCardTipAfter', !/players club card/.test(tips2), tips2);
  // the scarf no longer says it unlocks credit: credit comes with rank (Mike, 2026-12-12: "Tie casino credit to rank.")
  await p.evaluate(() => { const S = __bj.S; S.line = null; S.presHigh = 0, S.playPres = 0; S.bankroll = 3000; __bj.render(); __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'suit')); }); await p.waitForFunction(() => !document.getElementById('fenceSheet').hidden && /scarf/i.test(document.getElementById('fenceSheet').innerText), null, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);   // an offer waits for the table to clear (2026-12-14)
  check('scarfNoUnlock', !/Unlocks|casino credit/.test(await sheet() || ''), await sheet());
  // each new rank upgrades the card: more free play only (Mike, 2026-12-11: "Yes" to the table); no free chips with it (Mike, 2026-12-14)
  const up0 = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.bankroll = 1000; S.clubCard.fp = 100; __bj.render(); return { up: S.clubCard.up, rank: __bj.rankNo() }; });
  check('cardStartsAtItsRank', up0.up === up0.rank && up0.rank === 0, up0);
  await p.evaluate(() => { __bj.S.presHigh = 0, __bj.S.playPres = 1000; __bj.render(); }); await p.waitForTimeout(400);   // Minnow
  for (let k = 0; k < 3 && await p.isVisible('#fenceSheet') && !/Your card is upgraded/.test(await sheet()); k++){ await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(400); }
  const upSheet = await sheet(); await shot('club-5-upgrade');
  const m = await p.evaluate(() => { const S = __bj.S; return { fp: S.clubCard.fp, up: S.clubCard.up, chips: S.bankroll, cups: S.stash.filter(x => x.oid === 'atiffcups').map(x => x.paid), rankGift: S.cash.filter(x => x.k === 'gift').map(x => x.a) }; });
  check('minnowUpgrade', m.fp === 600 && m.up === 1 && m.chips === 1500 && m.cups.length === 0 && !m.rankGift.length, m);
  check('upgradeSheet', /Your card is upgraded/.test(upSheet || '') && /You’re a Minnow now/.test(upSheet) && /\$500 more free play/.test(upSheet) && !/yours to keep/.test(upSheet), upSheet);
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.presHigh = 0, __bj.S.playPres = 25000; __bj.render(); __bj.hideSheets(); });   // three ranks at once: Barracuda, Swordfish, Shark
  const sh = await p.evaluate(() => { const S = __bj.S; return { fp: S.clubCard.fp, up: S.clubCard.up, gifts: ['brobe', 'bglass', 'cbill'].map(id => (S.stash.find(x => x.oid === id) || {}).paid) }; });
  check('sharkUpgrades', sh.fp === 600 + 1250 + 2500 + 12500 && sh.up === 4 && sh.gifts.every(v => v === undefined), sh);
  const again = await p.evaluate(() => { const S = __bj.S, f = S.clubCard.fp; __bj.render(); return S.clubCard.fp === f; });
  check('upgradeOnce', again, '');
  // a game that paid for the old club has the card (offers continue) and gets no free play
  const old = await p.evaluate(() => { const S = __bj.S; delete S.clubCard; S.club = { t: 1, bet: 0, paid: 1 }; S.bankroll = 3000; __bj.render(); return { offers: __bj.availableOffers().length, fp: __bj.freePlay() }; });
  check('oldClubKept', old.offers > 0 && old.fp === 0, old);
  const oldUp = await p.evaluate(() => { const S = __bj.S; S.gifted = 4; __bj.render(); __bj.cardUpgrade(); const a = { fp: S.clubCard && S.clubCard.fp, up: S.clubCard && S.clubCard.up };
    S.presHigh = 0, S.playPres = 250000; __bj.render(); __bj.hideSheets(); a.whaleFp = S.clubCard.fp; return a; });
  check('oldClubNoBackPay', oldUp.fp === 0 && oldUp.up === 4 && oldUp.whaleFp === 125000, oldUp);   // then the Whale upgrade as normal
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
