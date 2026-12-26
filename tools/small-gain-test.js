// However small the gain, the points roll up after a purchase (Mike, 2026-12-22: "It should always animate a little bit").
// Buys a cheap offer at every rank below the top and checks the number starts at +0, passes through what lies between, lands
// on the gain with one flash and one uptick, and that the points under the rank bar count up too. With Animations off it
// simply appears. An offer gives at least 2.25% of the way since 2026-12-25 (4.5 times the points), so a gain under one percent is
// made for the test (tiny: 0.4% of the way). Usage: node tools/small-gain-test.js
const { chromium } = require('playwright');
const url = require('./page')('small-gain-page.html', { hook: 'window.__bj = { Sound, get S(){ return S; }, OFFERS, LEVELS, fenceOffer, hideSheets, render, applyMotion, prestige };\nconst _sr = startReveal; startReveal = function (...a){ window.__rv = a; return _sr.apply(this, a); };\nconst _rr = rankRange; rankRange = function (...a){ if (!window.__tiny) return _rr.apply(this, a); const r = rankNo(), v = Math.round((LEVELS[r + 1].at - LEVELS[r].at) * 0.004); return { base: v, lo: v, hi: v }; };' });
(async () => {
  const b = await chromium.launch(), fails = [], errs = [], seenPct = new Set();
  const run = async (rank, id, motion, tiny) => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage();
    await p.route(/fonts/, r => r.abort()); p.on('pageerror', e => errs.push(e.message)); await p.goto(url); await p.waitForTimeout(1000);
    await p.evaluate(([rank, id, motion, tiny]) => { window.__tiny = !!tiny; const S = __bj.S, L = __bj.LEVELS; S.settings.rules.motion = motion; S.settings.rules.dealerTalk = false; __bj.applyMotion(); S.bankroll = 1e7; S.gifted = rank; S.level = rank; S.lineChecked = 2; S.clubCard = { t: 1, fp: 0, up: 6 };
      S.playPres = L[rank].at + Math.round((L[rank + 1].at - L[rank].at) * 0.301); __bj.render(); __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === id)); }, [rank, id, motion, tiny]);
    await p.waitForTimeout(600);
    await p.evaluate(() => { window.__t = []; window.__bar = new Set(); window.__p0 = __bj.prestige(); window.__k0 = __bj.Sound.count.tick || 0; window.__bl = 0;
      const look = () => { const n = document.querySelector('#reveal:not([hidden]) .rv-n'); if (n){ if (__t[__t.length - 1] !== n.textContent) __t.push(n.textContent); if (n.classList.contains('blip')) __bl = 1; } __bar.add(document.getElementById('rbN').textContent); requestAnimationFrame(look); }; look(); });
    await p.click('#fenceBtns button.take'); await p.waitForTimeout(5500 + 1000 * await p.evaluate(() => Math.max(0, (window.__rv ? __rv[0] : 0) - 1)));   // the count, the flight into the bar, then the bar (2026-12-24)
    const r = await p.evaluate(() => ({ pct: window.__rv && __rv[0], gain: __bj.prestige() - __p0, t: __t, bar: __bar.size, barEnd: document.getElementById('rbN').textContent, now: __bj.prestige(), ticks: (__bj.Sound.count.tick || 0) - __k0, blip: __bl })); await p.close();
    const num = s => +s.replace(/\D/g, ''), v = r.t.map(num), end = v[v.length - 1] === r.gain && num(r.barEnd.split('/')[0]) === r.now;
    const ok = motion ? (!tiny || r.pct === 0) && v[0] === 0 && end && v.every((x, i) => !i || x > v[i - 1]) && v.length >= Math.min(r.gain + 1, 8) && r.bar >= Math.min(r.gain + 1, 8) && r.ticks === Math.min(8, Math.max(1, r.pct)) && r.blip
      : v.length === 1 && end && r.ticks === 0;
    if (motion) seenPct.add(r.pct);
    console.log((ok ? 'PASS ' : 'FAIL ') + `rank ${rank} ${id} motion ${motion}: ${r.pct}% of the way, +${r.gain} pts, ${v.length} numbers shown, bar ${r.bar}, upticks ${r.ticks}` + (ok ? '' : ' ' + JSON.stringify(r))); if (!ok) fails.push(rank + id);
  };
  await Promise.all([[0, 'cigar', true], [1, 'cigar', true], [2, 'comedy', true], [3, 'comedy', true], [4, 'comedy', true], [5, 'comedy', true], [2, 'comedy', false], [2, 'comedy', true, true], [4, 'comedy', true, true]].map(a => run(...a)));
  if (!seenPct.has(0)) fails.push('no case under one percent');
  if (errs.length) fails.push('errors ' + errs.join(' / '));
  await b.close(); require('fs').unlinkSync(__dirname + '/small-gain-page.html');
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); process.exit(fails.length ? 1 : 0);
})();
