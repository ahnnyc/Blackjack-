// Proves the game installs its offline copy and then plays with the connection off.
// Usage: node tools/offline-test.js [address] [picture.png]; with no address it serves its own copy (2026-12-11).
const { chromium, devices } = require('playwright');
(async () => {
  const site = process.argv[2] ? null : await require('./serve')(), url = process.argv[2] || site.url;
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  const controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');

  await ctx.setOffline(true);
  await p.reload();
  await p.waitForTimeout(1200); if (await p.isVisible('#fenceSheet')) { await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300); }   // the Welcome back message
  const title = await p.title();
  const bank = await p.textContent('#bankAmt');
  // play three hands offline
  let played = 0;
  for (let i = 0; i < 600 && played < 4; i++) {   // three whole hands: stops as the fourth is dealt
    if (await p.isVisible('#fenceSheet')) { await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300); continue; }   // Welcome back, a bill or an offer
    const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
    if (!labels.length) { await p.waitForTimeout(80); continue; }
    if (labels.some(l => /^(Deal|Repeat last bet|Place your bet|Bet at least)/.test(l))) { const bets = labels.some(l => /Repeat last bet/.test(l)); await p.click('#actions .betrow button:first-child'); if (!bets) played++; continue; }   // red: it puts the last bet down first
    if (labels.some(l => /^(5|25|100|500|1K)$/.test(l))) { await p.click('#actions .chip:not([disabled])'); continue; }
    const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0];
    await p.click(`#actions button:not([disabled]):text-is("${pick}")`); if (await p.isVisible('#warnOk')) await p.click('#warnOk');
  }
  await p.waitForTimeout(3000);
  await p.reload();
  const hist = await p.evaluate(() => JSON.parse(localStorage.getItem('cg.history.v2') || '[]').length);
  await p.screenshot({ path: process.argv[3] || require('os').tmpdir() + '/offline.png' });
  console.log(JSON.stringify({ controlled, offlineTitle: title, bankAfterOfflineReload: bank, handsRecordedOffline: hist, errors: errs }));
  await b.close(); if (site) await site.close();
  const ok = controlled && /Vegas Whale/.test(title) && /\$/.test(bank || '') && hist >= 3 && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL'); process.exitCode = ok ? 0 : 1;
})();
