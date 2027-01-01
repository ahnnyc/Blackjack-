// Situations (they replaced the offers, 2027-01-01) don't repeat until the whole level has come up, and at least 8 hands pass between two
// (Mike, 2026-12-25: "The same offers seem to repeat and come up often"). Usage: node tools/no-repeat-test.js
const { chromium } = require('playwright');
const url = require('./page')('norep-page.html', { hook: 'let shown = []; showSit = t => { S.sitSeen = [sitId(t)].concat(S.sitSeen || []); shown.push([history.length, sitId(t)]); }; queueSheet = f => f(); fenceFree = () => true;\nwindow.__bj = { get S(){ return S; }, get shown(){ return shown; }, set shown(v){ shown = v; }, history, LEVELS, SITS, fenceAfterHand, rankNo };' });
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errs = [], fails = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts/, r => r.abort());
  const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  await p.goto(url); await p.waitForTimeout(1200);
  const g = await p.evaluate(() => { const S = __bj.S; S.playPres = __bj.LEVELS[1].at + 1; S.bankroll = 2500; Object.assign(S, { clubCard: { t: 1, fp: 0, up: 6 }, gifted: 0, presHigh: 0 }); S.sitSeen = []; S.settings.rules.fence = true; __bj.history.length = 0; S.fenceLast = 0; S.fenceSeen = 0; __bj.shown = [];
    for (let i = 0; i < 6000; i++){ __bj.history.push({ s: S.session, n: Math.random() < .47 ? 1 : -1, w: 25, t: 1, b: 2500, d: [], h: [] }); __bj.fenceAfterHand(); }
    const at = __bj.shown.map(x => x[0]), d = at.slice(1).map((x, i) => x - at[i]); const ids = __bj.shown.map(x => x[1]), lvl = __bj.SITS.M.length; return { level: lvl, first: new Set(ids.slice(0, lvl)).size, near: ids.some((x, i) => ids.slice(Math.max(0, i - lvl + 3), i).includes(x)), offers: at.length, min: Math.min(...d), avg: 6000 / at.length }; });
  check('wholeLevelBeforeARepeat', g.first === g.level && !g.near, g); check('eightHandsApart', g.min >= 8, g); check('aboutOneIn15', g.avg > 11 && g.avg < 19, g); check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
