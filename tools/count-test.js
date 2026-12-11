// Counts every card seen on screen independently (Hi-Lo) and compares with the count the game shows.
// Since 2026-12-03 the game shows the TRUE count only (the bar's knob, its "Count +n" label and the hidden #tcV; Mike:
// "I don't know what the two counts mean"), so the running count is no longer on screen. The check is therefore:
// (1) the game's own running count equals the one counted here from the cards on screen, and (2) the true count shown
// equals that running count divided by the decks left, rounded down to a whole number, as the game says it uses it.
// Decks left come from the shoe (no longer shown). Usage: node tools/count-test.js
const { chromium, devices } = require('playwright'); const fs = require('fs');
const testPage = require('./test-page');
const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, counts, needShuffle, hideSheets, applyMotion, render };\n";
const url = testPage('count-test-page.html', HOOK);
const val = l => { const r = l.split(' of ')[0]; return ['2','3','4','5','6'].includes(r) ? 1 : ['10','J','Q','K','A'].includes(r) ? -1 : 0; };
const signed = n => n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone SE'], reducedMotion: 'reduce' });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(800);
  await p.click('#bankStart');
  // the offers and bills from Guy would stop the hands; they are not what this test is about
  // the dealer's chat and the card animations only slow the run down
  await p.evaluate(() => { Object.assign(__bj.S.settings.rules, { fence: false, stay: false, dealerTalk: false, talk: 0, motion: false }); __bj.applyMotion(); __bj.S.fenceLast = 1e9;
    // a one-deck shoe at this table, so its cut card comes within the run and the count is seen to start again after the shuffle
    const arr = []; for (let c = 0; c < 52; c++) arr.push(c);
    for (let i = 51; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    __bj.S.shoe = arr; __bj.S.pos = 0; __bj.S.shoeDecks = __bj.S.settings.decks; __bj.render(); });
  const fails = []; const lines = [];
  const check = (name, ok, got) => { lines.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(name); };
  check('count bar on by default', await p.isVisible('#countBox'), await p.isVisible('#countBox'));
  const onScreen = async () => p.$$eval('#table .card:not(.back)', es => es.map(e => e.getAttribute('aria-label')));
  const closeSheets = async () => { for (let k = 0; k < 6 && await p.evaluate(() => !!document.querySelector('.sheet:not([hidden])')); k++) { await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(200); } };
  // what the game shows, against what we expect from our own running count
  const compare = async (when, rc) => {
    const g = await p.evaluate(() => ({ rc: __bj.counts().rc, left: __bj.S.shoe ? __bj.S.shoe.length - __bj.S.pos : 0, tc: document.getElementById('tcV').textContent, aria: document.getElementById('cbar').getAttribute('aria-label') }));
    const decks = g.left / 52, tc = Math.floor(Math.round(rc / Math.max(decks, 0.5) * 10) / 10);
    const ok = g.rc === rc && g.tc === signed(tc) && g.aria === 'Count ' + signed(tc);
    return { when, expectedRc: rc, gameRc: g.rc, expectedTc: signed(tc), shown: g.tc, aria: g.aria, ok };
  };
  let past = 0; const checks = []; let midShot = false, shuffles = 0, nonZero = 0;
  for (let round = 0; round < 14; round++) {
    await closeSheets();
    for (let k = 0; k < 10 && await p.evaluate(() => __bj.S.bet < 25); k++) { await p.click('#actions .chip.c25:not([disabled])'); await p.waitForTimeout(150); }
    await p.click('#actions button:has-text("Deal")');
    for (let i = 0; i < 400; i++) {
      const st = await p.evaluate(() => ({ phase: __bj.R && __bj.R.phase, busy: __bj.busy }));
      if (st.phase === 'done' && !st.busy) break;
      const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (st.busy || !labels.length) { await p.waitForTimeout(40); continue; }
      if (labels.includes('Stand') && st.phase === 'player') {
        const mid = (await onScreen()).reduce((a, l) => a + val(l), 0);
        checks.push(await compare('mid-hand ' + round, past + mid));
        if (!midShot) { await p.screenshot({ path: dir + '/count-open.png' }); midShot = true; }
      }
      const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l));
      if (!pick) { await p.waitForTimeout(40); continue; }
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
    }
    // a shoe past its cut card is shuffled after the hand: the count starts again from zero
    const shuffle = await p.evaluate(() => __bj.needShuffle());
    if (shuffle) {
      await p.waitForFunction(() => __bj.R.fresh && !__bj.busy, null, { timeout: 30000 }).catch(() => {});
      past = 0; shuffles++;
      checks.push(await compare('after shuffle ' + round, 0));
    } else {
      past += (await onScreen()).reduce((a, l) => a + val(l), 0);
      checks.push(await compare('after hand ' + round, past));
    }
    if (past) nonZero++;
  }
  const bad = checks.filter(c => !c.ok);
  check('every count shown matches the cards seen (' + checks.length + ' checks)', bad.length === 0, bad);
  check('the running count moved off zero at some point (so the check means something)', nonZero > 0, nonZero);
  check('a shuffle came and the count started again from zero', shuffles > 0, shuffles);
  check('no page errors', errs.length === 0, errs);
  console.log(lines.join('\n'));
  console.log(JSON.stringify({ checks: checks.length, shuffles, lastTrueCount: await p.textContent('#tcV') }));
  console.log(fails.length ? 'FAIL: ' + fails.length + ' check(s) failed' : 'ALL PASS');
  if (fails.length) process.exitCode = 1;
  await b.close();
  try { fs.unlinkSync(dir + '/count-test-page.html'); } catch (e) {}
})();
