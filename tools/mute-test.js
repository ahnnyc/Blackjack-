// The speaker at the lower right of the table (Mike, 2026-12-22): one tap mutes, another unmutes, it is the same switch as
// Sounds in Settings, it is remembered after closing the game, muting cuts off a sound already playing, and it never sits on
// your cards, your bet square or the panel, at several phone sizes, split four ways included. Usage: node tools/mute-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const url = require('./page')('mute-page.html', { hook: 'window.__bj = { get S(){ return S; }, set R(v){ R = v; }, get R(){ return R; }, Sound, render, newHand, hideSheets, fenceOffer, OFFERS };', rules: { fence: false, warn: false } });
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  for (const [w, h] of [[390, 797], [375, 600], [320, 568], [430, 860]]){
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts/, r => r.abort());
    await p.goto(url); await p.waitForTimeout(1200); const k = w + 'x' + h + ' ';
    const st = () => p.evaluate(() => { const m = document.getElementById('muteBtn'); return { on: __bj.S.settings.rules.sound, label: m.getAttribute('aria-label'), waves: getComputedStyle(m.querySelector('.m-on')).display !== 'none', x: getComputedStyle(m.querySelector('.m-off')).display !== 'none' }; });
    const hits = () => p.evaluate(() => { const m = document.getElementById('muteBtn').getBoundingClientRect(), t = document.getElementById('table').getBoundingClientRect(), c = document.getElementById('ctl').getBoundingClientRect();
      const over = [...document.querySelectorAll('#hands .card, #hands .hinfo, #spot, #dealerCards .card')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.left < m.right - 13 && r.right > m.left + 13 && r.top < m.bottom - 9 && r.bottom > m.top + 9; }).map(e => e.className || e.id);
      return { over, inTable: m.bottom <= c.top + 1 && m.right <= innerWidth && m.top >= t.top, right: innerWidth - m.right, up: c.top - m.bottom, size: [m.width, m.height] }; });
    let s = await st(); check(k + 'startsOn', s.on && s.label === 'Mute sound' && s.waves && !s.x, s);
    let g = await hits(); check(k + 'place', g.inTable && g.right < 24 && g.up < 10 && !g.over.length && g.size[0] >= 44 && g.size[1] >= 44, g);
    if (shots) await p.screenshot({ path: `${shots}/on-${w}.png` });
    await p.tap('#muteBtn'); s = await st(); check(k + 'mutes', !s.on && s.label === 'Unmute sound' && !s.waves && s.x, s);
    if (shots) await p.screenshot({ path: `${shots}/off-${w}.png` });
    if (w === 390){
      await p.evaluate(() => { window.__soundLog = []; __bj.Sound.play('chip'); }); check('silentWhenMuted', (await p.evaluate(() => __soundLog.length)) === 0, '');
      await p.waitForTimeout(500); await p.reload(); await p.waitForTimeout(1500); s = await st(); check('rememberedAfterReload', !s.on && s.x, s);
      await p.evaluate(() => __bj.hideSheets()); await p.tap('#muteBtn'); await p.waitForTimeout(400);
      s = await st(); await p.evaluate(() => { window.__soundLog = []; __bj.Sound.play('chip'); }); check('soundsAgain', s.on && s.waves && (await p.evaluate(() => __soundLog.length)) === 1, [s, await p.evaluate(() => __bj.Sound.state)]);
    } else { await p.tap('#muteBtn'); check(k + 'unmutes', (await st()).on, ''); }
    for (const n of [1, 2, 4]){   // hands on the table, four cards each
      await p.evaluate(n => { const card = (r, i) => ({ c: +r - 1 + 13 * (i % 4), id: 9000 + Math.random() }); const hs = []; for (let i = 0; i < n; i++){ const h = __bj.newHand(25); h.cards = [card('2', 0), card('3', 1), card('4', 2), card('2', 3)]; hs.push(h); }
        __bj.R = { uid: 1, hands: hs, dealer: [card('9', 0), card('7', 1)], hole: true, active: 0, phase: 'play', ins: 0, insRet: 0, msg: '' }; __bj.S.round = __bj.R; __bj.render(); }, n); await p.waitForTimeout(900);
      g = await hits(); check(k + 'clearOfCards_' + n, !g.over.length && g.inTable, g);
      if (shots) await p.screenshot({ path: `${shots}/hands${n}-${w}.png` }); }
    if (w === 390 && shots) for (const id of ['comedy', 'condorent', 'elvis']){ await p.evaluate(id => { __bj.R = null; __bj.S.round = null; const S = __bj.S; S.settings.rules.fence = true; S.clubCard = { t: 1, fp: 0, up: 6, have: true }; S.bankroll = 2e8; __bj.hideSheets(); __bj.render(); __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === id)); }, id); await p.waitForTimeout(1200); await p.screenshot({ path: `${shots}/offer-${id}.png` }); }
    await ctx.close();
  }
  check('noErrors', !errs.length, errs);
  await b.close(); fs.unlinkSync(dir + '/mute-page.html');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
