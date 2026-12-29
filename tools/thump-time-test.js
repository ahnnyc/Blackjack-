// The thump on a lost hand plays the moment the loss shows (Mike, 2026-12-18: "make sure it plays right when the loss is
// revealed. Do not delay it"): as the busting card lands, or as the dealer's deciding card lands or turns over. Plays real
// hands, sometimes hitting to bust, and checks each thump against the card sound it belongs to (the deal sound marks a card
// landing, the flip sound a card turning flat): within 60 ms of it, before or after, never a beat later. Wins never thump.
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
require('./page')('tt-page.html', { hook: "window.__bj = { Sound }; window.__soundLog = []; window.__res = []; { const _sw = startWinFx; startWinFx = function(){ window.__res.push({ at: performance.now(), r: R.hands.map(h => h.r).join() }); _sw(); }; }", rules: { fence: false, warn: false }, autoClose: true });
const isChip = l => /^(5|25|100|500|1K|5K|25K|100K)$/.test(l);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts/, r => r.abort()); await p.goto('file://' + dir + '/tt-page.html'); await p.waitForTimeout(1600); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(800);
  for (let k = 0; k < 16; k++){
    await p.click('.chip.c25'); await p.waitForTimeout(500); await p.click('#actions .betrow button:first-child'); await p.waitForTimeout(3000);
    for (let i = 0; i < 300; i++){ const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (labels.some(isChip)) break; if (!labels.length){ await p.waitForTimeout(50); continue; }
      const pick = labels.includes('Hit') && k % 2 ? 'Hit' : labels.includes('Stand') ? 'Stand' : (['No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0]);
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`).catch(() => {}); }
    await p.waitForTimeout(2500);
  }
  const { log, res } = await p.evaluate(() => ({ log: window.__soundLog, res: window.__res }));
  // the card sound nearest the thump, before or after it: the two are scheduled separately, a few ms apart either way
  const thumps = log.filter(x => x.name === 'lose').map(x => { const near = log.filter(y => y.name === 'deal' || y.name === 'flip').sort((p, q) => Math.abs(p.at - x.at) - Math.abs(q.at - x.at))[0]; return Math.round(x.at - (near ? near.at : -1e9)); });
  const lost = res.filter(x => /lose|bust/.test(x.r) && !/win|bj|charlie|em/.test(x.r)).length, won = res.filter(x => /win|bj|charlie/.test(x.r)).length;
  console.log(JSON.stringify({ hands: res.map(x => x.r), lost, won, thumpAfterCardMs: thumps, errors: errs }));
  const fails = [];
  if (lost < 3) fails.push('too few losses to judge');
  if (thumps.length !== lost) fails.push('one thump per lost hand');
  if (!thumps.every(d => Math.abs(d) <= 60)) fails.push('thump with its card');
  if (errs.length) fails.push('errors');
  console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); await b.close(); fs.unlinkSync(dir + '/tt-page.html'); process.exitCode = fails.length ? 1 : 0;
})();
