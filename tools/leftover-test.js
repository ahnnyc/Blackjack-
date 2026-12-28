// Fast play never leaves the dealer talking about the hand before (Mike, 2026-12-28: "If I click on the cards too quickly, the
// messages back up"). Checks: dealing takes away the last hand's remark on screen and those in line, and none comes back during
// the new hand; the advice and an always-said line (the shuffle call) still show; left alone, both remarks are shown in turn as before.
// Each case has a page of its own, so no message between hands gets in the way. Usage: node tools/leftover-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, dealerSay, get busy(){ return busy; } };\n" +
  "window.__shown = []; { const f = dealerShow; dealerShow = function(t, a, s){ const r = f(t, a, s); if (dealerCur && dealerCur.text === t && dealerShowing()) window.__shown.push(t); return r; }; }\n";
(async () => {
  const url = require('./page')('lo-page.html', { hook: HOOK, rules: { fence: false, stay: false } });
  const b = await chromium.launch(); const errs = [], fails = [];
  const check = (n, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + n, ok ? '' : JSON.stringify(got)); if (!ok) fails.push(n); };
  // a page with one hand played to its result, the dealer's own talk off so only this test's two remarks are about, then those said
  const start = async always => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.goto(url); await p.waitForTimeout(1000); if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    p.phase = x => p.waitForFunction(x => !__bj.busy && __bj.R && __bj.R.phase === x, x, { timeout: 15000 });
    p.deal = async () => { if (await p.evaluate(() => !__bj.S.bet)) await p.click('#actions .betrow button:first-child');   // Repeat last bet first, then Deal
      await p.click('#actions .betrow button:first-child:text-matches("^Deal")'); };
    p.shown = () => p.evaluate(() => __shown.slice());
    await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { dealerTalk: false, talk: 1, count: false, insurance: false });
      S.talk = Object.assign(S.talk || {}, { restarted: true }); S.shoe = [9, 9, 8, 6].concat(Array(300).fill(9)); S.pos = 0; S.shoeDecks = S.settings.decks; S.bankroll = 3000; S.bet = 25; __bj.render(); });
    await p.deal(); await p.phase('player'); await p.click('#actions button:text-matches("^Stand")'); await p.phase('done'); await p.waitForTimeout(1900);
    await p.evaluate(always => { __shown.length = 0; __bj.S.settings.rules.dealerTalk = true; __bj.dealerSay('First old remark.'); __bj.dealerSay('Second old remark.'); if (always) __bj.dealerSay('Said always.', true); }, always);
    return p; };
  await Promise.all([
    (async () => { const p = await start(false); await p.waitForFunction(() => __shown.length === 1, null, { timeout: 5000 });
      await p.deal(); await p.waitForTimeout(500);
      check('dealing takes the old remark off the screen', await p.evaluate(() => { const s = document.getElementById('dealerSay'); return s.hidden || !/old remark/.test(s.textContent); }), await p.shown());
      await p.phase('player'); await p.waitForTimeout(4500); const s = await p.shown();
      check('the one in line never shows during the new hand', !s.includes('Second old remark.') && s.filter(x => x === 'First old remark.').length === 1, s);
      check('the advice still shows', s.some(x => /^Odds say/.test(x)), s); })(),
    (async () => { const p = await start(true); await p.deal(); await p.phase('player'); await p.waitForTimeout(4500); const s = await p.shown();
      check('an always-said line survives the deal', s.includes('Said always.') && !s.includes('Second old remark.'), s); })(),
    (async () => { const p = await start(false); await p.waitForTimeout(7000); const s = await p.shown();
      check('left alone, both show in turn', s.join('|') === 'First old remark.|Second old remark.', s); })()]);
  check('no errors', !errs.length, errs);
  await b.close(); fs.unlinkSync(dir + '/lo-page.html'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
