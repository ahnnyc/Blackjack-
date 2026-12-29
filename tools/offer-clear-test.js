// An offer comes to a clear table (Mike, 2026-12-14: "when you show me an offer, first clear the table of cards and comments.
// Display the offer, and then when that window goes away, the deal can happen", then "I press Deal"). Plays a real hand on a
// phone-size screen, offers something the moment it ends, and checks: the offer waits; meanwhile nothing can be bet or dealt;
// the cards, the result and the dealer's remark are gone before it shows; closing it leaves an empty table and no hand started.
// Also checks collectibles are drawn twice as often (COLL_WEIGHT, "show collectibles more often").
// And no repeats (Mike, 2026-12-15: "fix the repeated Rembrandt etching offers"): a new player's Guppy offers, drawn 300 times,
// never repeat within OFFER_FRESH, and when only a few things are left nothing comes twice in a row.
// Usage: node tools/offer-clear-test.js   (reads tools/game.html)
const { chromium } = require('playwright');
const url = require('./page')('oc-page.html', { hook: 'window.__bj = { get S(){ return S; }, get R(){ return R; }, OFFERS, LEVELS, availableOffers, fenceOffer, hideSheets, render, COLL_WEIGHT, drawOffer, OFFER_FRESH };', rules: { warn: false } });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(500);
  await p.evaluate(() => { __bj.S.bankroll = 1000; __bj.hideSheets(); __bj.render(); });
  // play one real hand
  await p.click('.chip.c25'); await p.click('#actions .betrow button:first-child');
  for (let i = 0; i < 100; i++){
    if (await p.evaluate(() => __bj.R && __bj.R.phase === 'done')) break;
    const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
    const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l));
    if (pick) await p.click(`#actions button:not([disabled]):text-is("${pick}")`).catch(() => {});
    await p.waitForTimeout(150);
  }
  const cigar = 'cigar';
  const t0 = await p.evaluate(id => { __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === id)); return { sheet: !document.getElementById('fenceSheet').hidden, cards: document.querySelectorAll('#table .card').length }; }, cigar);
  check('offerWaitsForTheTable', !t0.sheet && t0.cards > 0, t0);
  const bets = await p.evaluate(() => __bj.S.bet);
  await p.click('.chip.c25', { timeout: 500, force: true }).catch(() => {});
  await p.waitForTimeout(100);
  check('noBettingWhileClearing', await p.evaluate(() => __bj.S.bet) === bets && await p.evaluate(() => !__bj.S.round), await p.evaluate(() => __bj.S.bet));
  await p.waitForSelector('#fenceSheet:not([hidden])', { timeout: 6000 }).catch(() => {});
  await p.waitForTimeout(300);
  const t1 = await p.evaluate(() => ({ sheet: !document.getElementById('fenceSheet').hidden, cards: document.querySelectorAll('#table .card').length, said: !document.getElementById('dealerSay').hidden, result: !document.getElementById('banner').hidden }));
  check('offerOnAClearTable', t1.sheet && t1.cards === 0 && !t1.said && !t1.result, t1);
  await p.click('#fenceBtns button:has-text("No thanks")'); await p.waitForTimeout(600);
  const t2 = await p.evaluate(() => ({ round: !!__bj.S.round, cards: document.querySelectorAll('#table .card').length, sheet: [...document.querySelectorAll('.sheet')].some(s => !s.hidden) }));
  check('closedLeavesEmptyTableNoDeal', !t2.round && t2.cards === 0 && !t2.sheet, t2);
  await p.click('.chip.c25'); await p.click('#actions .betrow button:first-child'); await p.waitForTimeout(400);
  check('thenYouDeal', await p.evaluate(() => !!__bj.S.round || (__bj.R && __bj.R.phase !== 'done')), 0);
  // the draw: a collectible counts twice
  const w = await p.evaluate(() => { const S = __bj.S; S.round = null; S.stash = []; S.bankroll = 1e7; S.clubCard = 1; S.level = 2; S.gifted = 2; S.playPres = __bj.LEVELS[2].at;
    const l = __bj.availableOffers(); return { weight: __bj.COLL_WEIGHT, ok: l.every(x => x.o.kind === 'treat' || x.w === (x.o.rank === 2 ? 3 : 1) * (x.o.coll ? 2 : 1)), share: l.filter(x => x.o.coll).reduce((a, x) => a + x.w, 0) / l.reduce((a, x) => a + x.w, 0) }; });
  check('noCollectiblesInDraw', w.ok && w.share === 0, w);   // no things to buy since 2026-12-16
  // no repeats: a new Guppy with $1,000 and the card, as in the first hour
  const r = await p.evaluate(() => { const S = __bj.S; S.stash = []; S.bankroll = 1000; S.level = 0; S.gifted = 0; S.playPres = 0; S.presHigh = 0; S.offerSeen = [];
    const l = __bj.availableOffers(), ids = []; for (let i = 0; i < 300; i++) ids.push(__bj.drawOffer(l).id);
    let near = 0; ids.forEach((id, i) => { if (ids.slice(Math.max(0, i - Math.min(__bj.OFFER_FRESH, l.length - 1)), i).includes(id)) near++; });
    const two = l.slice(0, 2), pair = []; S.offerSeen = []; for (let i = 0; i < 20; i++) pair.push(__bj.drawOffer(two).id);
    const one = [__bj.drawOffer(l.slice(0, 1)).id, __bj.drawOffer(l.slice(0, 1)).id];
    return { choices: l.length, fresh: __bj.OFFER_FRESH, near, kinds: new Set(ids).size, first10: ids.slice(0, 10), pairOk: pair.every((id, i) => !i || id !== pair[i - 1]), one, saved: S.offerSeen.length }; });
  console.log('Guppy draw: ' + r.choices + ' things to offer; first ten offers: ' + r.first10.join(', '));
  // with fewer choices than the window (a Guppy has 5 since the collectibles went, 2026-12-16), each still waits for all the others
  check('noRepeatWithinSix', r.near === 0 && r.kinds === r.choices, r);
  check('twoLeftAlternate', r.pairOk, r);
  check('oneLeftStillOffered', r.one[0] === r.one[1] && r.saved <= r.fresh, r);
  check('noErrors', !errs.length, errs);
  await b.close();
  if (fails.length){ console.log('Failed: ' + fails.join(', ')); process.exit(1); }
})();
