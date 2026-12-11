// Both charts must show winnings/losses (not bankroll), ignore the cashier, and agree with the hands.
// Plays hands, borrows $1,000 on a players club card through the Credit button, plays more, pays $200 back, then checks
// the Current roll chart's readout says how far up or down the hands alone put you; then starts over and checks both
// charts again (Current roll: this game's hands; Lifetime: every hand). The card line itself comes from Guy's real
// players-club-card offer (at the start of a game there is no line to borrow on). Usage: node tools/chart-test.js
const { chromium, devices } = require('playwright'); const fs = require('fs');
const testPage = require('./test-page');
const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, hideSheets, render, applyMotion, minBet, fenceOffer, OFFERS, get sheetQueue(){ return sheetQueue; } };\n";
const url = testPage('chart-test-page.html', HOOK);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const fails = []; const lines = [];
  const check = (name, ok, got) => { lines.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(name); };
  await p.goto(url); await p.waitForTimeout(800);
  await p.click('#bankStart');
  const quiet = () => p.evaluate(() => { Object.assign(__bj.S.settings.rules, { fence: false, stay: false, dealerTalk: false, talk: 0, motion: false }); __bj.applyMotion(); __bj.S.fenceLast = 1e9; __bj.render(); });
  await quiet();
  const closeSheets = async () => { await p.evaluate(() => { __bj.sheetQueue.length = 0; }); for (let k = 0; k < 6 && await p.evaluate(() => !!document.querySelector('.sheet:not([hidden])')); k++) { await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(200); } };
  const playHands = async n => {
    for (let k = 0; k < n; k++) {
      await closeSheets();
      for (let j = 0; j < 20 && await p.evaluate(() => __bj.S.bet < __bj.minBet()); j++) {
        const c = (await p.$('#actions .chip.c25:not([disabled])')) || (await p.$('#actions .chip:not([disabled])'));
        await c.click(); await p.waitForTimeout(80);
      }
      await p.click('#actions button:has-text("Deal")');
      for (let i = 0; i < 400; i++) {
        const st = await p.evaluate(() => ({ phase: __bj.R && __bj.R.phase, busy: __bj.busy }));
        if (st.phase === 'done' && !st.busy) break;
        const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
        if (st.busy || !labels.length) { await p.waitForTimeout(50); continue; }
        const pick = labels.includes('Stand') ? 'Stand' : ['No insurance', 'No thanks'].find(l => labels.includes(l));
        if (!pick) { await p.waitForTimeout(50); continue; }
        await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
      }
      await p.waitForTimeout(600);
    }
  };
  const nets = () => p.evaluate(() => { const S = JSON.parse(localStorage.getItem('cg.state.v2')); const H = JSON.parse(localStorage.getItem('cg.history.v2') || '[]');
    const r2 = v => Math.round(v * 100) / 100;
    return { session: r2(H.filter(r => r.s === S.session).reduce((a, r) => a + r.n, 0)), all: r2(H.reduce((a, r) => a + r.n, 0)), hands: H.length, bank: S.bankroll, start: (S.sessions.find(x => x.s === S.session) || {}).start }; });
  const words = v => v > 0 ? 'up $' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0 }) : v < 0 ? 'down $' + (-v).toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0 }) : 'even';
  const openRecord = async () => { await closeSheets(); await p.click('#openMenu'); await p.click('#openRecord'); await p.waitForTimeout(400); };
  const out = {};
  await playHands(6);
  // a players club card from Guy, so there is a line to borrow on
  await p.evaluate(() => { __bj.S.settings.rules.fence = true; __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'storecard')); }); await p.waitForTimeout(300);
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(300); await closeSheets(); await quiet();
  check('took the players club card', await p.evaluate(() => !!__bj.S.line), await p.evaluate(() => __bj.S.line));
  // borrow $1,000 through the Credit button
  await p.click('#openCredit'); await p.waitForTimeout(200);
  if (!(await p.isVisible('#cardBorrow'))) await p.click('#cardBorTab');
  await p.click('#cardPresets button:text-is("+$1,000")'); await p.click('#cardBorrow'); await p.waitForTimeout(800);
  const borrowed = await p.evaluate(() => __bj.S.card);
  check('borrowed $1,000 on the card (plus its fee)', borrowed >= 1000, borrowed);
  await playHands(2);
  // pay $200 back
  await closeSheets();
  await p.click('#openCredit'); await p.waitForTimeout(200);
  if (!(await p.isVisible('#cardPay'))) await p.click('#cardPayTab');
  await p.fill('#cardPayIn', '200'); await p.dispatchEvent('#cardPayIn', 'input'); await p.click('#cardPay'); await p.waitForTimeout(800);
  const owed = await p.evaluate(() => __bj.S.card);
  check('paid $200 back', Math.abs(owed - (borrowed - 200)) < 0.01, { borrowed, owed });
  let n = await nets();
  check('the cashier moved the bankroll away from start + hands (so the chart has something to ignore)', Math.abs(n.bank - (n.start + n.session)) > 1, n);
  await openRecord();
  let r1 = await p.textContent('#chartRead1'), r2 = await p.textContent('#chartRead2');
  out.firstBankroll = { net: n.session, currentChartSays: r1, lifetimeChartSays: r2 };
  check('first game: Current roll chart = the hands, not the bankroll', r1.startsWith('Now ' + words(n.session)), { want: 'Now ' + words(n.session), got: r1 });
  check('first game: Lifetime chart = the hands', r2.startsWith('Now ' + words(n.all)), { want: 'Now ' + words(n.all), got: r2 });
  await p.screenshot({ path: dir + '/chart-updown.png' });
  // a second bankroll: Start over (from the Record page), then the opening message
  await p.click('#newBankBtn'); await p.click('#bankStart'); await p.waitForTimeout(300);
  if (await p.isVisible('#bankStart')) { await p.click('#bankStart'); await p.waitForTimeout(300); }
  await quiet();
  const sess = await p.evaluate(() => __bj.S.session);
  check('started a second game', sess > 1, sess);
  await playHands(3);
  n = await nets();
  await openRecord();
  r1 = await p.textContent('#chartRead1'); r2 = await p.textContent('#chartRead2');
  out.secondBankroll = { sessionNet: n.session, lifetimeNet: n.all, currentChartSays: r1, lifetimeChartSays: r2 };
  check('second game: Current roll chart = this game\'s hands', r1.startsWith('Now ' + words(n.session)), { want: 'Now ' + words(n.session), got: r1 });
  check('second game: Lifetime chart = every hand', r2.startsWith('Now ' + words(n.all)), { want: 'Now ' + words(n.all), got: r2 });
  out.yLabels = await p.$$eval('#chart1 svg text', ts => ts.map(t => t.textContent));
  check('the chart has its axis labels', out.yLabels.includes('Start') && out.yLabels.some(t => /^Hand \d/.test(t)), out.yLabels);
  check('no page errors', errs.length === 0, errs);
  console.log(JSON.stringify(out, null, 1));
  console.log(lines.join('\n'));
  console.log(fails.length ? 'FAIL: ' + fails.length + ' check(s) failed' : 'ALL PASS');
  if (fails.length) process.exitCode = 1;
  await b.close();
  try { fs.unlinkSync(dir + '/chart-test-page.html'); } catch (e) {}
})();
