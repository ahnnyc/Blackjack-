// The rank gain flashes once per old percent of the way as it steps up after a purchase (Mike, 2026-12-18; counted in points
// between the steps since 2026-12-19: "change the rank from percentage to some other unit"), then settles (Mike, 2026-12-14: "have that number blink so
// there's tension of watching the percentage rise, and then when it settles on whatever percent it is, give it a little
// animation of it settling"). On a phone-size screen: buy a collectible, watch the number blink while it climbs, then stop
// blinking and play the settle once it lands; with Animations off, neither runs. Also: the collectible's offer fits the
// screen with its buttons in view (Mike, same day: "I have to scroll down to see the buttons").
// Usage: node tools/reveal-blink-test.js   (reads tools/game.html)
const { chromium } = require('playwright');
const url = require('./page')('rb-page.html', { hook: 'COLL_INTRO.on = false; window.__bj = { Sound, get S(){ return S; }, OFFERS, fenceOffer, hideSheets, render, applyMotion };\nconst _sr = startReveal; startReveal = function (...a){ window.__rv = a; return _sr.apply(this, a); };' });
(async () => {
  const b = await chromium.launch();
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const errs = [];
  for (const [w, h] of [[390, 664], [375, 667]]){
    const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true })).newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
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
    await p.goto(url); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
    await p.evaluate(m => { const S = __bj.S; S.settings.rules.motion = m; __bj.applyMotion(); S.bankroll = 50000; __bj.hideSheets(); __bj.render();
      __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'k01')); }, motion); await p.waitForTimeout(600);
    await p.evaluate(() => { window.__tick0 = __bj.Sound.count.tick || 0; window.__blips = []; window.__settle = null; window.__anims = []; window.__texts = new Set();
      // each step: the number shown and whether it flashes, taken as its uptick plays (the points run on between steps)
      const play = __bj.Sound.play; __bj.Sound.play = function (k, ...a){ const n = document.querySelector('#reveal:not([hidden]) .rv-n');
        if (k === 'tick' && n) __blips.push({ t: n.textContent, blip: n.classList.contains('blip'), at: performance.now() }); return play.call(this, k, ...a); };
      new MutationObserver(() => { const n = document.querySelector('#reveal:not([hidden]) .rv-n'); if (!n) return;
        __texts.add(n.textContent);
        if (n.classList.contains('settle') && !__settle) __settle = { t: n.textContent, at: performance.now() };
        const lp = document.getElementById('levelPct'); if (lp.classList.contains('flash') || lp.classList.contains('rise')) window.__extra = (window.__extra || 0) + 1;
        __anims.push(getComputedStyle(n).animationName);
      }).observe(document.getElementById('reveal'), { subtree: true, attributes: true, childList: true, characterData: true });
      new MutationObserver(() => { const lp = document.getElementById('levelPct'); if (lp.classList.contains('flash') || lp.classList.contains('rise')) window.__extra = (window.__extra || 0) + 1; })
        .observe(document.getElementById('levelPct'), { attributes: true, attributeFilter: ['class'] }); });
    await p.click('#fenceBtns button.take, #fenceBtns button:last-child');
    await p.waitForTimeout(15500);   // 8 seconds at most since 2026-12-26
    const r = await p.evaluate(() => ({ pct: window.__rv && __rv[0], gain: window.__rv && __rv[4], texts: __texts.size, ticks: (__bj.Sound.count.tick || 0) - __tick0, blips: __blips, settle: __settle, anims: [...new Set(__anims)], bar: document.getElementById('rbN').textContent, extra: window.__extra || 0,
      last: document.querySelector('#reveal .rv-n') && document.querySelector('#reveal .rv-n').textContent }));
    if (motion){
      const n = Math.min(8, Math.max(1, r.pct)), stepMs = Math.min(1000, 4400 / (n + 1)), vals = r.blips.map(x => x.t), w = v => '+' + Math.max(0, Math.round(v)).toLocaleString('en-US') + ' prestige';
      check('oneFlashPerPercent', n > 0 && vals.length === n && r.blips.every(x => x.blip) && vals.every((v, i) => v === w(r.gain * (i + 1) / n)) && r.last === w(r.gain), { n, gain: r.gain, vals, last: r.last });
      check('pointsCountUp', r.texts > n + 2, r.texts);   // the points run on between the flashes, not only at them
      const gaps = r.blips.slice(1).map((x, i) => Math.round(x.at - r.blips[i].at));
      check('flashesEvenly', gaps.every(g => g >= stepMs - 50 && g <= stepMs + 100), gaps);   // a second each, quicker on a big gain so it all fits in 8 seconds (2026-12-26)
      // only the percent's own flashes (Mike, 2026-12-18: "show flash only with percentage. No additional flashes"):
      // no landing glow or bounce on the number, no flash or pop on the rank bar at the top
      check('noSettleGlow', !r.settle && !r.anims.includes('rvSettle'), r);
      check('blipRan', r.anims.includes('rvBlip') && r.anims.includes('rvBlipLast'), r.anims);
      check('noRankBarFlash', r.extra === 0, r.extra);
      check('oneUptickPerPercent', r.ticks === n, { ticks: r.ticks, n });   // Mike, 2026-12-19: "Play an uptick [sound] for each percentage point"
      console.log('  purchase gave ' + r.last + ', flashes ' + vals.join(' ') + ', gaps ' + gaps.join(','));
    } else check('stillWithAnimationsOff', !r.blips.length && r.anims.every(x => x === 'none'), r);
    await p.close();
  }
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); require('fs').unlinkSync(__dirname + '/rb-page.html'); process.exit(fails.length ? 1 : 0);
})();
