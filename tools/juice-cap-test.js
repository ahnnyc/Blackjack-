// The juice man lends at most four times the biggest bet at the best table you've opened, or your prestige's limit if that
// is smaller (Mike, 2026-12-02). Since 2026-12-03 rank opens the tables (4-deck at Minnow, 2-deck at Swordfish, 1-deck
// at Whale), so the table cap only bites from Whale up: $400,000, four times the 1-deck table's $100,000; below that the
// rank's own limit is the smaller, except Barracuda, whose $25,000 is let past its $20,000 cap (2026-12-23). The loans screen says why, and a rescue loan's "to play with" follows the cap.
// Usage: node tools/juice-cap-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, rankNo, sharkMax, sharkRescue, openCashier };\n";
fs.writeFileSync(dir + '/jc-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/jc-page.html'); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = { ok, got }; if (!ok) fails.push(n); };
  const lim = (pres, bonus) => p.evaluate(([pres, bonus]) => { const S = __bj.S; S.presHigh = 0, S.playPres = pres; S.buyBonus = bonus; S.shark = 0; S.sharkRescues = 0; S.bankroll = 1e7; return [__bj.rankNo(), __bj.sharkMax()]; }, [pres, bonus]);
  const top = 6e6;   // Super Whale
  const r = { guppy: await lim(0, 0), minnow: await lim(1000, 0), barracuda: await lim(5000, 0), swordfish: await lim(10000, 0), shark: await lim(25000, 0), whale: await lim(250000, 0), top: await lim(top, 0) };
  check('limits', r.guppy.join() === '0,1000' && r.minnow.join() === '1,10000' && r.barracuda.join() === '2,25000' && r.swordfish.join() === '3,50000' && r.shark.join() === '4,100000' && r.whale.join() === '5,400000' && r.top.join() === '6,1000000', r);
  await lim(top, 0); await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier('sharkH'); }); await p.waitForTimeout(300);
  const note = await p.innerText('#sharkWarn');
  check('warnShowsLimit', /Limit: \$1,000,000\./.test(note), note);   // the reason (four times the biggest bet) is no longer spelled out (Mike, 2026-12-11)
  await lim(0, 0); await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier('sharkH'); }); await p.waitForTimeout(300);
  const noteG = await p.innerText('#sharkWarn');
  check('guppyWarn', /Limit: \$1,000\./.test(noteG), noteG);
  await lim(25000, 0); await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.shark = 50000; S.sharkOffer = { cut: 10000, broke: true }; __bj.sharkRescue(); }); await p.waitForTimeout(400);
  const btns = await p.$$eval('#fenceBtns button', bs => bs.map(x => x.textContent));
  check('rescueFollowsCap', btns.some(t => /plus \$100,000 to play with/.test(t)), btns);
  out.errors = errs; if (errs.length) fails.push('errors');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  await b.close(); fs.unlinkSync(dir + '/jc-page.html'); process.exit(fails.length ? 1 : 0);
})();
