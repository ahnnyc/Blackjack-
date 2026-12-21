// Offers and rank gain follow your bankroll (Mike, 2026-12-18: "He should get offered more with having more money and less to
// none when he's close to broke", "Have the cost and rank growth potential scale to players bankroll"). Checks: no offers under
// 10 minimum bets; offers come faster with more chips; a rich Barracuda is offered dearer experiences from higher ranks; an
// experience counts 20 cents per dollar toward rank with no cap, and a cheap one keeps the old range. Usage: node tools/bankroll-offers-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, OFFERS, LEVELS, offerPace, availableOffers, rankRange, rankValue, prestige };\n";
fs.writeFileSync(dir + '/bo-page.html', '<!doctype html><html><head><meta charset=utf8></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + dir + '/bo-page.html'); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const S = __bj.S, L = __bj.LEVELS; __bj.hideSheets();
    S.clubCard = S.clubCard || {}; S.clubCard.offerAt = null; S.clubCard.have = true;
    S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.people = {}; S.peoplePres = {}; S.deals = {}; S.tipped = {};
    S.playPres = L[2].at; S.presHigh = 0; S.gifted = 0; S.table = 1;   // a Barracuda at the 4-deck table ($100 to $5,000 since 2026-12-19)
    const at = chips => { S.bankroll = chips; return __bj.offerPace(); };
    const pace = { broke: at(990), floor: at(1000), mid: at(5000), rich: at(50000), richer: at(500000) };
    S.bankroll = 50000; const rich = __bj.availableOffers().filter(x => x.o.kind === 'treat');
    S.bankroll = 1000; const poor = __bj.availableOffers().filter(x => x.o.kind === 'treat');
    const villa = __bj.OFFERS.find(o => o.id === 'palacevilla'), comedy = __bj.OFFERS.find(o => o.id === 'comedy');
    return { pace, rank: __bj.S && L[2].name, hasCard: typeof hasCard,
      richMax: Math.max(...rich.map(x => x.o.price)), richHigher: rich.some(x => x.o.rank > 2), richTop: rich.sort((a, b) => b.w - a.w)[0].o.price,
      poorMax: Math.max(...poor.map(x => x.o.price)),
      villa: __bj.rankRange(villa.price, __bj.prestige(), villa), comedy: __bj.rankRange(comedy.price, __bj.prestige(), comedy),
      gap: L[3].at - L[2].at };
  });
  check('brokeNoOffers', r.pace.broke === null, r.pace.broke);
  check('floorSlow', r.pace.floor && r.pace.floor.gap === 10 && Math.abs(r.pace.floor.chance - 0.25) < 1e-9, r.pace.floor);
  check('richFast', r.pace.rich && r.pace.rich.gap === 4 && r.pace.rich.chance === 0.5, r.pace.rich);
  check('midBetween', r.pace.mid.gap < 10 && r.pace.mid.gap > 4, r.pace.mid);
  check('richerCapped', r.pace.richer.gap === 4, r.pace.richer);
  // a third of your chips under $500,000 (Mike, 2026-12-21): $50,000 reaches $16,666 (the $10,000 experiences, no $25,000 villa), $1,000 reaches $333
  check('richSeesHigherRanks', r.richHigher && r.richMax <= 50000 / 3 && r.richMax >= 10000, { max: r.richMax });
  check('richWeightsDear', r.richTop >= 10000, r.richTop);
  check('poorCappedAtThird', r.poorMax <= 1000 / 3, r.poorMax);
  check('villaScales', Math.abs(r.villa.base - 25000 * 0.21) < 0.01 && Math.abs(r.villa.hi - 2 * 25000 * 0.21) < 0.01, r.villa);   // even per dollar since 2026-12-19
  check('cheapGetsMinimum', Math.abs(r.comedy.lo - r.gap * 0.005) < 0.01 && Math.abs(r.comedy.base - r.gap * 0.005) < 0.01, r.comedy);   // 0.5% minimum (2026-12-19)
  check('noErrors', !errors.length, errors);
  await b.close(); fs.unlinkSync(dir + '/bo-page.html');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
