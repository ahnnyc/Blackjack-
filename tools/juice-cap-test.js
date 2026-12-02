// The juice man lends at most four times the biggest bet at the best table you've opened, or your rank's limit if that
// is smaller (Mike, 2026-12-02). A Super Whale: $1,000 with only the 6-deck table open, $20,000 with the 4-deck,
// $100,000 with the 2-deck, $400,000 with the 1-deck; a Guppy keeps $1,000. The loans screen says why, and a rescue
// loan's "to play with" follows the cap. Usage: node tools/juice-cap-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, rankNo, sharkMax, sharkRescue, openCashier };\n";
fs.writeFileSync(dir + '/jc-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/jc-page.html'); await p.waitForTimeout(1200); await p.click('#bankStart'); await p.waitForTimeout(300);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = { ok, got }; if (!ok) fails.push(n); };
  const lim = (pres, bonus) => p.evaluate(([pres, bonus]) => { const S = __bj.S; S.playPres = pres; S.buyBonus = bonus; S.shark = 0; S.sharkRescues = 0; S.bankroll = 1e7; return [__bj.rankNo(), __bj.sharkMax()]; }, [pres, bonus]);
  const top = 1e9;
  const r = { six: await lim(top, 0), four: await lim(top, 100), two: await lim(top, 750), one: await lim(top, 7500), guppy: await lim(0, 7500) };
  check('limits', r.six[0] === 6 && r.six[1] === 1000 && r.four[1] === 20000 && r.two[1] === 100000 && r.one[1] === 400000 && r.guppy[0] === 0 && r.guppy[1] === 1000, r);
  await lim(top, 7500); await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier('sharkH'); }); await p.waitForTimeout(300);
  const note = await p.innerText('#sharkNote');
  check('noteSaysWhy', /He’ll lend you up to \$400,000, four times the biggest bet at the 1-deck table\./.test(note), note);
  await lim(0, 7500); await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier('sharkH'); }); await p.waitForTimeout(300);
  const noteG = await p.innerText('#sharkNote');
  check('guppyNote', /He’ll lend you up to \$1,000 as a Guppy\./.test(noteG), noteG);
  await lim(top, 750); await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.shark = 50000; S.sharkOffer = { cut: 10000, broke: true }; __bj.sharkRescue(); }); await p.waitForTimeout(400);
  const btns = await p.$$eval('#fenceBtns button', bs => bs.map(x => x.textContent));
  check('rescueFollowsCap', btns.some(t => /plus \$100,000 to play with/.test(t)), btns);
  out.errors = errs; if (errs.length) fails.push('errors');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  await b.close(); fs.unlinkSync(dir + '/jc-page.html'); process.exit(fails.length ? 1 : 0);
})();
