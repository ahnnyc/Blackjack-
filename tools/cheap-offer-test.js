// A cheap offer gives only what its price earns (Mike, 2026-12-28: "fix the loophole"), bought on the real offer card at every level.
// Usage: node tools/cheap-offer-test.js [folder for pictures]
const { chromium } = require('playwright');
const url = require('./page')('cheap-page.html', { hook: 'window.__bj = { get S(){ return S; }, OFFERS, LEVELS, LOT, SPEND_RATE, RANK_LUCK, POINTS_SAY, pointsKind, rankRange, rollRank, fenceOffer, prestige, hideSheets, render };' });
const shots = process.argv[2];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 797 } }), errs = [], bad = [], seen = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1000);
  await p.evaluate(() => { const G = __bj; window.setUp = (r, c, u) => { G.hideSheets(); G.S.settings.rules.motion = false; Object.assign(G.S, { clubCard: { t: 1, fp: 0, up: 6 }, deals: {}, people: {}, peoplePres: {}, tipped: {}, stash: [], usedPaid: 0, rankBonus: 0, gifted: r, level: r, presHigh: 0, playPres: G.LEVELS[r].at + 1, bankroll: c }); G.RANK_LUCK.roll = () => u; G.render(); G.hideSheets(); }; });
  // the numbers, every offer at every level: never more than about double what the price earns once it is cheap, and a dearer plain one never gives less
  bad.push(...await p.evaluate(() => { const G = __bj, bad = [], list = G.OFFERS.filter(o => o.kind === 'treat' && !o.retired);
    for (let r = 0; r < G.LEVELS.length - 1; r++){ const gap = G.LEVELS[r + 1].at - G.LEVELS[r].at; setUp(r, 1e9, 0.5); let last = 0;
      for (const o of list.slice().sort((a, b) => a.price - b.price)){ const pays = o.price * G.SPEND_RATE[r] * (o.deal ? 2 : 1), rr = G.rankRange(o.price, G.LEVELS[r].at + 1, o); let sum = 0;
        for (let i = 0; i < 300; i++){ G.RANK_LUCK.roll = () => (i + 0.5) / 300; const v = G.rollRank(rr); sum += v; if (pays < gap * 0.01 && v > pays * 2 + 0.02) bad.push(o.id + ' at ' + r + ' gives ' + v + ' for ' + pays); }
        if (sum / 300 > pays * 2.6 + 0.02) bad.push(o.id + ' at ' + r + ' averages ' + sum / 300 + ' for ' + pays);
        if (!o.deal && !o.flop){ if (rr.base < last) bad.push(o.id + ' at ' + r + ' gives less than a cheaper one'); last = rr.base; }
        if (pays < gap * 0.01 && G.pointsKind(o) !== 'few') bad.push(o.id + ' at ' + r + ' says ' + G.pointsKind(o)); } }
    return bad; }));
  // the real card, tapped: the cheapest plain offer, deal and gamble at each level past Guppy
  for (let r = 1; r < 9; r++) for (const kind of ['plain', 'deal', 'flop']) for (const u of kind === 'flop' ? [0.2, 0.8] : [0.5]){
    const o = await p.evaluate(([r, kind, u]) => { const G = __bj, o = G.OFFERS.filter(o => o.kind === 'treat' && !o.retired && !o.vegas && (kind === 'plain' ? !o.deal && !o.flop : o[kind])).sort((a, b) => a.price - b.price)[0];
      setUp(r, 50000, u); G.fenceOffer(o, true); return { id: o.id, price: o.price, out: o.out, flop: o.flop, p0: G.prestige(), pays: o.price * G.SPEND_RATE[r] * (o.deal ? 2 : 1), gap: G.LEVELS[r + 1].at - G.LEVELS[r].at, line: document.querySelector('#fenceBtns .o-up').textContent }; }, [r, kind, u]);
    if (shots && r === 8) await p.screenshot({ path: shots + '/cheap-' + kind + '.png' });
    await p.click('#fenceBtns button:first-of-type'); await p.waitForTimeout(120);
    const a = await p.evaluate(() => ({ p1: __bj.prestige(), chips: __bj.S.bankroll, said: (document.querySelector('#fenceSheet .o-blurb') || {}).textContent }));
    const got = a.p1 - o.p0; seen.push([r, kind, o.price, got]);
    if (a.chips !== 50000 - o.price) bad.push(o.id + ' was not paid for: ' + a.chips);
    if (o.pays < o.gap * 0.01 && (got > o.pays * 2 + 1 || got < Math.floor(o.pays * 0.5) - 1 || o.line !== 'A little prestige')) bad.push(o.id + ' at ' + r + ' gave ' + got + ' for ' + o.pays + ', says ' + o.line);
    if (kind === 'flop' && a.said && a.said.trim() !== (u > 0.5 ? o.out : o.flop)) bad.push(o.id + ' ending at ' + r + ': ' + a.said);
  }
  await b.close(); const ok = !bad.length && !errs.length;
  console.log(JSON.stringify(seen)); console.log(ok ? 'PASS' : 'FAIL', bad.length, bad.slice(0, 10), errs); process.exit(ok ? 0 : 1);
})();
