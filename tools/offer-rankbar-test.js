// An offer leaves the rank bar in view (Mike, 2026-12-22: "When an offer shows up on screen, don't hide the rank bar behind it. So
// the player can see how much more they have to go. Make sure this fits all screens"). Every offer, on phones from 320px
// wide to a desktop, upright and sideways: the bar's names, track and points are on screen, undimmed and clear of the card; the
// card and its buttons are on screen without scrolling (on the two
// smallest, 320x480 and 568x320, a few long ones scroll their words while the buttons stay put); nothing in the top bar can be tapped; turning the phone keeps all that.
// Usage: node tools/offer-rankbar-test.js [shotsdir]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('orb-page.html', { hook: 'COLL_INTRO.on = false; window.__bj = { PEOPLE, get S(){ return S; }, OFFERS, LEVELS, fenceOffer, hostOffer, hideSheets, render };' });
const SIZES = [[320, 568], [320, 480], [360, 560], [360, 640], [375, 548], [375, 667], [390, 664], [390, 844], [412, 915], [430, 932], [568, 320], [667, 375], [844, 390], [932, 430], [768, 1024], [1024, 768], [1440, 900]];
(async () => {
  const b = await chromium.launch(), fails = [], errs = []; let n = 0;
  const look = () => { const r = e => e.getBoundingClientRect(), S = document.getElementById('fenceSheet'), pn = S.querySelector('.panel'), P = r(pn), H = innerHeight, bad = [];
    const parts = ['levelBtn', 'rbTo', 'rbN', 'rbMid'].map(id => r(document.getElementById(id))), low = Math.max(...parts.map(x => x.bottom));
    if (S.hidden) return ['no offer']; if (parts.some(x => x.top < 0 || x.left < 0 || x.right > innerWidth + 1 || !x.width)) bad.push('bar off screen');
    if (P.top < low) bad.push('card over bar ' + Math.round(low - P.top)); if (parseFloat(S.style.getPropertyValue('--rk')) < low) bad.push('bar dimmed');
    if (P.bottom > H + .5) bad.push('card off screen'); if (pn.scrollHeight > pn.clientHeight + 1 && !(innerWidth * innerHeight < 182000 && S.classList.contains('fit3'))) bad.push('scrolls ' + (pn.scrollHeight - pn.clientHeight));
    for (const x of document.querySelectorAll('#fenceBtns button')) if (r(x).bottom > P.bottom + .5 || r(x).height < 44) bad.push('button ' + x.textContent);
    // the price is on the button, with No thanks centred under it, in red (Mike, 2026-12-23)
    if (pn.classList.contains('deal')){ const T = document.querySelector('#fenceBtns .take'), N = document.querySelector('#fenceBtns .pass'), t = r(T), q = r(N);
      if (!/^(Buy for|Rent for|Hire for|Tip) \$[\d,]+/.test(T.textContent)) bad.push('words ' + T.textContent); if (document.querySelector('#fenceText .o-price')) bad.push('price still listed');
      if (q.top < t.bottom || Math.abs(q.left + q.right - t.left - t.right) > 2) bad.push('No thanks not centred under'); if (getComputedStyle(N).backgroundColor !== 'rgb(163, 35, 27)') bad.push('No thanks not red');
      if (T.scrollWidth > T.clientWidth + 1) bad.push('button words spill');
      // why buy, in words right above the button, and never how many points (Mike, 2026-12-25 and 2026-12-22)
      const U = document.querySelector('#fenceBtns .o-up'), nx = __bj.LEVELS[__bj.S.level + 1].name;
      if (!U || !new RegExp('^▲ (Buying this|Renting this|Hiring them|Tipping) gets you to ' + nx + ' faster$').test(U.textContent)) bad.push('no reason to buy: ' + (U && U.textContent));
      else if (r(U).bottom > t.top || r(U).top < P.top || parseFloat(getComputedStyle(U).fontSize) < 16) bad.push('reason misplaced'); }
    else if (document.querySelector('#fenceText .o-price') === null) bad.push('no price button');
    for (const id of ['openCredit', 'openMenu', 'levelBtn']){ const x = r(document.getElementById(id)), e = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); if (e && e.closest('#top')) bad.push('tappable ' + id); }
    return bad; };
  const one = async ([w, h]) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: shots ? 2 : 1, isMobile: w < 1000, hasTouch: true })).newPage();
    await p.route(/fonts/, r => r.abort()); p.on('pageerror', e => errs.push(e.message)); await p.goto(url); await p.waitForTimeout(1200);
    const r = await p.evaluate(src => { const look = eval(src), S = __bj.S, L = __bj.LEVELS, bad = {}; let n = 0; S.settings.rules.dealerTalk = false; S.clubCard = { t: 1, fp: 0, up: 6 };
      const list = __bj.OFFERS.map(o => [o.id, () => __bj.fenceOffer(o), o]).concat(Object.keys(__bj.PEOPLE).map(k => [k, () => __bj.hostOffer(k), {}]));
      for (const [id, open, o] of list){ const rk = Math.min(5, o.rank || 0); S.line = null; S.presHigh = 0; /* a line left from a higher rank's card can't happen in play */ S.level = S.gifted = rk; S.playPres = L[rk].at + Math.round((L[rk + 1].at - L[rk].at) * .4); S.bankroll = Math.max(1000, (o.price || 0) * 3); __bj.hideSheets(); __bj.render(); if (o.kind === 'credit') S.line = null; open();
        if (document.getElementById('fenceSheet').hidden || !document.querySelector('#fenceBtns .take')) continue; n++; const x = look(); if (x.length) bad[id] = x; }
      return { bad, n }; }, '(' + look + ')');
    const show = () => p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.level = S.gifted = 2; S.playPres = 9000; S.bankroll = 1e5; __bj.render(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'comedy')); });
    await show(); await p.waitForTimeout(500); if (shots) await p.screenshot({ path: `${shots}/bar-${w}x${h}.png` });
    await p.setViewportSize({ width: h, height: w }); await p.waitForTimeout(400); const turned = (await p.evaluate(look)).filter(x => w < 1000); await p.close();
    n += r.n; const k = Object.keys(r.bad), ok = r.n > 20 && !k.length && !turned.length; if (!ok) fails.push(w + 'x' + h);
    console.log((ok ? 'PASS ' : 'FAIL ') + `${w}x${h}: ${r.n} offers` + (ok ? '' : `, ${k.length} bad ` + JSON.stringify(Object.entries(r.bad).slice(0, 4)) + ' turned ' + turned));
  };
  const q = SIZES.slice(); await Promise.all([1, 2, 3, 4].map(async () => { while (q.length) await one(q.shift()); }));
  if (errs.length) fails.push('errors ' + errs[0]); await b.close(); require('fs').unlinkSync(__dirname + '/orb-page.html');
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all, ' + n + ' offers looked at'); process.exit(fails.length ? 1 : 0);
})();
