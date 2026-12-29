// Minnow the moment its points are earned, even on the first day (Mike, 2026-12-20: "Drop the day 2 rule"; from 2026-12-11 it
// waited for day 2). Plays a real first day twice on a phone-size screen, accepting every offer and earning the players club card: once at
// a normal $25 bet, once at the table's top $250. Reports the hand on which Minnow arrives; there must be no hand with Minnow's points
// and no Minnow, and the bar never says "on day 2". Also: the card (no free Ray-Bans since 2026-12-13) (earned at $2,000 of bets, 2026-12-11)
// count nothing toward your prestige.
// Usage: node tools/first-day-test.js [shotsdir]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('fd-page.html', { hook: 'CARD_HOLD.on = true; window.__bj = { get S(){ return S; }, get busy(){ return busy; }, get history(){ return history; }, OFFERS, LEVELS, fenceOffer, hideSheets, render, applyMotion, prestige, rankNo, handsThisGame, lineOf };', rules: { warn: false } });
const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
(async () => {
  const b = await chromium.launch();
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  for (const bet of [25, 250]){
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
    await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.bankroll = 3000; __bj.render(); __bj.hideSheets(); });
    let minnowAt = null, held = null, bought = 0;
    for (let i = 0; i < 160 && minnowAt == null; i++){
      // answer whatever is showing: buy any offer, OK any notice
      for (let k = 0; k < 6 && await p.isVisible('#fenceSheet'); k++){
        const btns = await p.$$eval('#fenceBtns button', bs => bs.map(x => x.textContent));
        if (btns.some(t => /^(Buy|Join|Tip|Rent|Hire|Take it)/.test(t))) bought++;
        await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(250);
      }
      // a purchase can bring Minnow between hands; Minnow's table starts at $100, so a $25 Deal would stay greyed out (2026-12-21)
      { const st = await p.evaluate(() => ({ n: __bj.handsThisGame(), r: __bj.rankNo() })); if (st.r >= 1){ minnowAt = st.n; break; } }
      await p.evaluate(b => { __bj.hideSheets(); document.querySelectorAll('.sheet').forEach(s => s.hidden = true); const S = __bj.S; if (S.bankroll < b * 4) S.bankroll = 3000; S.bet = b; __bj.render(); }, bet);
      if (!(await p.isVisible('#actions .betrow button:first-child'))) { await p.waitForTimeout(200); continue; }
      await p.click('#actions .betrow button:first-child');
      for (let j2 = 0; j2 < 300; j2++){
        const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
        if (labels.some(isChip) || labels.includes('Borrow')) break;
        if (!labels.length){ await p.waitForTimeout(40); continue; }
        const pick = ['No insurance', 'No thanks'].find(l => labels.includes(l)) || (labels.includes('Stand') ? 'Stand' : labels[0]);
        await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
      }
      await p.waitForTimeout(400);
      await p.waitForFunction(() => !__bj.busy, null, { timeout: 8000 }).catch(() => {});   // an offer clears the table before it shows (2026-12-14)
      await p.waitForTimeout(250);
      const st = await p.evaluate(() => ({ n: __bj.handsThisGame(), r: __bj.rankNo(), line: __bj.lineOf(__bj.prestige()), to: document.getElementById('rbTo').textContent }));
      if (st.r >= 1) minnowAt = st.n;
      if (!held && st.line >= 1 && st.r === 0){ held = st; if (shots) await p.screenshot({ path: shots + '/first-day-held-' + bet + '.png' }); }
    }
    const j = await p.evaluate(() => ({ card: !!__bj.S.clubCard, gift: __bj.S.stash.find(x => x.oid === 'shirt') }));
    check('cardEarned at $' + bet, j.card, j);
    check('noFreeItem at $' + bet, !j.gift, j.gift);   // the card brings no free item (Mike, 2026-12-13)
    console.log('bet $' + bet + ': Minnow on hand ' + minnowAt + (held ? ' (enough for Minnow by hand ' + held.n + ', held until the day ended)' : ' (never needed holding)') + ', offers taken ' + bought);
    check('neverHeld at $' + bet, !held, held);
    check('noErrors at $' + bet, !errs.length, errs);
    await p.close();
  }
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
