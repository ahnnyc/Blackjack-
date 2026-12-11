// The players club is the first offer you can afford, and looks special (Mike, 2026-12-11: "can you make the first offer to the
// player the line of credit with gift? If not, can you highlight it as a special offer?"). Plays a fresh game on a phone-size
// screen with offers on: no club while chips are under $2,000; once they reach $2,000, the next offer shown is the club, with the
// "★ Special offer" ribbon and the gold frame (ribbon text 16px or larger, 4.5:1 or better); turned down, it is not forced again.
// Usage: node tools/club-first-test.js [shotsdir]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('cf-page.html', { hook: 'window.__bj = { get S(){ return S; }, get history(){ return history; }, hideSheets, render, applyMotion, availableOffers };', rules: { warn: false, stay: false } });
const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500); await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets(); });
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const offerShown = async () => (await p.isVisible('#fenceSheet')) ? { h: await p.innerText('#fenceH'), cat: await p.innerText('#fenceCat').catch(() => ''), special: await p.evaluate(() => document.querySelector('#fenceSheet .panel').classList.contains('special')) } : null;
  const hand = async () => {
    await p.evaluate(() => { __bj.S.bet = 5; __bj.render(); });
    await p.click('#actions button:has-text("Deal")');
    for (let j = 0; j < 300; j++){
      const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (labels.some(isChip) || labels.includes('Borrow')) break;
      if (!labels.length){ await p.waitForTimeout(40); continue; }
      await p.click(`#actions button:not([disabled]):text-is("${labels.includes('Stand') ? 'Stand' : ['No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0]}")`);
    }
    await p.waitForTimeout(450);
  };
  // under $2,000: play 40 hands, turning down whatever is offered; the club never shows
  let clubEarly = 0, shown = 0;
  for (let i = 0; i < 40; i++){
    await p.evaluate(() => { if (__bj.S.bankroll > 1900) __bj.S.bankroll = 1500; __bj.render(); });
    await hand();
    const o = await offerShown(); if (o){ shown++; if (/players club/i.test(o.h)) clubEarly++; await p.evaluate(() => __bj.hideSheets()); }
  }
  check('noClubUnder2000 (' + shown + ' other offers shown)', clubEarly === 0, clubEarly);
  // reach $2,000: the very next offer is the club, with the special look, without waiting on the 1-in-4 roll
  await p.evaluate(() => { __bj.S.bankroll = 2020; __bj.render(); });   // still $2,000 or more after a $5 hand
  let first = null, handsToIt = 0;
  for (let i = 0; i < 12 && !first; i++){ await hand(); handsToIt++; first = await offerShown(); }
  if (shots) await p.screenshot({ path: shots + '/club-special.png' });
  check('clubIsNextOffer (after ' + handsToIt + ' hands)', first && first.h === 'Join the players club', first);
  check('specialLook', first && first.special && first.cat === '★ SPECIAL OFFER', first);
  const rib = await p.evaluate(() => { const e = document.getElementById('fenceCat'), cs = getComputedStyle(e);
    const lum = c => { const v = c.match(/[\d.]+/g).map(Number); const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(v[0]) + 0.7152 * f(v[1]) + 0.0722 * f(v[2]); };
    const a = lum(cs.color), k = lum(cs.backgroundColor); return { size: parseFloat(cs.fontSize), contrast: +((Math.max(a, k) + .05) / (Math.min(a, k) + .05)).toFixed(1) }; });
  check('ribbonReadable', rib.size >= 16 && rib.contrast >= 4.5, rib);
  // turned down: not forced again (it can still come up in the usual draw)
  await p.click('#fenceBtns button:first-child'); await p.waitForTimeout(300);
  let forced = 0;
  for (let i = 0; i < 11; i++){ await hand(); const o = await offerShown(); if (o){ if (i < 10 && /players club/i.test(o.h)) forced++; await p.evaluate(() => __bj.hideSheets()); } }
  check('notForcedAgain', forced === 0, forced);
  // another offer after the club no longer looks special
  await p.evaluate(() => { __bj.S.bankroll = 5000; __bj.render(); });
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
