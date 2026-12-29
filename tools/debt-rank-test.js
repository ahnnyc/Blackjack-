// Debt never moves the rank bar (Mike, 2026-12-12: "My rank dropped. It should never drop."). Every $2 owed beyond your
// chips still takes $1 off the figure underneath (rawPres), but the bar reads the higher of that and its saved mark, so a
// Whale who borrows $200,000 and loses it stays a Whale at the same share, with no Prestige down screen and nothing about debt
// slowing the climb. Paying it back only closes the hidden gap: the bar doesn't jump for money won back.
// Usage: node tools/debt-rank-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, prestige, rawPres, rankNo, hideSheets, render, applyMotion, openCashier };\n";
fs.writeFileSync(dir + '/dr-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/dr-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.textContent('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9;
    S.presHigh = 0, S.playPres = 300000; S.bankroll = 50000; S.open = [true, true, true, true]; S.table = 1; S.line = { id:'testline', name:'a bigger casino marker', limit:1000000, rate:0.03 }; __bj.render(); });
  await p.waitForTimeout(400); await p.evaluate(() => __bj.hideSheets());
  check('whaleStart', (await p.evaluate(() => [__bj.prestige(), __bj.rankNo()])).join() === '300000,5', await p.evaluate(() => [__bj.prestige(), __bj.rankNo()]));
  const pr = () => p.evaluate(() => [__bj.prestige(), __bj.rankNo()]);
  const lose = async to => { await p.evaluate(to => { __bj.S.bankroll = to; __bj.render(); }, to); await p.waitForTimeout(700); };
  // borrow $95,238 through the real cashier: with the 5% cash-advance fee, $100,000 owed. Holding it, you're still a
  // Whale (Mike, 2026-11-30: chips you're holding cancel what you owe)
  await p.evaluate(() => __bj.openCashier('cardBor')); await p.waitForTimeout(200);
  await p.fill('#cardInput', '95238'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(900);
  check('heldNoDrop', (await pr()).join() === '300000,5', await pr());
  await p.evaluate(() => __bj.hideSheets());
  // lose every chip: $100,000 owed with nothing in hand takes $50,000 off the figure underneath, but the bar doesn't move,
  // and the cashier says nothing about debt slowing you
  await lose(0); await p.evaluate(() => __bj.hideSheets());
  check('noDrop', (await pr()).join() === '300000,5' && (await p.evaluate(() => __bj.rawPres())) === 250000, [await pr(), await p.evaluate(() => __bj.rawPres())]);
  await p.evaluate(() => __bj.openCashier()); await p.waitForTimeout(200);
  check('cashierSilent', !/Debt|climb/.test(await p.textContent('#cardNote')), await p.textContent('#cardNote'));
  await p.evaluate(() => __bj.hideSheets());
  // borrow again and lose it: $200,000 owed, nothing in hand, the figure underneath 200,000 (a Shark's), but the bar
  // shows what it showed: still a Whale at the same share, and no Prestige down screen ever
  await p.evaluate(() => __bj.openCashier('cardBor')); await p.waitForTimeout(200);
  await p.fill('#cardInput', '95238'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(900);
  const seen = [];
  for (let i = 0; i < 5; i++){ const sh = await sheet(); if (sh) seen.push(sh); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(500); }
  await lose(0);
  for (let i = 0; i < 3; i++){ const sh = await sheet(); if (sh) seen.push(sh); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(500); }
  check('keptWhale', (await pr()).join() === '300000,5', await pr());
  check('noRankDown', !seen.some(x => /^(?:Rank|Prestige) down/.test(x)), seen);
  check('barSame', (await p.textContent('#levelBtn')) === 'Whale' && (await p.textContent('#rbN')) === '300,000 / 5,000,000 prestige' && (await p.textContent('#rbTo')) === 'Super Whale', [await p.textContent('#levelBtn'), await p.textContent('#rbN')]);
  // win it back and pay it off: the gap underneath closes, the bar stays where it was (no rank for money won back)
  await p.evaluate(() => { __bj.S.bankroll = 200000; __bj.render(); }); await p.waitForTimeout(900); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(400);
  await p.evaluate(() => __bj.openCashier('cardPay')); await p.waitForTimeout(200);
  await p.fill('#cardPayIn', '200000'); await p.dispatchEvent('#cardPayIn', 'input'); await p.click('#cardPay'); await p.waitForTimeout(700);
  check('paidBack', (await p.evaluate(() => [__bj.prestige(), __bj.rawPres(), __bj.rankNo(), __bj.S.card])).join() === '300000,300000,5,0', await p.evaluate(() => [__bj.prestige(), __bj.rawPres(), __bj.rankNo(), __bj.S.card]));
  await p.evaluate(() => __bj.hideSheets()); await p.evaluate(() => __bj.render()); await p.waitForTimeout(300);
  check('barStill1', (await p.textContent('#rbN')) === '300,000 / 5,000,000 prestige', await p.textContent('#rbN'));
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/dr-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
