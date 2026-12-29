// The game picks up a new version when it comes back on screen, without being closed (2026-12-15).
// Checks: nothing happens when the site hasn't changed; with a new version up, a hand in play is never cut off; once the
// table is calm the game reloads itself into the new version, with the same chips, the bet already down, and no second
// "Welcome back"; with the connection off, coming back on screen does nothing.
const { chromium, devices } = require('playwright');
const fs = require('fs');
// Usage: node tools/live-update-test.js (serves its own copy)
(async () => {
  const site = await require('./serve')(), url = site.url, file = site.dir + '/index.html';
  const original = fs.readFileSync(file, 'utf8');
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  let loads = 0; p.on('load', () => loads++);
  await p.goto(url);
  await p.evaluate(() => navigator.serviceWorker.ready);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.waitForTimeout(500);
  const backOnScreen = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
  const closeSheets = async () => { for (let i = 0; i < 8 && await p.isVisible('#fenceSheet'); i++) { await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300); } };
  const labels = () => p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
  const result = {};
  const st = async () => { const s = await p.evaluate(require('./open-save').READ) || {}; return p.evaluate(s => { return { bank: s.bankroll, bet: s.bet, round: !!s.round,
    hands: JSON.parse(localStorage.getItem('cg.history.v2') || '[]').length }; }, s); };   // the game's own save on the phone
  const inHand = async () => (await labels()).some(x => ['Stand', 'Hit', 'No insurance', 'No thanks'].includes(x));   // a hand waiting on your choice
  const betting = async () => (await labels()).some(x => /^(5|25|100|500|1K)$/.test(x));

  // 1. Site unchanged: coming back on screen leaves the game alone.
  let l0 = loads; await backOnScreen(); await p.waitForTimeout(3500);
  result.noChangeNoReload = loads === l0;

  // 2. A new version goes up while a hand is in play.
  // deal until a hand has a choice to make (a blackjack ends at once)
  for (let tries = 0; tries < 10 && !(await inHand()); tries++) {
    await closeSheets();
    for (let i = 0; i < 40 && !(await labels()).some(x => /^(5|25|100|500|1K)$/.test(x)); i++) await p.waitForTimeout(150);
    await p.click('#actions .chip:not([disabled])'); await p.click('#actions .betrow button:first-child');
    for (let i = 0; i < 20 && await betting(); i++) await p.waitForTimeout(150);   // the deal has begun (2026-12-18: the chips can still show just after Deal, which read as "between hands")
    await p.waitForTimeout(500);
    for (let i = 0; i < 100 && !(await inHand()) && !(await betting()); i++) await p.waitForTimeout(150);   // the first deal shuffles first
  }
  result.handInPlay = await inHand();
  const mark = /<meta name="vw-build" content="([^"]+)">/.exec(original)[1];
  fs.writeFileSync(file, original.replace(mark, 'test-new-version').replace('</title>', '</title><!-- NEW-VERSION -->'));
  l0 = loads; await backOnScreen(); await p.waitForTimeout(4000);
  result.handNotCutOff = loads === l0 || !result.handInPlay;
  // finish the hand: Stand, then let the result show
  for (let i = 0; i < 100 && (await inHand() || !(await betting())); i++) {   // until the chips are back: a hand still being dealt has no buttons yet (2026-12-18)
    const ls = await labels();
    const pick = ['Stand', 'No insurance', 'No thanks'].find(x => ls.includes(x));
    if (pick) { await p.click(`#actions button:not([disabled]):text-is("${pick}")`); if (await p.isVisible('#warnOk')) await p.click('#warnOk'); }
    await p.waitForTimeout(150);
  }
  await closeSheets();
  // put a chip down for the next hand: it must still be there after the update
  await p.waitForTimeout(500);
  await p.click('#actions .chip:not([disabled])'); await p.waitForTimeout(200);
  const before = await st();
  // 3. The calm table: the game reloads itself into the new version.
  for (let i = 0; i < 40 && loads === l0; i++) await p.waitForTimeout(250);
  await p.waitForTimeout(2500);
  result.reloadedWhenCalm = loads > l0;
  result.isNewVersion = await p.evaluate(() => document.documentElement.outerHTML.includes('NEW-VERSION'));
  const after = await st();
  result.betOnScreen = await p.$$eval('#actions button', bs => bs.some(x => /^Deal \$/.test(x.textContent)));
  result.sameChips = after.bank === before.bank && after.bet === before.bet && after.hands === before.hands && after.bet > 0 && result.betOnScreen;
  result.noWelcomeBack = !(await p.isVisible('#fenceSheet') && /Welcome back/.test(await p.textContent('#fenceSheet')));

  // 4. The new version is now the one running: coming back on screen again does nothing.
  l0 = loads; await backOnScreen(); await p.waitForTimeout(3500);
  result.noReloadLoop = loads === l0;

  // 5. Offline: coming back on screen with a newer version up but no connection does nothing and shows no error.
  fs.writeFileSync(file, original.replace(mark, 'test-newer-still'));
  await ctx.setOffline(true);
  l0 = loads; await backOnScreen(); await p.waitForTimeout(3500);
  result.offlineQuiet = loads === l0;
  await ctx.setOffline(false);

  result.errors = errs;
  console.log(JSON.stringify({ before, after, ...result }));
  await b.close(); await site.close();
  const ok = result.noChangeNoReload && result.handInPlay && result.handNotCutOff && result.reloadedWhenCalm && result.isNewVersion
    && result.sameChips && result.noWelcomeBack && result.noReloadLoop && result.offlineQuiet && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL'); process.exitCode = ok ? 0 : 1;
})();
