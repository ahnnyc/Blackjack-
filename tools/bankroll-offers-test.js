// Offers follow your bankroll and your luck. Checks: nothing dearer than a tenth of your chips (Mike, 2026-12-25: "The offer shouldn't be
// more than around 10% of their earnings"); an offer comes only right after a win that makes two or more in a row, not every time, and
// each needs a fresh run (Mike, same day); a rich Barracuda is offered dearer experiences from higher ranks; an experience counts by its
// price toward rank with no cap, and a cheap one keeps its minimum. Usage: node tools/bankroll-offers-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, noSheets(){ queueSheet = () => {}; }, hideSheets, render, OFFERS, LEVELS, fenceAfterHand, winRun, get history(){ return history; }, availableOffers, rankRange, rankValue, prestige };\n";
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
    S.clubCard = S.clubCard || {}; S.clubCard.have = true;
    S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.people = {}; S.peoplePres = {}; S.deals = {}; S.tipped = {};
    S.playPres = L[2].at; S.presHigh = 0; S.gifted = 0; S.table = 1;   // a Barracuda at the 4-deck table ($100 to $5,000 since 2026-12-19)
    S.bankroll = 50000; const rich = __bj.availableOffers().filter(x => x.o.kind === 'treat');
    S.bankroll = 3000; const poor = __bj.availableOffers().filter(x => x.o.kind === 'treat');
    const villa = __bj.OFFERS.find(o => o.id === 'h45'), comedy = Object.assign({}, __bj.OFFERS.find(o => o.id === 'comedy'), { price: 30 });
    return { villaPrice: villa.price, rank: __bj.S && L[2].name, hasCard: typeof hasCard,
      richMax: Math.max(...rich.map(x => x.o.price)), richHigher: rich.some(x => x.o.rank > 2), richTop: rich.sort((a, b) => b.w - a.w)[0].o.price,
      poorMax: Math.max(...poor.map(x => x.o.price)),
      villa: __bj.rankRange(villa.price, __bj.prestige(), villa), comedy: __bj.rankRange(comedy.price, __bj.prestige(), comedy),
      gap: L[3].at - L[2].at };
  });
  // play out made-up results: a letter a hand, w win, l loss, t tie; the share of 400 tries in which an offer came right after the last one
  const runs = await p.evaluate(async () => { const S = __bj.S, H = __bj.history, out = {};
    S.settings.rules.motion = false; S.settings.rules.fence = true; S.settings.rules.dealerTalk = false; S.bankroll = 50000;
    __bj.noSheets();   // count the offers without showing each card
    for (const [name, tail] of Object.entries({ one: 'lw', two: 'lww', tie: 'lwtw', broken: 'wwl', afterTie: 'lwwt', loses: 'lll' })){ let came = 0;
      const seq = 'llllllll' + tail;   // 8 hands since the last offer first (OFFER_GAP, 2026-12-25)
      for (let i = 0; i < 400; i++){ S.fenceLast = H.length;
        for (const [k, c] of [...seq].entries()){ H.push({ t: 1, s: S.session, b: S.bankroll, d: [], h: [], w: 25, n: c === 'w' ? 25 : c === 'l' ? -25 : 0, tb: 0 }); S.fenceSeen = k < seq.length - 1 ? H.length : -1; }
        const was = S.fenceLast; __bj.fenceAfterHand(); if (S.fenceLast !== was) came++; }
      out[name] = came / 400; }
    return out; });
  check('onlyOnARun', runs.one === 0 && runs.broken === 0 && runs.afterTie === 0 && runs.loses === 0, runs);
  check('twoWinsButNotAlways', [runs.two, runs.tie].every(x => x > 0.58 && x < 0.82), runs);
  check('richSeesHigherRanks', r.richHigher && r.richMax <= 5000 && r.richMax >= 2500, { max: r.richMax });
  check('richWeightsDear', r.richTop >= 2500, r.richTop);
  check('poorCappedAtTenth', r.poorMax <= 3000 / 10, r.poorMax);
  check('villaScales', Math.abs(r.villa.base - r.villaPrice * 0.855) < 0.01 && Math.abs(r.villa.hi - 2 * r.villaPrice * 0.855) < 0.01, r.villa);   // even per dollar since 2026-12-19
  check('cheapEarnsItsPrice', Math.abs(r.comedy.base - 30 * 0.855) < 0.01 && r.comedy.hi < r.gap * 0.03, r.comedy);   // no free minimum for a cheap one (Mike, 2026-12-28: "fix the loophole")
  check('noErrors', !errors.length, errors);
  await b.close(); fs.unlinkSync(dir + '/bo-page.html');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
