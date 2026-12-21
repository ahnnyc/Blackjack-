// Big tips (Mike, 2026-12-04: "change scented candles to tipping the server big, change home espresso machine to tipping
// dealer big", option 2: they raise your rank but can't be sold back). Checks the offer sheet and button, that a tip counts
// toward rank in full, never lands in What you own, isn't offered again this game, reads "Tipped ... big" in the record,
// and that an old save holding candles or an espresso machine keeps its rank and loses the thing.
// Usage: node tools/tips-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, migrate, OFFERS, fenceOffer, prestige, stashList, cashList, availableOffers, renderRecord };\nRANK_LUCK.roll = () => 2 / 3;   // the rank roll fixed at what offers gave before the range (2026-12-05); tools/rank-range-test.js tests the roll\n";
const src = fs.readFileSync(dir + '/game.html', 'utf8');
fs.writeFileSync(dir + '/tip-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  src.replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + dir + '/tip-page.html'); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.bankroll = 5000; S.presHigh = 0, S.playPres = 1200; __bj.render(); __bj.hideSheets(); });
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'buspass'))); await p.waitForTimeout(300);
  const sheet = (await p.textContent('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ');
  check('sheet', /^Tip the server big \| ◆ \/ [^/]+ \/ PRICE \/ \$60 \/ YOUR CASH \/ [^/]+ \/ WHAT YOU GET \/ Worth [^/]* pts toward [^/]+ \/ One use only$/.test(sheet) && !/candle/i.test(sheet), sheet);
  check('button', (await p.textContent('#fenceBtns button.take, #fenceBtns button:last-child')) === 'Tip $60', await p.textContent('#fenceBtns button.take, #fenceBtns button:last-child'));
  const pres0 = await p.evaluate(() => __bj.prestige());
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(400);
  check('said', /^You tipped the server \$60\./.test(await p.textContent('#msg')), await p.textContent('#msg'));
  check('countsTowardRank', (await p.evaluate(() => __bj.prestige())) === pres0 + 20,   /* $60 at Minnow: 28 cents per dollar is $16.80, under the 0.5% minimum of $20 (2026-12-19) */   // $60 at Minnow counts $64.30: half of $128.61, as a tip is used up (2026-12-12)
    [pres0, await p.evaluate(() => __bj.prestige())]);
  check('notOwned', (await p.evaluate(() => __bj.stashList().length)) === 0, await p.evaluate(() => __bj.stashList().map(x => x.item)));
  check('notOfferedAgain', !(await p.evaluate(() => __bj.availableOffers().some(x => x.o.id === 'buspass'))), '');
  await p.evaluate(() => __bj.renderRecord());
  check('recordSays', /Tipped the server big/.test(await p.textContent('#log')), (await p.textContent('#log')).slice(0, 120));
  check('dealerTip', await p.evaluate(() => { const o = __bj.OFFERS.find(x => x.id === 'carrental'); return o.name === 'a big tip for the dealer' && o.price === 900 && o.rank === 3; }), '');
  // an old save: candles and an espresso machine owned
  const old = await p.evaluate(() => { const S = __bj.S; S.usedPaid = 0; S.tipped = undefined;
    S.stash = [{ id:'a', oid:'buspass', item:'a set of scented candles', art:'🕯️', paid:60, game:S.session }, { id:'b', oid:'carrental', item:'a home espresso machine', art:'☕', paid:900, game:S.session }, { id:'c', oid:'watch', item:'a gold watch', art:'⌚', paid:2500, game:S.session }];
    S.cash = [{ t:1, s:S.session, a:-60, b:0, k:'buy', item:'a set of scented candles' }];
    const p0 = __bj.prestige(); __bj.migrate();
    return { p0, p1: __bj.prestige(), stash: __bj.stashList().map(x => x.item), cash: __bj.cashList().map(c => c.item), tipped: S.tipped }; });
  check('oldSave', old.p0 === old.p1 && old.stash.join('|') === 'a Louis Vuitton Keepall duffel' && old.cash[0] === 'a big tip for the server' && old.tipped.buspass && old.tipped.carrental, old);
  check('noCandlesLeft', !/scented candles|espresso machine/i.test(src.split('\n').filter(l => !/TIP_WAS|TRANSPORT_NAMES|\/\/|tips? since|then scented|then an espresso/.test(l)).join('\n')), '');
  await b.close(); fs.unlinkSync(dir + '/tip-page.html');
  console.log(JSON.stringify({ ...out, errors, fails }, null, 1)); process.exit(fails.length || errors.length ? 1 : 0);
})();
