// The Super Whale's open marker is backed by your things, plus up to $1,000,000 by your parents' house since 2026-12-16 (Mike, 2026-12-08: "he can borrow only against the worth of his
// collection", then yes to half what you paid, open marker only). Checks the limit, the words, selling, and that a
// bounced open marker is always covered by what the casino takes. Usage: node tools/open-marker-backed-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, giveRankLine, cardLimit, cardLeft, noLimit, fenceSellOffer, fenceSell, markerCollect, openCashier, OFFERS, fenceOffer };\n";
fs.writeFileSync(dir + '/omb-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/omb-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  await p.click('#bankStart'); await p.waitForTimeout(400);
  const setUp = (owe, line = 'openmarker') => p.evaluate(([owe, line]) => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.motion = false; S.bankroll = 100000; S.shark = 0; S.gifted = 6; S.level = 6; S.presHigh = 0, S.playPres = 0;
    S.stash = [{ id: 'a1', oid: 'piano', item: 'Liberace’s piano', art: '🎹', paid: 2000000, t: 1, game: S.session, hand: 1 }, { id: 'a2', oid: 'db5', item: 'James Bond’s Aston Martin DB5', art: '🚗', paid: 8000000, t: 1, game: S.session, hand: 1 }];
    const o = __bj.OFFERS.find(x => x.id === line); S.line = { id: o.id, name: o.name, limit: o.limit, rate: o.rate }; S.card = owe; S.mDue = owe ? 99 : null; S.mStop = false; S.mLate = null; __bj.render();
    return { limit: __bj.cardLimit(), left: __bj.cardLeft(), noLimit: __bj.noLimit() }; }, [owe, line]);

  const lim = await setUp(1000000);
  check('halfOfPaid', lim.limit === 6000000 && lim.left === 5000000 && lim.noLimit === false, lim);

  // the Whale's marker is backed the same way but capped at $1,000,000 (Mike, 2026-12-08: "Yes, cap the Whale at $1M")
  const whale = await setUp(0, 'marker2');
  const whaleSmall = await p.evaluate(() => { const S = __bj.S; S.stash = [S.stash[0]]; S.stash[0].paid = 600000; __bj.render(); return { limit: __bj.cardLimit(), left: __bj.cardLeft() }; });
  check('whaleCapped', whale.limit === 1000000 && whaleSmall.limit === 1000000 && whaleSmall.left === 1000000, { whale, whaleSmall });
  await setUp(0, 'marker2');
  const whaleGiven = await p.evaluate(() => { const S = __bj.S; S.line = { id:'marker', name:'a casino marker', limit:100000, rate:0.03 }; return __bj.giveRankLine(5); });
  check('whaleRankLine', /<b>\$1,000,000<\/b> to borrow, with no interest, due at the end of the next day\. It’s backed by your things\./.test(whaleGiven) && !/treasure/.test(whaleGiven), whaleGiven);
  await p.evaluate(() => { __bj.hideSheets(); __bj.render(); __bj.openCashier('cardBor'); }); await p.waitForTimeout(400);
  const whaleNote = await p.evaluate(() => document.getElementById('cardNote').textContent);
  check('whaleScreen', /You can borrow up to \$1,000,000: half of what your things are worth, and your parents’ house backs the rest\./.test(whaleNote) && !/treasure/.test(whaleNote), whaleNote);
  if (shots) await p.screenshot({ path: shots + '/whale-marker.png' });

  // the borrow screen names the limit and where it comes from, and never says No limit
  await setUp(1000000);
  await p.evaluate(() => __bj.openCashier('cardBor')); await p.waitForTimeout(400);
  const screen = await p.evaluate(() => document.getElementById('cardSheet') ? document.getElementById('cardSheet').innerText : document.body.innerText);
  check('screenSays', /You can borrow half of what your things are worth, plus up to \$1,000,000 backed by your parents’ house\./.test(screen) && /\$5,000,000/.test(screen) && /All \$5,000,000/.test(screen) && !/No limit/.test(screen), screen.slice(0, 600));
  if (shots) await p.screenshot({ path: shots + '/open-marker-backed.png' });

  // given at Super Whale: the limit in words
  const given = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.line = null; S.card = 0; S.mDue = null; return __bj.giveRankLine(6); });
  check('rankLine', /<b>\$6,000,000<\/b> to borrow, with no interest, due at the end of the next day\. It’s backed by your things and your parents’ house, which covers \$1,000,000 of it\. If you can’t pay, the casino takes the house, and the game is over\./.test(given), given);

  // selling says what the marker drops to
  await setUp(0);
  await p.evaluate(() => __bj.fenceSellOffer(__bj.S.stash[1])); await p.waitForTimeout(300);
  const sell = await p.innerText('#fenceText');
  check('sellSays', /YOU GET\n\$4,000,000\nYOU PAID\n\$8,000,000/.test(sell) && /\$4,000,000 in chips, right now/.test(sell) && /Your marker drops to \$2,000,000$/.test(sell), sell);
  if (shots) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/open-marker-sell.png' });

  // selling while you owe more than what's left covers: the casino keeps that much of the sale
  await setUp(4000000);
  await p.evaluate(() => __bj.fenceSellOffer(__bj.S.stash[1])); await p.waitForTimeout(300);
  const sellOwe = await p.innerText('#fenceText');
  check('sellOweSays', /SELLS FOR\n\$4,000,000\nYOU PAID\n\$8,000,000/.test(sellOwe) && /\$2,000,000 in chips, right now\nPays \$2,000,000 off your marker/.test(sellOwe) && /Your marker drops to \$2,000,000\. You owe \$4,000,000, so the casino keeps \$2,000,000 of the sale/.test(sellOwe), sellOwe);
  if (shots) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/open-marker-sell-owe.png' });
  const sold = await p.evaluate(() => { const S = __bj.S, b = S.bankroll; __bj.fenceSell(S.stash[1]); return { owed: S.card, got: S.bankroll - b, things: S.stash.length, said: document.body.innerText.includes('The casino kept $2,000,000 of it to pay down your marker.') }; });
  check('sellKeeps', sold.owed === 2000000 && sold.got === 2000000 && sold.things === 1 && sold.said, sold);
  // the last thing: all of it goes to the marker; the $1,000,000 still owed is backed by your parents' house (2026-12-16)
  await p.evaluate(() => __bj.fenceSellOffer(__bj.S.stash[0])); await p.waitForTimeout(300);
  const sellLast = await p.innerText('#fenceText');
  check('sellLastSays', /WHAT HAPPENS\nPays \$1,000,000 off your marker\n/.test(sellLast) && !/in chips, right now/.test(sellLast) && /so the casino keeps \$1,000,000 of the sale/.test(sellLast), sellLast);
  const last = await p.evaluate(() => { const S = __bj.S, b = S.bankroll; __bj.fenceSell(S.stash[0]); return { owed: S.card, got: S.bankroll - b, due: S.mDue, said: document.body.innerText.includes('which is now paid off') }; });
  check('sellLastPaysOff', last.owed === 1000000 && last.got === 0 && last.due === 99 && !last.said, last);
  // owing nothing: you get the whole price
  await setUp(0);
  const free = await p.evaluate(() => { const S = __bj.S, b = S.bankroll; __bj.fenceSell(S.stash[1]); return { got: S.bankroll - b, owed: S.card }; });
  check('sellNoDebt', free.got === 4000000 && free.owed === 0, free);

  // borrow it all, lose it all: the casino takes the things and nothing is left owing
  await setUp(5000000);
  const bounce = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.bankroll = 0; S.mStop = true; S.mLate = 5; __bj.markerCollect(5);
    return { owed: S.card, things: S.stash.length, stop: S.mStop }; });
  check('bounceCovered', bounce.owed === 0 && bounce.things === 0 && bounce.stop === false, bounce);

  check('noErrors', !errs.length, errs);
  console.log(JSON.stringify(out, null, 1));
  console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  fs.unlinkSync(dir + '/omb-page.html'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
