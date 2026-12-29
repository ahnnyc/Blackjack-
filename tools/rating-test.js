// The casino rates your bets: no minimum by rank, but a day whose average bet is under what your prestige is expected to bet
// costs the sponsor's pay, comps, and eye candy and the entourage, and the end-of-day message says why. Nobody is warned
// beforehand. Ranking up mid-day is rated against the lower level. A table needs its minimum bet in chips to sit.
// Usage: node tools/rating-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get history(){ return history; }, prestige, minBet, maxBet, rankNo, hideSheets, render, applyMotion, openTables, tableNo, moveTo }; FEATURES.sponsors = true;   /* these checks cover the sponsor, which is on hold in the game */\n";
const testPage = require('./test-page'), PAGE = 'rating-test-page.html';
const url = testPage(PAGE, HOOK, g => g.replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;"));
const cleanup = () => fs.rmSync(dir + '/' + PAGE, { force: true });
const isChip = l => /^(5|25|100|500|1K|5K|25K|100K)$/.test(l);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const shots = process.argv[2];
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.textContent('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  const sheets = async (shotName) => { const all = []; for (let k = 0; k < 12; k++){ await p.waitForTimeout(400); const s = await sheet(); if (!s) { if (k > 2) break; continue; }
    if (shots && shotName && /^Low bets/.test(s)) await p.screenshot({ path: shots + '/' + shotName + '.png' }); all.push(s); await p.evaluate(() => __bj.hideSheets()); } return all; };
  const playHand = async (bet) => {
    await p.evaluate(b => { const S = __bj.S, m = b || __bj.minBet(); S.bankroll -= m - S.bet; S.bet = m; __bj.render(); }, bet);
    await p.click('#actions .betrow button:first-child');
    for (let i = 0; i < 300; i++) {
      const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (labels.some(isChip) || labels.includes('Borrow')) break;
      if (!labels.length) { await p.waitForTimeout(40); continue; }
      const pick = ['No insurance', 'No thanks'].find(l => labels.includes(l)) || (labels.includes('Stand') ? 'Stand' : labels[0]);
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
      if (await p.isVisible('#warnOk')) await p.click('#warnOk');
    }
  };
  // the last hand of a day, with the day so far already played
  const endOfDay = (day) => p.evaluate(day => { const S = __bj.S, H = __bj.history; const last = H[H.length - 1];
    const n = () => H.filter(r => r.s === S.session).length, end = Math.ceil((n() + 1) / 75) * 75 - 1;   // the hand before the next day ends
    while (n() < end) H.push({ ...last, t: Date.now() }); S.staySeen = end; S.day = day; }, day);   // (it used to reuse hand 149, which worked only while a day's end could be billed twice: 2026-12-15)
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.fence = false; });
  // tables open by rank; nothing says what a rank must bet
  await p.evaluate(() => __bj.openTables()); await p.waitForTimeout(200);
  const rows = await p.$$eval('#tablesList .trow', rs => rs.map(r => r.innerText.replace(/\n+/g, ' / ')));
  check('allOpen', /You’re here/i.test(rows[0]) && /Opens at Minnow/.test(rows[1]) && /Opens at Swordfish/.test(rows[2]) && /Opens at Whale/.test(rows[3]), rows);
  await p.evaluate(() => __bj.hideSheets());
  await playHand(); await sheets();
  // a Whale may sit at the 6-deck table and bet its $25 minimum ($5 until 2026-12-19)
  await p.evaluate(() => { const S = __bj.S; S.presHigh = 0, S.playPres = 300000; S.bankroll = 200000; S.people = { candy:true, crew:true }; __bj.render(); });
  check('whaleAnyBet', (await p.evaluate(() => [__bj.rankNo(), __bj.tableNo(), __bj.minBet(), __bj.maxBet()])).join() === '5,0,25,250', await p.evaluate(() => [__bj.rankNo(), __bj.tableNo(), __bj.minBet(), __bj.maxBet()]));
  // a low day: averaging $250 as a Whale
  await endOfDay({ ok:149, all:149, bills:1000, bet:149 * 250, hands:149, lvl:2500 });
  await playHand(250);
  const low = await sheets('low-whale');
  const lowMsg = low.find(s => /^Low bets/.test(s)) || '';
  check('lowDay', /Your average bet today was \$250, under what the casino expects from a Whale \(\$2,500\)\. \/ Your sponsor, a watch brand, paid nothing \(\$[\d,.]+ missed\)\. \/ The casino cut today’s comps to match your bets: \$[\d,]+ of the \$[\d,]+ it comped on your room and meals, taken from your chips\. \/ Your eye candy and entourage left\.$/.test(lowMsg), low);
  check('peopleGone', JSON.stringify(await p.evaluate(() => __bj.S.people)) === '{}', await p.evaluate(() => __bj.S.people));
  check('noWarningBefore', !low.some(s => /expects|average bet/.test(s) && !/^Low bets/.test(s)), low);
  // a good day at the Whale's level: the sponsor pays
  await p.evaluate(() => { __bj.moveTo(1); __bj.render(); });
  await endOfDay({ ok:149, all:149, bills:1000, bet:149 * 2500, hands:149, lvl:2500 });
  await playHand(2500);
  const good = await sheets();
  check('ratedDay', good.some(s => /^Your sponsor \| .*pays/.test(s)) && !good.some(s => /^Low bets/.test(s)), good);
  // ranked up to Whale this afternoon, after a morning as a Shark at $250: rated against the Shark's $250
  await endOfDay({ ok:149, all:149, bills:1000, bet:149 * 260, hands:149, lvl:250 });
  await playHand(2500);
  const up = await sheets();
  check('rankUpMidDay', !up.some(s => /^Low bets/.test(s)), up);
  // a Super Whale betting $100 (1% of the $10,000 expected) loses 99% of the day's comps (2026-12-19)
  await p.evaluate(() => { const S = __bj.S; S.presHigh = 0, S.playPres = 6000000; S.bankroll = 2000000; __bj.moveTo(1); __bj.render(); });
  await endOfDay({ ok:149, all:149, bills:0, bet:149 * 100, hands:149, lvl:10000, comped:2500 });
  const before = await p.evaluate(() => __bj.S.bankroll);
  await playHand(100);
  const sw = await sheets('low-super');
  const swMsg = sw.find(s => /^Low bets/.test(s)) || '';
  check('superLosesComps', /under what the casino expects from a Super Whale \(\$10,000\)\. \/ The casino cut today’s comps to match your bets: \$10,955 of the \$11,066 it comped on your room and meals, taken from your chips\.$/.test(swMsg), sw);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); cleanup();
  for (const n of Object.keys(out).filter(n => n !== 'errors' && n !== 'fails')) console.log((fails.includes(n) ? 'FAIL ' : 'PASS ') + n);
  console.log((errs.length ? 'FAIL' : 'PASS') + ' no page errors' + (errs.length ? ' (' + errs.length + ')' : ''));
  console.log(fails.length || errs.length ? 'FAIL: rating-test' : 'PASS: rating-test');
  process.exit(fails.length || errs.length ? 1 : 0);
})().catch(e => { console.error(e); cleanup(); console.log('FAIL: rating-test (crashed)'); process.exit(1); });
