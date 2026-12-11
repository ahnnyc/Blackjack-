// The dealer's remarks (2026-11-29): plays hands at a low and a high rank and records every remark shown.
// Checks: remarks appear at both ranks, the mood follows the rank (the low run's remarks are said below Super Whale, the
// rich run's at Super Whale), the Dealer talks switch silences them (the shuffle call still shows with talk off, by design:
// Mike, 2026-12-07), tapping the bubble closes it, and nothing errors. Hands with more than one remark are counted and
// shown, not failed: a shuffle call, a remark that lands as the next hand starts and the hand's own remark can share a
// hand, and the bubble only ever shows one at a time.
// Usage: node tools/dealer-test.js [shotsdir] (saves pictures of the bubble there).
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const testPage = require('./test-page'), PAGE = 'dealer-test-page.html';
const HOOK = "window.__bj = { get S(){ return S; }, rankNo, minBet, maxBet, dealerSay, dealerPick, render, saveLocal, hideSheets, get hist(){ return history.length; }, get dead(){ return !!S.dead; } }; window.TABLES = TABLES;\n";
// The game's own pacing is sped up in this test copy only (cards dealt 40ms apart instead of 140ms with Animations off),
// so 360 hands take a few minutes, not ten: the remarks and their timing rules are untouched. A ten-minute run was being
// killed by test time limits part way through ("Target page, context or browser has been closed").
const url = testPage(PAGE, HOOK, g => { if (!g.includes('D = reduced ? 140 : 640')) throw new Error('dealer-test: the game pacing line moved'); return g.replace('D = reduced ? 140 : 640', 'D = reduced ? 40 : 640'); });
const cleanup = () => fs.rmSync(dir + '/' + PAGE, { force: true });
const shots = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts/, r => r.abort());
  await p.goto(url); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => {
    Object.assign(__bj.S.settings.rules, { fence: false, stay: false, warn: false, host: false, motion: false });
    window.__said = []; window.__hand = 0;
    new MutationObserver(() => { const t = document.getElementById('dealerSayT').textContent; if (t) window.__said.push({ hand: window.__hand, rank: __bj.rankNo(), t, shuf: document.getElementById('dealerSay').classList.contains('shuf') }); })
      .observe(document.getElementById('dealerSayT'), { childList: true, characterData: true, subtree: true });
    __bj.saveLocal(); __bj.render();
  });
  const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K|250K|1M)$/.test(l);
  // one hand: a bet that sometimes doubles or halves, then random moves; answers any pop-up
  async function play(hands, setup){
    if (setup) await p.evaluate(setup);
    for (let n = 0; n < hands; n++){
      await p.waitForFunction(() => !__bj.S.round, null, { timeout: 8000 }).catch(() => {});
      await p.evaluate(() => {
        const S = __bj.S; __bj.hideSheets(); if (S.bankroll < Math.max(2000, 20 * __bj.minBet())) S.bankroll = Math.max(50000, 40 * __bj.minBet());
        // a bet the table and your chips allow (a bet over your chips isn't dealt, which used to waste a hand's time)
        const min = __bj.minBet(), max = Math.min(__bj.maxBet(), S.bankroll), last = S.lastBet || min, r = Math.random();
        let b = r < 0.15 ? last * 2 : r < 0.3 ? last / 2 : r < 0.35 ? S.bankroll * 0.5 : last;
        S.bet = Math.max(min, Math.min(max, Math.round(b / 5) * 5)); window.__hand++; __bj.render();
      });
      const h0 = await p.evaluate(() => __bj.hist);
      await p.click('#actions button:has-text("Deal")', { timeout: 3000 }).catch(() => {});
      // let the deal start (or, on a blackjack, finish) before looking for moves
      await p.waitForFunction(h0 => !!__bj.S.round || __bj.hist > h0, h0, { timeout: 3000 }).catch(() => {});
      for (let i = 0; i < 400; i++){
        await p.evaluate(() => { if ([...document.querySelectorAll('.sheet')].some(x => !x.hidden)) __bj.hideSheets(); });
        const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
        if (labels.some(isChip) || labels.some(l => l.startsWith('Deal')) || labels.some(l => l.startsWith('Rebet'))) break;
        // out of chips (Borrow / Leave town) or game over: the hand is over; the next hand tops the chips up again
        if (labels.includes('Borrow') || labels.includes('Leave town') || labels.includes('See what happened')) break;
        if (!labels.length){ await p.waitForTimeout(30); continue; }
        const pick = labels[Math.floor(Math.random() * labels.length)];
        await p.click(`#actions button:not([disabled]):text-is("${pick}")`, { timeout: 2000 }).catch(() => {});
      }
    }
    await p.waitForTimeout(400);
  }
  const rich = () => { const S = __bj.S; S.playPres = 6000000; S.bankroll = 2000000; S.open = [true, true, true, true]; __bj.render(); };
  await play(150);
  const low = await p.evaluate(() => window.__said.slice());
  const handsLow = await p.evaluate(() => __bj.hist), deadLow = await p.evaluate(() => __bj.dead);
  await play(150, rich);
  const all = await p.evaluate(() => window.__said.slice());
  const handsHigh = (await p.evaluate(() => __bj.hist)) - handsLow;
  const high = all.slice(low.length);
  // shots of the bubble at both ranks
  if (shots){
    for (const [w, h, tag] of [[390, 797, 'tall'], [375, 600, 'short']]){
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate(() => { __bj.hideSheets(); __bj.dealerSay(__bj.dealerPick('timid')); });
      await p.waitForTimeout(150); await p.screenshot({ path: shots + '/dealer-whale-' + tag + '.png' });
    }
    await p.evaluate(() => { const S = __bj.S; S.playPres = 0; S.bankroll = 995; __bj.hideSheets(); __bj.render(); __bj.dealerSay('Over 21. Can you even count, dumbass?'); });
    await p.setViewportSize({ width: 390, height: 797 }); await p.waitForTimeout(150);
    await p.screenshot({ path: shots + '/dealer-guppy-tall.png' });
  }
  // tapping the bubble closes it
  // (a remark can wait for the result box before it shows, so wait for this one to be up before tapping it)
  await p.waitForFunction(() => !__bj.S.round, null, { timeout: 8000 }).catch(() => {});
  await p.evaluate(() => { __bj.hideSheets(); __bj.dealerSay('Tap test.'); });
  const shown = await p.waitForFunction(() => !document.getElementById('dealerSay').hidden && document.getElementById('dealerSayT').textContent === 'Tap test.', null, { timeout: 5000 }).then(() => true, () => false);
  await p.click('#dealerSay'); await p.waitForTimeout(500);
  const closed = shown && await p.evaluate(() => document.getElementById('dealerSay').hidden);
  // switch off: no more remarks
  // the shuffle notice shows even with talk off (Mike, 2026-12-07), so it does not count here
  const before = await p.evaluate(() => window.__said.length);
  await play(60, () => { __bj.S.settings.rules.dealerTalk = false; });
  const offSaid = await p.evaluate(n => window.__said.slice(n).filter(x => !x.shuf && x.t !== 'Tap test.').map(x => x.t), before);
  const afterOff = offSaid.length;
  const perHand = {}; all.forEach(x => perHand[x.hand] = (perHand[x.hand] || 0) + 1);
  const twice = Object.values(perHand).filter(v => v > 1).length;
  const lowRanks = [...new Set(low.map(x => x.rank))], highRanks = [...new Set(high.map(x => x.rank))];
  console.log(JSON.stringify({ handsLow, deadLow, handsHigh, lowRemarks: low.length, lowRanks, highRemarks: high.length, highRanks,
    handsWithTwo: twice, tapCloses: closed, remarksWhileOff: offSaid, errors: errs }));
  console.log('LOW:\n' + low.map(x => '  ' + x.t).join('\n'));
  console.log('HIGH:\n' + high.map(x => '  ' + x.t).join('\n'));
  await b.close(); cleanup();
  // the mood follows the rank: the low run's remarks are said below Super Whale, the rich run's at Super Whale (rank 6)
  const checks = [
    ['hands played at the low rank (' + handsLow + ')', handsLow > 20 && !deadLow],
    ['hands played at the high rank (' + handsHigh + ')', handsHigh > 20],
    ['remarks at the low rank (' + low.length + ')', low.length > 5],
    ['remarks at the high rank (' + high.length + ')', high.length > 5],
    ['low run said below Super Whale (ranks ' + lowRanks + ')', lowRanks.length > 0 && lowRanks.every(r => r < 6)],
    ['high run said at Super Whale (ranks ' + highRanks + ')', highRanks.includes(6)],
    ['tapping the bubble closes it', closed],
    ['no remarks with Dealer talks off (' + afterOff + ')', afterOff === 0],
    ['no page errors (' + errs.length + ')', !errs.length],
  ];
  for (const [n, ok] of checks) console.log((ok ? 'PASS ' : 'FAIL ') + n);
  const ok = checks.every(c => c[1]);
  console.log((ok ? 'PASS' : 'FAIL') + ': dealer-test');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); cleanup(); console.log('FAIL: dealer-test (crashed)'); process.exit(1); });
