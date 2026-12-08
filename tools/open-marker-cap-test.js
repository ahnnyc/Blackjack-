// The Super Whale's open marker is capped at $10,000,000 (Mike, 2026-12-08: "Place a $10M casino borrowing cap on super
// whale"). Checks the new-rank message names the cap, the credit screen shows it, borrowing stops at it, and a game saved
// with the old no-limit marker gets the cap when it loads. Usage: node tools/open-marker-cap-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, giveRankLine, cardLimit, cardLeft, saveLocal, touch, openCashier };\n";
fs.writeFileSync(dir + '/omc-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/omc-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  await p.click('#bankStart'); await p.waitForTimeout(400);
  // the new-rank message
  const line = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.line = null; S.card = 0; S.playPres = 6e6; S.level = 6; S.gifted = 6; return __bj.giveRankLine(6); });
  check('rankLine', /^The casino opens an open marker for you: borrow up to <b>\$10,000,000<\/b>, with no interest, due at the end of the next day\.$/.test(line), line);
  check('limit', await p.evaluate(() => [__bj.S.line.limit, __bj.cardLimit()]).then(x => x[0] === 1e7 && x[1] === 1e7), await p.evaluate(() => [__bj.S.line.limit, __bj.cardLimit()]));
  // borrowing stops at the cap: owing $9,500,000 leaves $500,000
  check('leftAtCap', await p.evaluate(() => { __bj.S.card = 9500000; return __bj.cardLeft(); }) === 500000, await p.evaluate(() => __bj.cardLeft()));
  // a game saved with the old no-limit marker gets the cap on load
  await p.evaluate(() => { const S = __bj.S; S.card = 0; S.line = { id:'openmarker', name:'an open marker', limit:1e12, rate:0.006 }; __bj.touch(); __bj.saveLocal(); });
  await p.reload(); await p.waitForTimeout(1800);
  { const lim = await p.evaluate(() => __bj.S.line && __bj.S.line.limit); check('oldSaveCapped', lim === 1e7, lim); }
  out.errors = errs; if (errs.length) fails.push('errors'); out.fails = fails;
  console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/omc-page.html');
  if (fails.length){ console.log('FAIL: ' + fails.join(', ')); process.exit(1); }
})();
