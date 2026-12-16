// The last treasure isn't sold on credit (Mike, 2026-12-08: "Why restrict his buying? It's stupid but it's his choice",
// then "Yes" to holding back only the last one). Treasures can be bought while owing on the casino's marker, but the
// seventh, which wins the game, is not offered and can't be bought until the marker is paid. Paying it brings it back.
// Usage: node tools/last-treasure-credit-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, availableOffers, OFFERS, exclOwned, exclTimes, fenceOffer, fenceBuy, giveRankLine, rankNo, openCashier };\n";
fs.writeFileSync(dir + '/ltc-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/ltc-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  await p.click('#bankStart'); await p.waitForTimeout(400);
  const SIX = ['piano', 'db5', 'g4', 'space', 'lambo', 'elvis'];
  // owned: which treasures you already have; owe: what you owe on the open marker
  const setUp = (owned, owe) => p.evaluate(([owned, owe]) => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.motion = false; S.bankroll = 3e7; S.shark = 0; S.gifted = 6; S.level = 6; S.presHigh = 0, S.playPres = 0; S.exclTimes = {};
    S.stash = owned.map((id, i) => { const o = __bj.OFFERS.find(x => x.id === id); return { id: 't' + i, oid: id, item: o.name, art: o.art, paid: o.price, t: 1, game: S.session, hand: 1 }; });
    S.line = { id: 'openmarker', name: 'an open marker', limit: 1e12, rate: 0.006 }; S.card = owe; S.mDue = owe ? 99 : null; S.mStop = false; S.dead = null; __bj.render();
    return { rank: __bj.rankNo(), excl: __bj.availableOffers().filter(x => x.o.excl).map(x => x.o.id) }; }, [owned, owe]);

  // with treasures still to come, owing doesn't stop them
  const first = await setUp([], 1000), firstPaid = await setUp([], 0);
  check('earlyOnCredit', first.rank === 6 && first.excl.length === 7 && firstPaid.excl.length === 7, { first, firstPaid });
  await setUp(['piano'], 1000);
  const bought = await p.evaluate(() => { const b = __bj.S.bankroll; __bj.fenceBuy(__bj.OFFERS.find(o => o.id === 'db5')); return { owned: __bj.exclOwned(), spent: b - __bj.S.bankroll }; });
  check('buyOnCredit', bought.owned === 2 && bought.spent > 0, bought);

  // the last one, while owing: not offered, skipped without raising its price, and refused
  const lastOwing = await setUp(SIX, 1000);
  check('lastNotOffered', lastOwing.excl.length === 0, lastOwing);
  const skipped = await p.evaluate(() => { __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'warhol'));
    return { shown: !document.getElementById('fenceSheet').hidden, times: __bj.exclTimes().warhol || 0 }; });
  check('lastSkipped', !skipped.shown && skipped.times === 0, skipped);
  const refused = await p.evaluate(() => { const b = __bj.S.bankroll; __bj.fenceBuy(__bj.OFFERS.find(o => o.id === 'warhol'));
    return { owned: __bj.exclOwned(), spent: b - __bj.S.bankroll, won: !!(__bj.S.dead && __bj.S.dead.won), said: document.body.innerText.includes('won’t sell you your last treasure while you owe') }; });
  check('lastRefused', refused.owned === 6 && refused.spent === 0 && !refused.won && refused.said, refused);

  // paid off: the last one comes back and wins
  const lastPaid = await setUp(SIX, 0);
  check('lastOfferedWhenPaid', lastPaid.excl.join() === 'warhol', lastPaid);
  const won = await p.evaluate(() => { __bj.fenceBuy(__bj.OFFERS.find(o => o.id === 'warhol')); return { owned: __bj.exclOwned(), won: !!(__bj.S.dead && __bj.S.dead.won) }; });
  check('winsWhenPaid', won.owned === 7 && won.won, won);

  // the open marker says so when it's given, and on the credit screen
  await setUp([], 0);
  const given = await p.evaluate(() => { const S = __bj.S; S.stash = []; S.line = null; S.card = 0; S.mDue = null; return __bj.giveRankLine(6); });
  check('rankLineSays', /You can’t buy your last treasure, the one that wins, while you owe on it\./.test(given), given);
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.card = 1000; __bj.render(); __bj.openCashier('cardBor'); }); await p.waitForTimeout(400);
  const note = await p.evaluate(() => document.getElementById('cardNote').textContent);
  check('creditScreenSays', /You can’t buy your last treasure, the one that wins, while you owe on it\./.test(note), note);
  if (shots) await p.screenshot({ path: shots + '/last-treasure-credit.png' });

  check('noErrors', !errs.length, errs);
  console.log(JSON.stringify(out, null, 1));
  console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  fs.unlinkSync(dir + '/ltc-page.html'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
