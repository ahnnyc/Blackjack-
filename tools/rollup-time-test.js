// A purchase's points roll-up, from the first number until the rank bar stands still, never takes longer than 8 seconds, and never less
// than 2 (Mike, 2026-12-26: "it could go as short as 2 seconds, but it shouldn't go longer than 8 seconds"). Buys an offer made to give
// 0.4% to 65% of the way, and times what is on screen. Usage: node tools/rollup-time-test.js
const { chromium } = require('playwright');
const url = require('./page')('rt-page.html', { hook: 'window.__bj = { Sound, get S(){ return S; }, OFFERS, LEVELS, fenceOffer, hideSheets, render, prestige };\nrankRange = () => { const r = rankNo(), v = Math.round((LEVELS[r + 1].at - LEVELS[r].at) * window.__share); return { base: v, lo: v, hi: v }; };' });
(async () => {
  const b = await chromium.launch(), fails = [], errs = [];
  const one = async share => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage();
    await p.route(/fonts/, r => r.abort()); p.on('pageerror', e => errs.push(e.message)); await p.goto(url); await p.waitForTimeout(1000);
    await p.evaluate(share => { window.__share = share; const S = __bj.S, L = __bj.LEVELS; S.settings.rules.dealerTalk = false; S.bankroll = 1e6; S.gifted = S.level = 2; S.lineChecked = 2; S.clubCard = { t: 1, fp: 0, up: 6 };
      S.playPres = L[2].at + Math.round((L[3].at - L[2].at) * 0.1); __bj.render(); __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'comedy')); }, share);
    await p.waitForTimeout(600);
    await p.evaluate(() => { window.__p0 = __bj.prestige(); window.__k0 = __bj.Sound.count.tick || 0; window.__a = 0; window.__z = 0; let was = '';
      const look = () => { const now = performance.now(), n = document.getElementById('rbN').textContent + document.getElementById('rbFill').getBoundingClientRect().width.toFixed(1);
        if (!__a && !document.getElementById('reveal').hidden) __a = now; if (__a && n !== was) __z = now; was = n; requestAnimationFrame(look); }; look(); });
    await p.click('#fenceBtns button.take'); await p.waitForTimeout(12000);
    const r = await p.evaluate(() => ({ s: (__z - __a) / 1000, gain: __bj.prestige() - __p0, ticks: (__bj.Sound.count.tick || 0) - __k0, end: +document.getElementById('rbN').textContent.split('/')[0].replace(/\D/g, ''), now: Math.round(__bj.prestige()) })); await p.close();
    const ok = r.s >= 2 && r.s <= 8 && r.gain > 0 && r.end === r.now && r.ticks >= 1 && r.ticks <= 8;
    console.log((ok ? 'PASS ' : 'FAIL ') + share * 100 + '% of the way: ' + r.s.toFixed(2) + ' s, +' + r.gain + ' prestige, ' + r.ticks + ' upticks' + (ok ? '' : ' ' + JSON.stringify(r))); if (!ok) fails.push(share);
  };
  const q = [0.004, 0.01, 0.03, 0.05, 0.08, 0.2, 0.65]; await Promise.all([1, 2, 3].map(async () => { while (q.length) await one(q.shift()); }));   // three at a time, so the timing stays true
  if (errs.length) fails.push('errors ' + errs.join(' / ')); await b.close(); require('fs').unlinkSync(__dirname + '/rt-page.html');
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); process.exit(fails.length ? 1 : 0);
})();
