// No Minnow before the first day ends (Mike, 2026-12-11: "i don't want to jump the player straight to minnow. They should play a
// day before"). Plays a real first day twice on a phone-size screen, accepting every offer and joining the players club: once at
// a normal $25 bet, once at the table's top $250. Reports the hand on which Minnow arrives, which must be no sooner than hand 75, when the first day ends;
// while held, the rank bar says "Minnow on day 2". Also: joining the club moves you at most 10% toward Minnow (the purchase
// cap of 2026-12-10), and the free Ray-Bans count nothing.
// Usage: node tools/first-day-test.js [shotsdir]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('fd-page.html', { hook: 'FIRST_DAY_HOLD.on = true; window.__bj = { get S(){ return S; }, get history(){ return history; }, OFFERS, LEVELS, fenceOffer, hideSheets, render, applyMotion, prestige, rankNo, handsThisGame, lineOf };', rules: { warn: false } });
const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
(async () => {
  const b = await chromium.launch();
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  for (const bet of [25, 250]){
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(1500); await p.click('#bankStart'); await p.waitForTimeout(400);
    await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.bankroll = 3000; __bj.render(); __bj.hideSheets(); });   // enough to be offered the club
    // join the club first thing
    const p0 = await p.evaluate(() => __bj.prestige());
    await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'club'))); await p.waitForTimeout(300);
    await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(400);
    const j = await p.evaluate(() => ({ p: __bj.prestige(), gift: __bj.S.stash.find(x => x.oid === 'shirt') }));
    if (bet === 25){
      check('clubWithinCap (' + (j.p - p0) + ' of 1,000)', j.p - p0 >= 10 && j.p - p0 <= 100, j.p - p0);
      check('giftCountsNothing', j.gift && j.gift.paid === 0 && !j.gift.bonus, j.gift);
    }
    let minnowAt = null, held = null, bought = 0;
    for (let i = 0; i < 160 && minnowAt == null; i++){
      // answer whatever is showing: buy any offer, OK any notice
      for (let k = 0; k < 6 && await p.isVisible('#fenceSheet'); k++){
        const btns = await p.$$eval('#fenceBtns button', bs => bs.map(x => x.textContent));
        if (btns.some(t => /^(Buy|Join|Tip|Rent|Hire|Take it)/.test(t))) bought++;
        await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(250);
      }
      await p.evaluate(b => { __bj.hideSheets(); document.querySelectorAll('.sheet').forEach(s => s.hidden = true); const S = __bj.S; if (S.bankroll < b * 4) S.bankroll = 3000; S.bet = b; __bj.render(); }, bet);
      if (!(await p.isVisible('#actions button:has-text("Deal")'))) { await p.waitForTimeout(200); continue; }
      await p.click('#actions button:has-text("Deal")');
      for (let j2 = 0; j2 < 300; j2++){
        const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
        if (labels.some(isChip) || labels.includes('Borrow')) break;
        if (!labels.length){ await p.waitForTimeout(40); continue; }
        const pick = ['No insurance', 'No thanks'].find(l => labels.includes(l)) || (labels.includes('Stand') ? 'Stand' : labels[0]);
        await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
      }
      await p.waitForTimeout(400);
      const st = await p.evaluate(() => ({ n: __bj.handsThisGame(), r: __bj.rankNo(), line: __bj.lineOf(__bj.prestige()), to: document.getElementById('rbTo').textContent }));
      if (st.r >= 1) minnowAt = st.n;
      if (!held && st.line >= 1 && st.r === 0){ held = st; if (shots) await p.screenshot({ path: shots + '/first-day-held-' + bet + '.png' }); }
    }
    console.log('bet $' + bet + ': Minnow on hand ' + minnowAt + (held ? ' (enough for Minnow by hand ' + held.n + ', held until the day ended)' : ' (never needed holding)') + ', offers taken ' + bought);
    check('noMinnowBeforeDay1 at $' + bet, minnowAt == null || minnowAt >= 75, minnowAt);
    if (held) check('barSaysAfterDay1 at $' + bet, held.to === 'Minnow on day 2', held);
    check('noErrors at $' + bet, !errs.length, errs);
    await p.close();
  }
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
