// No betting while a purchase plays out (Mike, 2026-12-18: "When a purchase is showing dealers comment and rank percentage
// animation, don't allow player to place bet. Take the deal button off"). Buys a cigar (a treat: the dealer remarks, then the
// "+N% toward" count runs) with a bet already down, and checks: during the remark and the count every chip and the clear
// square are off, the Deal button can't be seen or tapped, and tapping a chip adds nothing; once the box has gone, all are back.
// Usage: node tools/buy-lock-test.js   (reads tools/game.html)
const { chromium } = require('playwright');
const url = require('./page')('bl-page.html', { hook: 'window.__bj = { get S(){ return S; }, hideSheets, render, fenceOffer, offer: id => OFFERS.find(o => o.id === id) };' });
(async () => {
  const b = await chromium.launch();
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto(url); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.bankroll = 20000; __bj.render(); });
  await p.click('.chip.c25'); await p.waitForTimeout(900);
  const state = () => p.evaluate(() => { const deal = [...document.querySelectorAll('#actions button')].find(x => /^Deal/.test(x.textContent));
    const chips = [...document.querySelectorAll('#actions .chip')];
    return { bet: __bj.S.bet, dealSeen: !!deal && getComputedStyle(deal.closest('.row')).visibility !== 'hidden', dealOn: !!deal && !deal.disabled,
      chipsOn: chips.filter(c => !c.disabled).length, clearOn: !document.getElementById('clearChip').disabled,
      remark: !document.getElementById('dealerSay').hidden, reveal: !document.getElementById('reveal').hidden,
      dealTop: deal ? Math.round(deal.getBoundingClientRect().top) : null }; });
  const before = await state();
  check('readyBefore', before.dealSeen && before.dealOn && before.chipsOn > 0 && before.bet === 25, before);
  await p.evaluate(() => { __bj.fenceOffer(__bj.offer('cigar')); }); await p.waitForTimeout(900);
  await p.click('#fenceBtns button.primary'); await p.waitForTimeout(300);
  const during = [], tries = [];
  let sawRemark = false;   // the remark comes after the roll-up since 2026-12-19, so wait until it too has gone
  for (let i = 0; i < 60; i++){ const s = await state(); if (s.remark) sawRemark = true; if (sawRemark && !s.remark && !s.reveal) break; during.push(s);
    if (i === 2 || i === 10){ await p.click('.chip.c25', { force: true }).catch(() => {}); tries.push(await p.evaluate(() => __bj.S.bet)); }
    await p.waitForTimeout(500); }
  check('sawRemarkAndCount', during.some(s => s.remark) && during.some(s => s.reveal), during.length);
  check('noDealWhileShowing', during.every(s => !s.dealSeen && !s.dealOn), during.filter(s => s.dealSeen || s.dealOn));
  check('chipsOffWhileShowing', during.every(s => s.chipsOn === 0 && !s.clearOn), during.filter(s => s.chipsOn || s.clearOn));
  check('chipTapAddsNothing', tries.every(t => t === 25), tries);
  check('nothingJumps', during.every(s => s.dealTop === before.dealTop), during.map(s => s.dealTop));
  await p.waitForTimeout(1200); const after = await state();
  check('backAfter', after.dealSeen && after.dealOn && after.chipsOn > 0 && after.clearOn, after);
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); require('fs').unlinkSync(__dirname + '/bl-page.html'); process.exit(fails.length ? 1 : 0);
})();
