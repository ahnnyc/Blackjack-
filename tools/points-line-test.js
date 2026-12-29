// Every offer says in words what it gives (Mike, 2026-12-26): the clue in the description, one of four lines above the button, never a
// number, and the line is always true. Usage: node tools/points-line-test.js
const { chromium } = require('playwright');
const url = require('./page')('pl-page.html', { hook: 'window.__bj = { get S(){ return S; }, OFFERS, PEOPLE, LEVELS, LOT, POINTS_SAY, RANK_LUCK, pointsKind, rankRange, rollRank, availableOffers, fenceOffer, fenceBuy, prestige, hostOffer, hideSheets, render };' });
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1000);
  const r = await p.evaluate(() => {
    const G = __bj, S = G.S, bad = [], saw = {}, both = {};
    const set = (r, c) => Object.assign(S, { clubCard: { t: 1, fp: 0, up: 6 }, deals: {}, people: {}, peoplePres: {}, tipped: {}, stash: [], usedPaid: 0, rankBonus: 0, gifted: 0, presHigh: 0, playPres: G.LEVELS[r].at + 1, bankroll: c });
    for (const o of G.OFFERS.filter(o => /^[vh]\d\d$/.test(o.id))){
      const n = [!!(o.few && o.lot), !!o.deal, !!o.flop].filter(Boolean).length; if (n !== 1) bad.push(o.id + ' has ' + n + ' kinds of clue');
      if (o.deal && !/half price/i.test(o.blurb)) bad.push(o.id + ' does not say half price'); }
    const kinds = Object.values(G.POINTS_SAY);
    for (let r = 0; r < G.LEVELS.length - 1; r++){ const gap = G.LEVELS[r + 1].at - G.LEVELS[r].at, lot = gap * G.LOT[r];
      for (const o of G.OFFERS.filter(o => o.few || o.deal || o.flop)){ set(r, o.price * 20); const k = G.pointsKind(o), rr = G.rankRange(o.price, G.LEVELS[r].at + 1, o); let hi = 0, lo = 0;
        for (let u = 0; u <= 1.0001; u += 0.05){ G.RANK_LUCK.roll = () => Math.min(1, u); const v = G.rollRank(rr); if (v >= lot - 0.02) hi++; else lo++; }
        if ((k === 'few' && hi) || ((k === 'lot' || k === 'deal') && lo) || (k === 'maybe' && !(hi && lo))) bad.push(o.id + ' at ' + G.LEVELS[r].name + ' says ' + k + ': ' + hi + ' a lot, ' + lo + ' few'); }
      for (const c of [3000, 2500, 6000, 15000, 60000, 600000, 1000000, 2000000, 5000000].slice(r, r + 1).flatMap(x => [x / 2, x, x * 3])){ set(r, c);
        for (const { o } of G.availableOffers()){ G.render(); o.kind === 'people' ? G.hostOffer(o.id) : G.fenceOffer(o, true);
          const u = document.querySelector('#fenceBtns .o-up'), t = document.querySelector('#fenceSheet .o-blurb'), k = o.kind === 'people' ? G.pointsKind({ kind: 'people' }, G.PEOPLE[o.id].prestige) : G.pointsKind(o), src = o.kind === 'people' ? G.PEOPLE[o.id] : o;
          if (!u || u.textContent !== G.POINTS_SAY[k] || !kinds.includes(u.textContent)) bad.push(o.id + ' line: ' + (u && u.textContent));
          if (!t || t.textContent.trim() !== src.blurb + ((k === 'few' || k === 'lot') && src[k] ? ' ' + src[k] : '')) bad.push(o.id + ' clue missing: ' + (t && t.textContent));
          if (/\d ?prestige|faster/.test(document.querySelector('#fenceSheet .panel').innerText)) bad.push(o.id + ' shows points');
          saw[r + k] = (saw[r + k] || 0) + 1; G.hideSheets(); } } }
    for (let r = 0; r < 6; r++) for (const k of Object.keys(G.POINTS_SAY)) if (!saw[r + k]) bad.push('no ' + k + ' at rank ' + r);
    // a gamble's ending matches what it gave, on a bought card
    S.settings.rules.motion = false;
    for (const o of G.OFFERS.filter(o => o.flop)) for (const u of [0.2, 0.8]){ set(o.vegas ? 0 : 4, o.price * 20); G.RANK_LUCK.roll = () => u; const p0 = G.prestige(), cheap = G.pointsKind(o) === 'few';   // too cheap for the level: wins or loses, both few (2026-12-28)
      G.hideSheets(); G.fenceBuy(o);
      const t = document.querySelector('#fenceSheet .o-blurb'), r = o.vegas ? 0 : 4, much = G.prestige() - p0 >= (G.LEVELS[r + 1].at - G.LEVELS[r].at) * G.LOT[r] - 1;
      if (!t || t.textContent.trim() !== (u > 0.5 ? o.out : o.flop) || much !== (u > 0.5 && !cheap)) bad.push(o.id + ' ending: ' + (t && t.textContent) + ' ' + much); G.hideSheets(); }
    return { bad, saw };
  });
  await b.close(); const ok = !r.bad.length && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL', JSON.stringify(r.saw), r.bad.length, r.bad.slice(0, 12), errs); process.exit(ok ? 0 : 1);
})();
