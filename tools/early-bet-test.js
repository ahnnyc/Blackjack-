// Repeat last bet works as soon as the result box is up (Mike, 2026-12-29: "Can it be immediately active", then "Build the preview").
// Plays real hands with the animations on. Tapped early: the chips in the air go, the bankroll shows its final number, the bet is
// down and the next hand deals and pays right. Tapped in the first moment: nothing. Not tapped: the hand plays out as before.
// A shuffle or a message that is due still comes before any bet. Usage: node tools/early-bet-test.js [chromium|webkit]
const pw = require('playwright'), eng = process.argv[2] || 'chromium';
const url = require('./page')('earlybet-page.html', { rules: { fence: false, warn: false, sound: false },
  hook: 'fenceAfterHand = betsAfterHand = folksAfterHand = stayAfterHand = cardAfterHand = () => false; window.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, get q(){ return payQuick; }, get roll(){ return !!moneyRoll; }, history, money, render, hideSheets, queueSheet, shuffleDue, get hist(){ return history; } };' });
const c = (rank, suit) => suit * 13 + rank;
// you, dealer up, you, dealer: 20 against 17, 17 against 20, 20 each
const HANDS = { win: [c(12, 0), c(6, 2), c(11, 1), c(9, 3)], lose: [c(12, 0), c(9, 2), c(6, 1), c(11, 3)], push: [c(12, 0), c(9, 2), c(11, 1), c(12, 3)] };
(async () => {
  const b = await pw[eng].launch(), fails = [], check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const job = async (name, kind, when, extra) => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 763 }, isMobile: true, hasTouch: true })).newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load|access control|Cross origin|file:/i.test(m.text())) errs.push(m.text()); }); await p.route(/^https?:/, r => r.abort());
    await p.goto(url); await p.waitForTimeout(1300); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(500);
    const rig = k => p.evaluate(cs => { const S = __bj.S; if (S.shoe) S.shoe.splice(S.pos, 0, ...cs); }, HANDS[k]);
    const btn = '#actions .betrow button';
    // one plain hand first, so there is a shoe to rig and a last bet
    const playHand = async (tap) => { const n = await p.evaluate(() => __bj.hist.length);
      await p.click(btn + ':not([disabled])', { timeout: 8000 }); if (tap) return n;
      for (let i = 0; i < 300; i++){ if (await p.evaluate(n => __bj.hist.length > n, n)) break; const l = p.locator('#actions button:not([disabled])', { hasText: /^(Stand|No insurance|No thanks)$/ }).first(); if (await l.count()) await l.click({ timeout: 400 }).catch(() => {}); await p.waitForTimeout(50); } return n; };
    const idle = () => p.waitForFunction(() => !__bj.busy && !__bj.S.round, null, { timeout: 25000 });
    await p.evaluate(() => { __bj.hideSheets(); __bj.S.bankroll = 1000; __bj.S.bet = 25; __bj.render(); });
    await playHand(); await idle(); await p.waitForTimeout(700);
    await p.evaluate(() => { __bj.hideSheets(); __bj.S.bankroll = 1000; __bj.S.bet = 25; __bj.render(); }); await rig(kind);
    await p.evaluate(() => { window.__t = null; const f = () => { const q = __bj.q; if (q && q.at && !window.__t) window.__t = { at: q.at }; if (window.__t && !__bj.busy && !window.__t.end) window.__t.end = Date.now(); requestAnimationFrame(f); }; f(); });
    await playHand(); const want = { win: 1025, lose: 975, push: 1000 }[kind];
    await p.waitForFunction(() => __bj.q && __bj.q.at, null, { polling: 20 });
    if (extra) await p.evaluate(extra);
    const look = () => p.evaluate(() => ({ bet: __bj.S.bet, round: !!__bj.S.round, chips: __bj.S.bankroll, shown: document.getElementById('bankAmt').textContent, text: document.querySelector('#actions .betrow button').textContent, off: document.querySelector('#actions .betrow button').disabled, ban: !document.getElementById('banner').hidden, busy: __bj.busy, table: !!__bj.R, chipOff: [...document.querySelectorAll('#chips .chip')].every(x => x.disabled) }));
    const live = await look(); check(name + ' liveWithTheBox', !live.off && live.ban && live.busy && /^Repeat last bet/.test(live.text) && live.chipOff, live);
    if (when === 'guard'){ await p.evaluate(() => document.querySelector('#actions .betrow button').click()); const z = await look(); check(name + ' firstMomentIgnored', z.bet === 0 && z.busy, z); }
    if (when === 'guard' || when === null){ await idle(); await p.waitForTimeout(100); const z = await look(), t = await p.evaluate(() => window.__t.end - window.__t.at); console.log('  ' + name + ' full animation ' + t + ' ms'); check(name + ' playsOut', z.bet === 0 && z.chips === want && z.shown === '$' + want.toLocaleString('en-US') && t > 1400, [z, t]); }
    else {
      await p.waitForFunction(ms => Date.now() - __bj.q.at >= ms, when, { polling: 10 }); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + name.replace(/\W/g, '') + '-before.png' });
      await p.tap(btn); await p.waitForTimeout(60); const z = await look();
      if (extra){ check(name + ' noBetFirst', z.bet === 0, z); await p.waitForFunction(() => /huffling/.test(document.getElementById('msg').textContent) || !document.getElementById('fenceSheet').hidden, null, { timeout: 15000 }).then(() => check(name + ' comesFirst', true), () => check(name + ' comesFirst', false)); const y = await p.evaluate(() => __bj.S.bet); check(name + ' stillNoBet', y === 0, y); }
      else {
        check(name + ' betDownAtOnce', z.bet === 25 && !z.round && !z.busy && !z.table && z.chips === want && z.shown === '$' + want.toLocaleString('en-US') && z.text === 'Deal $25', z);
        if (process.env.SHOT){ await p.waitForTimeout(1000); await p.screenshot({ path: process.env.SHOT + name.replace(/\W/g, '') + '-after.png' }); }
        await rig('win'); await playHand(); await idle(); await p.waitForTimeout(200); const y = await look(); check(name + ' nextHandRight', y.chips === want + 25 && y.shown === '$' + (want + 25).toLocaleString('en-US'), y); }
    }
    check(name + ' noErrors', !errs.length, errs); await p.context().close();
  };
  await Promise.all([ job('win early', 'win', 400), job('lose early', 'lose', 400), job('push early', 'push', 400), job('win in the sparkle', 'win', 1100) ]);
  await Promise.all([ job('win chips flying', 'win', 2200), job('win counting up', 'win', 3700), job('lose chips flying', 'lose', 1000), job('win guard', 'win', 'guard') ]);
  await Promise.all([ job('lose untouched', 'lose', null), job('shuffle due', 'win', 500, () => { __bj.S.pos = __bj.S.shoe.length - 5; }),
    job('message due', 'win', 500, () => __bj.queueSheet(() => { document.getElementById('fenceSheet').hidden = false; })) ]);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
