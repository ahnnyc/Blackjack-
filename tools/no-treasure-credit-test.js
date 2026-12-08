// No treasures on credit (Mike, 2026-12-08: "Yes to no treasures"): while a Super Whale owes anything on the casino's
// marker, the treasures aren't offered (so their price doesn't climb) and can't be bought; paying it back brings them
// back. Usage: node tools/no-treasure-credit-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, availableOffers, OFFERS, exclOwned, exclTimes, fenceOffer, fenceBuy, giveRankLine, rankNo, openCashier };\n";
fs.writeFileSync(dir + '/ntc-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/ntc-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  await p.click('#bankStart'); await p.waitForTimeout(400);
  const setUp = owe => p.evaluate(owe => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.motion = false; S.bankroll = 3e7; S.shark = 0; S.stash = []; S.gifted = 6; S.level = 6; S.playPres = 0;
    S.line = { id: 'openmarker', name: 'an open marker', limit: 1e12, rate: 0.006 }; S.card = owe; S.mDue = owe ? 99 : null; S.mStop = false; __bj.render();
    return { rank: __bj.rankNo(), excl: __bj.availableOffers().filter(x => x.o.excl).length }; }, owe);

  const clear = await setUp(0), owing = await setUp(1000);
  check('offeredOnlyWhenPaid', clear.rank === 6 && clear.excl === 7 && owing.excl === 0, { clear, owing });

  // an offer that comes up while owing is skipped, and doesn't count as a showing (its price doesn't climb)
  const skipped = await p.evaluate(() => { __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'db5'));
    return { shown: !document.getElementById('fenceSheet').hidden, times: __bj.exclTimes().db5 || 0 }; });
  check('offerSkipped', !skipped.shown && skipped.times === 0, skipped);

  // a buy that gets through anyway is refused, with nothing spent
  const refused = await p.evaluate(() => { const before = __bj.S.bankroll; __bj.fenceBuy(__bj.OFFERS.find(o => o.id === 'db5'));
    return { owned: __bj.exclOwned(), spent: before - __bj.S.bankroll, said: document.body.innerText.includes('won’t sell you a treasure while you owe') }; });
  check('buyRefused', refused.owned === 0 && refused.spent === 0, refused);

  // pay it back: they come back and can be bought
  await setUp(0);
  const after = await p.evaluate(() => { __bj.fenceBuy(__bj.OFFERS.find(o => o.id === 'db5')); return { owned: __bj.exclOwned() }; });
  check('buyAfterPaid', after.owned === 1, after);

  // the open marker says so when it's given, and on the credit screen
  const given = await p.evaluate(() => { const S = __bj.S; S.stash = []; S.line = null; S.card = 0; S.mDue = null; return __bj.giveRankLine(6); });
  check('rankLineSays', /backed by your things: borrow up to <b>\$0<\/b>, half of what you paid for them/.test(given) && /You can’t buy a treasure while you owe on it\./.test(given), given);
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.card = 1000; __bj.render(); __bj.openCashier('cardBor'); }); await p.waitForTimeout(400);
  const note = await p.evaluate(() => document.getElementById('cardNote').textContent);
  check('creditScreenSays', /You can’t buy a treasure while you owe on it\./.test(note) && /You can borrow half of what you paid for your things \(\$0\)\./.test(note), note);
  if (shots) await p.screenshot({ path: shots + '/no-treasure-credit.png' });

  check('noErrors', !errs.length, errs);
  console.log(JSON.stringify(out, null, 1));
  console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  fs.unlinkSync(dir + '/ntc-page.html'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
