// A purchase that crosses into a new prestige level must not say "toward <the rank after it>, out of a possible ... up to <the new rank>"
// (Mike, 2026-12-21: "Fix" the line "+60 prestige toward Barracuda, out of a possible 22 prestige up to Minnow"). The new rank
// brings its own message, so the purchase line names only what was bought. Run: node tools/rank-cross-msg-test.js
const { chromium } = require('playwright');
const url = require('./page')('rank-cross-page.html', { hook: 'window.__bj = { get S(){ return S; }, OFFERS, LEVELS, fenceOffer, hideSheets, render, prestige };' });
(async () => {
  const b = await chromium.launch(); const fails = []; const out = {};
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); await p.route(/sw\.js/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(800); if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  // 5 prestige short of Minnow; the ticket's smallest roll (about 20 prestige) is more than that, so buying it always crosses the line
  const before = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.dealerTalk = false; S.bankroll = 5000; S.level = 0; S.gifted = 0;
    S.rankBonus = (S.rankBonus || 0) + (__bj.LEVELS[1].at - 5 - __bj.prestige()); __bj.render(); const p0 = __bj.prestige();
    __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'sphereoz')); return p0; });
  await p.waitForTimeout(500);
  await p.click('#fenceBtns button.take'); await p.waitForTimeout(800);
  const st = await p.evaluate(() => ({ p1: __bj.prestige(), msg: document.getElementById('msg').textContent, gifted: __bj.S.gifted }));
  out.state = { before, ...st };
  if (!(before < 1000 && st.p1 >= 1000)) fails.push('crossed');
  if (/toward Barracuda[^.]*Minnow/.test(st.msg)) fails.push('noMixedRanks');
  if (!/You bought a ticket to The Wizard of Oz/.test(st.msg)) fails.push('saysWhatWasBought');
  if (errs.length) fails.push('noErrors');
  console.log(JSON.stringify(out), errs); console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL PASS');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
