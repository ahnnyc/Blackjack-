// No chips fly up when you buy an experience (Mike, 2026-12-18: "When purchasing an experience, do not animate the chips
// going up"). Buys a treat (a cigar) with animations on and watches for flying chips until the money has counted down;
// then buys a thing to keep (sunglasses), whose chips still fly, to show the watch would have seen them.
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
require('./page')('ec-page.html', { hook: "window.__bj = { get S(){ return S; }, hideSheets, render, fenceOffer, offer: id => OFFERS.find(o => o.id === id) };" });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts/, r => r.abort()); await p.goto('file://' + dir + '/ec-page.html'); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.settings.rules.motion = true; __bj.S.bankroll = 50000; __bj.render();
    window.__chips = 0; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('fly-chip')) window.__chips++; }))).observe(document.getElementById('fx'), { childList: true }); });
  const buy = async id => {
    await p.evaluate(id => { __bj.hideSheets(); window.__chips = 0; __bj.fenceOffer(__bj.offer(id)); }, id); await p.waitForTimeout(900);
    const bank0 = await p.textContent('#bankAmt');
    await p.click('#fenceBtns button.primary');
    for (let i = 0; i < 60 && (await p.textContent('#bankAmt')) === bank0; i++) await p.waitForTimeout(250);
    await p.waitForTimeout(1500);
    return { chips: await p.evaluate(() => window.__chips), paid: (await p.textContent('#bankAmt')) !== bank0 };
  };
  const out = { experience: await buy('cigar'), keep: await buy('shirt'), errors: errs };
  console.log(JSON.stringify(out));
  const ok = out.experience.paid && out.experience.chips === 0 && out.keep.paid && out.keep.chips > 0 && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL'); await b.close(); fs.unlinkSync(dir + '/ec-page.html'); process.exitCode = ok ? 0 : 1;
})();
