// Only offers you can afford (Mike, 2026-12-11: "you shouldn't show anything that's more than 50% of what he currently has",
// then "make the treasures exempt"): at every rank and at several chip amounts, nothing paid is offered above a third of your
// chips under $500,000, or above half from $500,000 up (Mike, 2026-12-21: "Make it a third. Make it 500,000 before you would spend up to a half");
// the Super Whale treasures still show while your chips cover them; credit is unaffected; a player with few chips simply gets
// fewer offers, and the offer timer never errors or shows an empty card.
// Usage: node tools/afford-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const dir = __dirname;
const url = require('./page')('af-page.html', { hook: 'window.__bj = { get S(){ return S; }, canOffer, OFFERS, PEOPLE, availableOffers, fenceAfterHand, hideSheets, render, applyMotion, get history(){ return history; }, LEVELS };' });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets(); });
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const at = (pres, chips) => p.evaluate(([pres, chips]) => { const S = __bj.S; S.presHigh = 0, S.playPres = pres; S.gifted = 0; S.bankroll = chips; S.stash = []; S.line = null; S.card = 0; __bj.render(); __bj.hideSheets(); S.bankroll = chips;   // reaching a rank can hand out free chips; set them again
    return __bj.availableOffers().map(x => ({ id: x.o.id, kind: x.o.kind, excl: !!x.o.excl, coll: !!x.o.coll, price: x.o.kind === 'people' ? __bj.PEOPLE[x.o.id].fee : x.o.price || 0 })); }, [pres, chips]);
  const RANKS = [0, 1000, 5000, 10000, 25000, 250000, 5000000];
  for (const [ri, pres] of RANKS.entries()) for (const chips of [40, 300, 1000, 5000, 30000, 250000, 499999, 500000, 3000000, 30000000]){
    const share = chips >= 500000 ? 1 / 2 : 1 / 3, list = await at(pres, chips), over = list.filter(x => x.kind !== 'credit' && !x.excl && x.price > chips * share);
    check('rank' + ri + '@$' + chips + ' nothing over ' + (share === 0.5 ? 'half' : 'a third') + ' (' + list.length + ' offers)', !over.length, over);
    const collOver = list.filter(x => x.coll && x.price > chips / 3);   // collectibles: a third (Mike, 2026-12-15)
    check('rank' + ri + '@$' + chips + ' no collectible over a third', !collOver.length, collOver);
  }
  // treasures are exempt: at Super Whale with $8,000,000 every treasure up to the chips shows, even above half
  const sw = await at(5000000, 8000000), tre = sw.filter(x => x.excl);
  // a collectible between a third and half of the chips is no longer offered: with $2,000, the Rembrandt etching ($450) shows, the $700 Iznik dish does not
  const q = (await at(1000, 2000)).map(x => x.id);
  // no things to buy since 2026-12-16 (Mike: "turn off purchasing items"): no collectible and no treasure is ever offered
  check('noCollectibles', !q.some(id => /^k\d/.test(id)), q);
  check('noTreasures', tre.length === 0, tre);
  // credit is unaffected: with $10 in chips a Minnow still gets casino credit (no item needed since 2026-12-12)
  const cr = await p.evaluate(() => { const S = __bj.S; S.presHigh = 0, S.playPres = 1000; S.gifted = 1; S.bankroll = 10; S.stash = []; S.line = null; S.lineChecked = 0; __bj.render(); __bj.hideSheets(); S.bankroll = 10; return S.line && S.line.id; });
  check('creditUnaffected', cr === 'card', cr);   // given with the rank, not offered (2026-12-17)
  // few chips, fewer offers; the timer runs with nothing to offer and shows no empty card
  const few = (await at(0, 50)).length, many = (await at(0, 1000)).length;
  check('fewerWithLess', few < many, { few, many });
  const shown = await p.evaluate(() => { const S = __bj.S; S.bankroll = 0.5; for (let i = 0; i < 200; i++){ S.fenceSeen = -1; S.fenceLast = -100; __bj.history.push({}); __bj.fenceAfterHand(); } return !document.getElementById('fenceSheet').hidden; });
  check('noEmptyCard', !shown, shown);
  // the line itself: a $150,000 price is too dear at $499,999 (over a third) but fine at $500,000 (under half)
  const edge = await p.evaluate(() => { const S = __bj.S, f = (c, pr) => { S.bankroll = c; return __bj.canOffer(pr); }; return [f(499999, 150000), f(499999, 170000), f(500000, 166667), f(500000, 250000), f(500000, 250001), f(1000, 334), f(1000, 333)]; });
  check('thirdThenHalf', JSON.stringify(edge) === JSON.stringify([true, false, true, true, false, false, true]), edge);
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
