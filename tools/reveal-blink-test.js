// The rank share blinks while it counts up after a purchase, then settles (Mike, 2026-12-14: "have that number blink so
// there's tension of watching the percentage rise, and then when it settles on whatever percent it is, give it a little
// animation of it settling"). On a phone-size screen: buy a collectible, watch the number blink while it climbs, then stop
// blinking and play the settle once it lands; with Animations off, neither runs. Also: the collectible's offer fits the
// screen with its buttons in view (Mike, same day: "I have to scroll down to see the buttons").
// Usage: node tools/reveal-blink-test.js   (reads tools/game.html)
const { chromium } = require('playwright');
const url = require('./page')('rb-page.html', { hook: 'COLL_INTRO.on = false; window.__bj = { get S(){ return S; }, OFFERS, fenceOffer, hideSheets, render, applyMotion };' });
(async () => {
  const b = await chromium.launch();
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const errs = [];
  for (const [w, h] of [[390, 664], [375, 667]]){
    const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true })).newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(1200); await p.click('#bankStart'); await p.waitForTimeout(300);
    const over = [];
    const ids = await p.evaluate(() => __bj.OFFERS.filter(o => o.coll).map(o => o.id));
    for (const id of ids){
      await p.evaluate(id => { __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === id)); }, id); await p.waitForTimeout(120);
      const bottom = await p.evaluate(() => [...document.querySelectorAll('#fenceBtns button')].pop().getBoundingClientRect().bottom);
      if (bottom > h) over.push(id);
    }
    check('buttonsFit ' + w + 'x' + h, !over.length, over);
    await p.close();
  }
  for (const motion of [true, false]){
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(1200); await p.click('#bankStart'); await p.waitForTimeout(300);
    await p.evaluate(m => { const S = __bj.S; S.settings.rules.motion = m; __bj.applyMotion(); S.bankroll = 50000; __bj.hideSheets(); __bj.render();
      __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'k01')); }, motion); await p.waitForTimeout(600);
    await p.click('#fenceBtns button:last-child');
    const seen = [];
    for (let i = 0; i < 60; i++){ seen.push(await p.evaluate(() => { const n = document.querySelector('#reveal:not([hidden]) .rv-n'); return n ? { c: n.className, t: n.textContent, a: getComputedStyle(n).animationName } : null; })); await p.waitForTimeout(100); }
    const on = seen.filter(Boolean);
    if (motion){
      const rolling = on.filter(x => /rolling/.test(x.c) && x.a === 'rvBlink'), settle = on.filter(x => /settle/.test(x.c) && x.a === 'rvSettle');
      const vals = rolling.map(x => parseInt(x.t.replace(/\D/g, ''), 10));
      check('blinksWhileCounting', rolling.length >= 5 && vals.some((v, i) => i && v > vals[0]), { n: rolling.length, vals });
      check('settlesAtTheEnd', settle.length > 0 && !/rolling/.test(on[on.length - 1].c) && on.indexOf(settle[0]) > on.indexOf(rolling[rolling.length - 1]), on.slice(-3));
      check('landsOnItsShare', settle.length && settle.every(x => x.t === settle[0].t) && settle[0].t !== rolling[0].t, [rolling[0], settle[0]]);
    } else check('stillWithAnimationsOff', on.length > 0 && on.every(x => x.a === 'none'), on.slice(0, 3));
    await p.close();
  }
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); require('fs').unlinkSync(__dirname + '/rb-page.html'); process.exit(fails.length ? 1 : 0);
})();
