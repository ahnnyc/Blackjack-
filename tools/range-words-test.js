// The rank range on a purchase never reads backwards (Mike, 2026-12-18: "Laugh factory offer shows wrong rank percentage.
// 1 to 0 percent"). On the first day, just short of Minnow, the Laugh Factory's top roll reached the next rank and its
// percent was read on that rank's bar, so the message said "out of a possible 1% to 0%". Buys it at every point in the
// last stretch before Minnow, at the lowest roll, and checks no message has a range whose top is below its bottom, and
// that the range names Minnow where the top roll could make you one. Fails on the old game.
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const url = require('./page')('rw-page.html', { hook: "window.__bj = { get S(){ return S; }, hideSheets, offer: id => OFFERS.find(o => o.id === id), LEVELS, prestige, RANK_LUCK, rankRange, rangeWords, fenceBuy };" });
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext()).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(1200);
  const out = await p.evaluate(() => { const S = __bj.S, L = __bj.LEVELS, o = __bj.offer('comedy'); let backwards = 0, named = 0, could = 0, n = 0, said = 0;
    for (let k = 1; k < 300; k++){
      __bj.hideSheets(); S.round = null; S.playPres = L[1].at - k; S.presHigh = null; S.bankroll = 1e7; S.usedPaid = 0; S.rankBonus = 0; S.stash = []; S.card = 0; S.shark = 0; S.debtSpend = 0; S.gifted = 0; S.level = 0;   // a buy that reached Minnow keeps the rank (no day-1 hold since 2026-12-20): start each one a Guppy
      __bj.RANK_LUCK.roll = () => 0;
      const p0 = __bj.prestige(), rr = __bj.rankRange(o.price, p0, o), reach = p0 + rr.lo < L[1].at - 1 && p0 + rr.hi >= L[1].at + 1;   // the top roll reaches Minnow, the bottom one doesn't
      const words = __bj.rangeWords(rr, false, p0, o.price); __bj.fenceBuy(o); const msg = document.getElementById('msg').textContent; n++; if (/possible|could have/i.test(msg)) said++;   // the range is worked out but never shown (2026-12-22)
      const m = words.match(/^(\d+) to (\d+) prestige/); if (m && +m[1] > +m[2]) backwards++;
      if (reach){ could++; if (/up to Minnow/.test(words)) named++; }
    } return { n, said, backwards, could, named }; });
  console.log(JSON.stringify({ ...out, errors: errs }));
  const ok = out.backwards === 0 && out.said === 0 && out.could > 0 && out.named === out.could && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL'); await b.close(); fs.unlinkSync(dir + '/rw-page.html'); process.exitCode = ok ? 0 : 1;
})();
