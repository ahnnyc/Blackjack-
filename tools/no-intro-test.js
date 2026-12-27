// No opening card (Mike, 2026-12-21: "Remove the thumb swipe feature and the instructions that appear at the start of the game",
// then "Yes" to the welcome card going too). A first visit opens straight at the table with $3,000 and a Deal button; so does
// starting over (after its "Start over?" question) and Start over on the game-over screen. Fails on the old game.
// Usage: node tools/no-intro-test.js
const { chromium } = require('playwright'); const fs = require('fs');
const url = require('./page')('nointro-page.html', { hook: 'window.__bj = { get S(){ return S; }, hideSheets, render, openStuff, sharkSeize, showDead, handsThisGame };' });
const fails = [], out = {}; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [w, h] of [[390, 844], [375, 667]]){
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(2200);
    const look = () => p.evaluate(() => ({ cards: [...document.querySelectorAll('.sheet')].filter(s => !s.hidden).map(s => s.id), intro: /Every high roller|How to climb/.test(document.body.innerText),
      chips: __bj.S.bankroll, deal: !!document.querySelector('#actions button') && [...document.querySelectorAll('#actions button')].some(x => /^(Deal|Repeat last bet|Place your bet|Bet at least)/.test(x.textContent)) || !!document.querySelector('#chips button') }));
    const first = await look(); check('firstVisit-' + w, !first.cards.length && !first.intro && first.chips === 3000 && first.deal, first);
    // Start over from the record: its question still asks, then the table, no opening card
    await p.evaluate(() => __bj.openStuff()); await p.waitForTimeout(300);
    await p.locator('#newBankBtn').scrollIntoViewIfNeeded(); await p.click('#newBankBtn'); await p.waitForTimeout(400);
    check('startOverAsks-' + w, await p.isVisible('#bankSheet') && (await p.textContent('#bankH')) === 'Start over?', await p.textContent('#bankH'));
    await p.click('#bankStart'); await p.waitForTimeout(600);
    const again = await look(); check('afterStartOver-' + w, !again.cards.length && !again.intro && again.chips === 3000, again);
    // Start over on the game-over screen
    await p.evaluate(() => { const S = __bj.S; S.shark = 500; S.bankroll = 0; __bj.sharkSeize(100, __bj.handsThisGame()); __bj.showDead(); }); await p.waitForTimeout(400);
    await p.click('#deadStart', { timeout: 5000 }).catch(async () => { await p.waitForTimeout(2200); await p.click('#deadStart'); }); await p.waitForTimeout(600);
    const dead = await look(); check('afterGameOver-' + w, !dead.cards.length && !dead.intro && dead.chips === 3000, dead);
    await ctx.close();
  }
  check('noErrors', !errs.length, errs);
  await b.close(); fs.unlinkSync(__dirname + '/nointro-page.html');
  console.log(JSON.stringify(out)); console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})();
