// Shows and treats cost at least 1% of your chips; tips, rentals and hired people don't have to (Mike, 2026-12-26: "Set a minimum so
// offers scale with the player's bankroll", "1% is right, leave out tips, rentals and hired people"). When fewer than 7 cost that much,
// the dearest cheaper ones fill in. Nothing goes over a tenth. Usage: node tools/offer-floor-test.js
const { chromium } = require('playwright');
const url = require('./page')('floor-page.html', { hook: 'window.__bj = { get S(){ return S; }, LEVELS, OFFERS, OFFER_FLOOR, PEOPLE, availableOffers, drawOffer, spendable, rankNo };' });
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errs = [], fails = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts/, r => r.abort());
  const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  await p.goto(url); await p.waitForTimeout(1200);
  const rows = await p.evaluate(() => { const S = __bj.S, F = __bj.OFFER_FLOOR, share = F.share, out = [];
    Object.assign(S, { clubCard: { t: 1, fp: 0, up: 6 }, lineChecked: 2, gifted: 0, presHigh: 0, deals: {}, people: {}, tipped: {} });
    for (const rank of [0, 1, 2, 3, 4, 5]) for (const chips of [300, 1000, 3000, 10000, 50000, 250000, 1000000, 4000000, 20000000]){
      S.gifted = 0; S.presHigh = 0; S.playPres = __bj.LEVELS[rank].at + 1; S.bankroll = chips; S.offerSeen = []; S.offerRound = 0;
      const get = s => { F.share = s; const l = __bj.availableOffers().map(x => x.o); F.share = share; return { t: l.filter(o => o.kind === 'treat').map(o => o.price).sort((a, b) => a - b), rest: l.filter(o => o.kind !== 'treat').map(o => o.id).join() }; };
      const old = get(0), now = get(share), seq = []; for (let i = 0; i < 40; i++) seq.push(__bj.drawOffer(__bj.availableOffers()).id);
      out.push({ rank, got: __bj.rankNo(), chips, old, now, twice: seq.some((x, i) => i && x === seq[i - 1]) }); }
    return out; });
  const brief = l => l.map(x => [x.rank, x.chips, x.now.t[0], x.now.t.length]);
  const over = x => x.old.t.filter(v => v >= x.chips * 0.01);
  check('ranksSet', rows.every(x => x.got === x.rank), brief(rows.filter(x => x.got !== x.rank)));
  check('atLeastOnePercent', rows.every(x => over(x).length < 7 || x.now.t[0] >= x.chips * 0.01), brief(rows));
  check('nothingElseLost', rows.every(x => over(x).length < 7 || x.now.t.length === over(x).length), brief(rows));
  check('filledWithTheDearest', rows.every(x => over(x).length >= 7 || JSON.stringify(x.now.t) === JSON.stringify(x.old.t.slice(-7))), brief(rows));
  check('neverOverATenth', rows.every(x => x.now.t.every(v => v <= x.chips * 0.1)), brief(rows));
  check('tipsRentalsPeopleUntouched', rows.every(x => x.old.rest === x.now.rest) && rows.some(x => x.now.rest), rows.map(x => x.now.rest));
  check('neverTwiceInARow', rows.every(x => x.now.t.length < 2 || !x.twice), brief(rows.filter(x => x.twice)));
  check('noErrors', !errs.length, errs);
  for (const x of rows) if (process.env.SHOW) console.log(x.rank, x.chips, 'before', x.old.t.length, 'from', x.old.t[0], '| now', x.now.t.length, 'from', x.now.t[0]);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
