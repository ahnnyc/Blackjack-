// Debt costs prestige: every $2 owed beyond your chips costs $1. A Whale who borrows and holds the money stays a Whale;
// losing $200,000 of borrowed money takes prestige to a Shark's, but a rank you reach is kept (2026-12-05), so it stays
// Whale with the bar toward Super Whale at 0%, and no Rank down screen. Paying it back moves the bar again. Usage: node tools/debt-rank-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, prestige, rankNo, hideSheets, render, applyMotion, openCashier };\n";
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
  await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9;
    S.playPres = 300000; S.bankroll = 50000; S.open = [true, true, true, true]; S.table = 1; S.line = { id:'testline', name:'a bigger casino marker', limit:1000000, rate:0.03 }; __bj.render(); });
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
  // lose every chip: $100,000 owed with nothing in hand costs $50,000 (still a Whale), and the cashier says why
  await lose(0); await p.evaluate(() => __bj.hideSheets());
  check('levelDown', (await pr()).join() === '250000,5', await pr());
  await p.evaluate(() => __bj.openCashier()); await p.waitForTimeout(200);
  check('cashierSays', /Owing money slows your climb to the next rank\./.test(await p.textContent('#cardNote')), await p.textContent('#cardNote'));
  await p.evaluate(() => __bj.hideSheets());
  // borrow again and lose it: $200,000 owed, nothing in hand, prestige 200,000 (a Shark's), but a rank you reach is kept
  // (Mike, 2026-12-05: "once you achieve a rank, you don't drop down"): still a Whale, and no Rank down screen ever
  await p.evaluate(() => __bj.openCashier('cardBor')); await p.waitForTimeout(200);
  await p.fill('#cardInput', '95238'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(900);
  const seen = [];
  for (let i = 0; i < 5; i++){ const sh = await sheet(); if (sh) seen.push(sh); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(500); }
  await lose(0);
  for (let i = 0; i < 3; i++){ const sh = await sheet(); if (sh) seen.push(sh); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(500); }
  check('keptWhale', (await pr()).join() === '200000,5', await pr());
  check('noRankDown', !seen.some(x => /^Rank down/.test(x)), seen);
  check('barAtZero', (await p.textContent('#levelBtn')) === 'Whale' && (await p.textContent('#rbN')) === '0%' && (await p.textContent('#rbTo')) === 'Super Whale', [await p.textContent('#levelBtn'), await p.textContent('#rbN')]);
  // what you own counts in full even in debt (Mike, 2026-12-03): $150,000 of things, $200,000 owed costs $100,000
  await p.evaluate(() => { __bj.S.stash = [{ item:'a penthouse', paid:150000, oid:'penthouse' }]; __bj.render(); }); await p.waitForTimeout(300);
  check('thingsCountInFull', (await p.evaluate(() => __bj.prestige())) === 350000, await p.evaluate(() => __bj.prestige()));
  await p.evaluate(() => { __bj.S.stash = []; __bj.render(); }); await p.waitForTimeout(700); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(700); await p.evaluate(() => __bj.hideSheets());
  // win it back and pay it off: still a Whale, and the bar toward Super Whale moves again
  await p.evaluate(() => { __bj.S.bankroll = 200000; __bj.render(); }); await p.waitForTimeout(900); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(400);
  await p.evaluate(() => __bj.openCashier('cardPay')); await p.waitForTimeout(200);
  await p.fill('#cardPayIn', '200000'); await p.dispatchEvent('#cardPayIn', 'input'); await p.click('#cardPay'); await p.waitForTimeout(700);
  check('paidBack', (await p.evaluate(() => [__bj.prestige(), __bj.rankNo(), __bj.S.card])).join() === '300000,5,0', await p.evaluate(() => [__bj.prestige(), __bj.rankNo(), __bj.S.card]));
  await p.evaluate(() => __bj.hideSheets()); await p.evaluate(() => __bj.render()); await p.waitForTimeout(300);
  check('barMoves', (await p.textContent('#rbN')) !== '0%', await p.textContent('#rbN'));
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/dr-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
