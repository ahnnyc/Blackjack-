// No betting while a purchase plays out (Mike, 2026-12-18: "When a purchase is showing dealers comment and rank percentage
// animation, don't allow player to place bet. Take the deal button off"). Buys a cigar (a treat: the "+N prestige toward" count runs;
// the dealer says nothing since 2026-12-20) with a bet already down, and checks: during the remark and the count every chip and the clear
// square are off, the Deal button can't be seen or tapped, and tapping a chip adds nothing. As soon as the last number lands, with the box
// still up, all are back (Mike, 2026-12-23: "activate the rebet button as soon as the offer rollup is completed"); then Rebet and Deal
// really work and dealing puts the box away.
// It also checks the dealer stays silent and the lock ends with the count.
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
  const state = () => p.evaluate(() => { const deal = [...document.querySelectorAll('#actions button')].find(x => /^(Deal|Repeat last bet|Place your bet|Bet at least)/.test(x.textContent));
    const chips = [...document.querySelectorAll('#actions .chip')];
    return { bet: __bj.S.bet, dealSeen: !!deal && getComputedStyle(deal.closest('.row')).visibility !== 'hidden', dealOn: !!deal && !deal.disabled,
      chipsOn: chips.filter(c => !c.disabled).length, clearOn: !document.getElementById('clearChip').disabled,
      num: (document.querySelector('#reveal .rv-n') || {}).textContent || '', remark: !document.getElementById('dealerSay').hidden, reveal: !document.getElementById('reveal').hidden,
      dealTop: deal ? Math.round(deal.getBoundingClientRect().top) : null }; });
  const before = await state();
  check('readyBefore', before.dealSeen && before.dealOn && before.chipsOn > 0 && before.bet === 25, before);
  await p.evaluate(() => { __bj.fenceOffer(__bj.offer('cigar')); }); await p.waitForTimeout(900);
  await p.click('#fenceBtns button.primary'); await p.waitForTimeout(300);
  const during = [], tries = [];
  let sawReveal = false, spoke = false;   // no remark on a purchase since 2026-12-20 (Mike: "Get rid of the dealer comments that display after a purchase"), so the lock lasts only as long as the roll-up
  for (let i = 0; i < 300; i++){ const s = await state(); if (s.reveal) sawReveal = true; if (s.remark) spoke = true; if (sawReveal && s.dealSeen) break; during.push(s);
    if (i === 2 || i === 15){ await p.click('.chip.c25', { force: true }).catch(() => {}); tries.push(await p.evaluate(() => __bj.S.bet)); }
    await p.waitForTimeout(100); }
  check('countNoRemark', sawReveal && !spoke && during.length < 200, { sawReveal, spoke, samples: during.length });
  check('noDealWhileShowing', during.every(s => !s.dealSeen && !s.dealOn), during.filter(s => s.dealSeen || s.dealOn));
  check('chipsOffWhileShowing', during.every(s => s.chipsOn === 0 && !s.clearOn), during.filter(s => s.chipsOn || s.clearOn));
  check('chipTapAddsNothing', tries.every(t => t === 25), tries);
  check('nothingJumps', during.every(s => s.dealTop === before.dealTop), during.map(s => s.dealTop));
  const after = await state(), landed = await p.evaluate(() => { const n = document.querySelector('#reveal .rv-n'); return { still: !document.getElementById('reveal').hidden, last: n.classList.contains('last'), num: n.textContent }; });
  check('backAsCountLands', after.reveal && landed.still && landed.last, { after, landed });
  await p.waitForTimeout(400); check('numberWasFinal', (await state()).num === landed.num, landed);
  check('backAfter', after.dealSeen && after.dealOn && after.chipsOn > 0 && after.clearOn, after);
  // Rebet, tapped while the box is still up, puts the bet down; Deal then deals and the box goes
  await p.evaluate(() => { __bj.S.bet = 0; __bj.S.lastBet = 50; __bj.render(); __bj.fenceOffer(__bj.offer('cigar')); }); await p.waitForTimeout(900);
  await p.click('#fenceBtns button.primary');
  await p.waitForFunction(() => !document.getElementById('reveal').hidden, null, { timeout: 5000 });
  const re = p.locator('#actions button', { hasText: /bet \$/ }); check('rebetHiddenCounting', !(await re.isVisible()), 'seen');
  await re.waitFor({ state: 'visible', timeout: 30000 }); await re.click(); await p.waitForTimeout(150);
  const rb = await state(); check('rebetWorksBoxUp', rb.reveal && rb.bet === 50, rb);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await p.locator('#actions button', { hasText: /^(Deal|Repeat last bet|Place your bet|Bet at least)/ }).click(); await p.waitForTimeout(600);
  const gone = await p.evaluate(() => document.getElementById('reveal').hidden);
  await p.waitForFunction(() => !!__bj.S.round || !!document.querySelector('#hands .card'), null, { timeout: 20000 }).catch(() => {});   // the first deal shuffles first
  const dl = await p.evaluate(() => ({ round: !!__bj.S.round || !!document.querySelector('#hands .card'), reveal: !document.getElementById('reveal').hidden })); dl.reveal = dl.reveal || !gone; check('dealPutsBoxAway', dl.round && !dl.reveal, dl);
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); require('fs').unlinkSync(__dirname + '/bl-page.html'); process.exit(fails.length ? 1 : 0);
})();
