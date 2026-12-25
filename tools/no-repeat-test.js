// Offers don't repeat until everything else your chips cover has been offered, and at least 8 hands pass between two of them
// (Mike, 2026-12-25: "The same offers seem to repeat and come up often"). Usage: node tools/no-repeat-test.js
const { chromium } = require('playwright');
const url = require('./page')('norep-page.html', { hook: 'let shown = []; fenceOffer = o => shown.push([history.length, o.id]); queueSheet = f => f(); fenceFree = () => true;\nwindow.__bj = { get S(){ return S; }, get shown(){ return shown; }, set shown(v){ shown = v; }, history, LEVELS, availableOffers, drawOffer, fenceAfterHand, rankNo };' });
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errs = [], fails = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts/, r => r.abort());
  const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  await p.goto(url); await p.waitForTimeout(1200);
  const r = await p.evaluate(() => { const S = __bj.S, out = []; Object.assign(S, { clubCard: { t: 1, fp: 0, up: 6 }, lineChecked: 2, gifted: 0, presHigh: 0, deals: {} });
    for (const [rank, chips] of [[0, 500], [0, 1000], [1, 2500], [3, 15000], [5, 1000000]]){ S.playPres = __bj.LEVELS[rank].at + 1; S.bankroll = chips; S.offerSeen = []; S.offerRound = 0;
      const n = __bj.availableOffers().length, seq = []; for (let i = 0; i < n * 4; i++) seq.push(__bj.drawOffer(__bj.availableOffers()).id);
      const rounds = [0, 1, 2, 3].map(k => new Set(seq.slice(k * n, k * n + n)).size); out.push({ rank, chips, n, rounds, twice: seq.some((x, i) => i && x === seq[i - 1]) }); }
    return out; });
  check('firstRoundAllDifferent', r.every(x => x.n > 1 && x.rounds[0] === x.n), r);
  check('laterRoundsToo', r.every(x => x.rounds.every(k => k === x.n)), r);
  check('neverTwiceInARow', r.every(x => !x.twice), r);
  const g = await p.evaluate(() => { const S = __bj.S; S.playPres = __bj.LEVELS[1].at + 1; S.bankroll = 2500; S.offerSeen = []; S.settings.rules.fence = true; __bj.history.length = 0; S.fenceLast = 0; S.fenceSeen = 0; __bj.shown = [];
    for (let i = 0; i < 6000; i++){ __bj.history.push({ s: S.session, n: Math.random() < .47 ? 1 : -1, w: 25, t: 1, b: 2500, d: [], h: [] }); __bj.fenceAfterHand(); }
    const at = __bj.shown.map(x => x[0]), d = at.slice(1).map((x, i) => x - at[i]); return { offers: at.length, min: Math.min(...d), avg: 6000 / at.length }; });
  check('eightHandsApart', g.min >= 8, g); check('aboutOneIn15', g.avg > 11 && g.avg < 19, g); check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
