// Counts every card seen on screen independently (Hi-Lo) and compares with the count bar. Since 2026-12-03 the bar shows
// the true count (the running count over the decks left, rounded down), so the test divides its own running count by the
// decks left in the shoe, read from the game, and checks the bar's label ("Count +2").
const { chromium, devices } = require('playwright');
const dir = __dirname; require('./page')('count-page.html', { hook: 'window.__bj = { get S(){ return S; } };', rules: { fence: false, warn: false }, cover: true, autoClose: true });
const val = l => { const r = l.split(' of ')[0]; return ['2','3','4','5','6'].includes(r) ? 1 : ['10','J','Q','K','A'].includes(r) ? -1 : 0; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone SE'] });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/count-page.html');
  await p.click('#bankStart');
  await p.evaluate(() => { __bj.S.fenceLast = 1e9; });   // no offers between hands: an offer sweeps the cards off first (2026-12-14), before this test has counted them
  await p.waitForSelector('#countBox:not([hidden])');   // the count bar is on by default (no Count button since 2026-12-04)
  const shown = async () => Number((await p.getAttribute('#cbar', 'aria-label')).replace('Count ', '').replace('−', '-').replace('+', ''));
  const trueOf = async rc => { const d = await p.evaluate(() => (__bj.S.shoe.length - __bj.S.pos) / 52); return Math.floor(Math.round(rc / Math.max(d, 0.5) * 10) / 10) + 0; };
  const onScreen = async () => p.$$eval('#table .card:not(.back)', es => es.map(e => e.getAttribute('aria-label')));
  let past = 0; const checks = []; let midShot = false;
  for (let round = 0; round < 14; round++) {
    await p.click('.chip.c25'); await p.waitForTimeout(300);
    await p.click('#actions button:has-text("Deal")'); let endSeen = 0;
    for (let i = 0; i < 300; i++) {
      const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (labels.some(l => /^(5|25|100|500|1K)$/.test(l))) { endSeen = (await onScreen()).reduce((a, l) => a + val(l), 0); break; }
      if (!labels.length) { await p.waitForTimeout(40); continue; }
      if (labels.includes('Stand')) {
        const mid = (await onScreen()).reduce((a, l) => a + val(l), 0);
        checks.push({ when: 'mid-hand ' + round, running: past + mid, expected: await trueOf(past + mid), shown: await shown() });
        if (!midShot) { await p.screenshot({ path: require('os').tmpdir() + '/count-open.png' }); midShot = true; }
      }
      const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0];
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`); if (await p.isVisible('#warnOk')) await p.click('#warnOk');
    }
    await p.waitForTimeout(1500);
    past += endSeen;   // read as the hand ends: since 2026-12-15 a message after the hand sweeps the cards away before it shows
    checks.push({ when: 'after hand ' + round, running: past, expected: await trueOf(past), shown: await shown() });
  }
  const bad = checks.filter(c => c.expected !== c.shown);
  console.log(JSON.stringify({ checks: checks.length, mismatches: bad, counts: checks.map(c => c.running + '/' + c.shown).join(' '), errors: errs }));
  await b.close();
  const ok = checks.length >= 14 && !bad.length && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL'); process.exitCode = ok ? 0 : 1;
})();
