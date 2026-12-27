// The dealer gathers every card before the shuffle plays (Mike, 2026-12-24: "All cards should be gathered before the animation shuffle
// plays"). Every frame is watched: while the riffle's cards (.fly-back) are up, no card may lie on the table or still be sliding off it.
// Cases: the hand that reaches the cut card; a fast Rebet and Deal with Shuffle after every hand on; Animations off.
// Usage: node tools/gather-shuffle-test.js [folder for pictures]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('gs-page.html', { cover: true, rules: { warn: false, fence: false, stay: false, host: false }, hook: 'fenceAfterHand = () => {};   /* no offers here: a test page has no players club card to wait for, so one could cover Deal (2026-12-25) */\nwindow.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, Sound, render, applyMotion, hideSheets }; window.TABLES = TABLES;' });
const CASES = [{ n: 'cut card' }, { n: 'cut card, small phone', w: 320, h: 568 }, { n: 'every hand, fast', csm: true }, { n: 'animations off', still: true }];
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), fails = [];
  for (const c of CASES){
    const bad = [], p = await (await b.newContext({ viewport: { width: c.w || 390, height: c.h || 844 }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true })).newPage();
    p.on('pageerror', e => bad.push(e.message)); await p.route(/fonts\./, r => r.abort()); await p.goto(url); await p.waitForTimeout(1000);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
    const play = async () => { await p.waitForFunction(() => !__bj.busy && !__bj.S.round, null, { timeout: 20000 });
      const re = p.locator('#actions button', { hasText: /bet \$/ }); if (await re.count()) await re.click(); else { await p.evaluate(() => { __bj.S.bet = TABLES[__bj.S.table || 0].min; __bj.render(); }); }
      await p.locator('#actions button', { hasText: /^(Deal|Repeat last bet|Place your bet|Bet at least)/ }).click(); await p.waitForFunction(() => __bj.S.round, null, { timeout: 15000 });
      for (let i = 0; i < 400 && await p.evaluate(() => !!__bj.S.round); i++) await p.evaluate(() => { const x = [...document.querySelectorAll('#actions button:not([disabled])')].find(b => /^(Stand|No )/.test(b.textContent)); if (x) x.click(); return new Promise(r => setTimeout(r, 40)); }); };
    await p.evaluate(c => { const S = __bj.S; S.settings.rules.motion = !c.still; __bj.applyMotion(); __bj.hideSheets(); S.bankroll = 5000; __bj.render(); }, c);
    await play(); await p.waitForFunction(() => !__bj.busy, null, { timeout: 15000 });
    await p.evaluate(c => { const S = __bj.S; if (c.csm) S.settings.rules.csm = true; else S.pos = S.shoe.length - Math.ceil(S.shoe.length * .25) - 2;
      window.__soundLog = []; window.__f = []; const look = () => { __f.push({ t: performance.now(), riffle: document.querySelectorAll('.fly-back').length, down: document.querySelectorAll('#table .card').length, sliding: document.querySelectorAll('.fly-card').length, msg: document.getElementById('msg').textContent, ban: !document.getElementById('banner').hidden, round: !!__bj.S.round }); requestAnimationFrame(look); }; look(); }, c);
    await play();
    if (!c.csm){ if (!c.still){ await p.waitForFunction(() => __f.some(x => x.sliding), null, { timeout: 15000, polling: 'raf' }).catch(() => bad.push('cards never gathered')); if (shots && !c.w) { await p.waitForTimeout(300); await p.screenshot({ path: shots + '/1-gathering.png' }); }
        await p.waitForFunction(() => document.querySelector('.fly-back'), null, { timeout: 15000 }).catch(() => bad.push('no riffle')); if (shots && !c.w){ await p.waitForTimeout(800); await p.screenshot({ path: shots + '/2-shuffling.png' }); } }
      await p.waitForFunction(() => /Fresh shoe/.test(document.getElementById('msg').textContent) && !__bj.busy, null, { timeout: 15000 }).catch(() => bad.push('no fresh shoe')); if (shots && !c.w && !c.still) await p.screenshot({ path: shots + '/3-ready.png' }); }
    const f = await p.evaluate(() => __f), rif = f.filter(x => x.riffle || /Shuffling/.test(x.msg));
    if (!rif.length) bad.push('no shuffle seen'); const left = rif.filter(x => x.down || x.sliding); if (left.length) bad.push(left.length + ' of ' + rif.length + ' shuffle frames had cards on the table');
    if (!c.still && !rif.some(x => x.riffle)) bad.push('riffle not shown'); if (!c.csm && rif.some(x => !/^(You (won|lost)|Even)/.test(x.msg))) bad.push('result gone from the line');
    if (!c.csm){ const end = f[f.length - 1]; if (end.ban || end.down) bad.push('table not clear at the end'); await play(); if (!(await p.evaluate(() => __bj.R && __bj.R.hands.length))) bad.push('next hand did not play'); }
    console.log((bad.length ? 'FAIL ' : 'PASS ') + c.n + ' (' + rif.length + ' shuffle frames) ' + bad.join('; ')); if (bad.length) fails.push(c.n); await p.close();
  }
  await b.close(); require('fs').unlinkSync(__dirname + '/gs-page.html'); console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); process.exit(fails.length ? 1 : 0);
})();
