// No transport anywhere (Mike, 2026-12-04: "Remove all the references to transportation in game"). Checks that the game's
// own words have no buses, taxis, cars, limos, jets, valets or getting around; that the day's bill is the room alone; that
// the shop's old travel offers are home things, clothes and jewelry covering no bill; that a car no longer counts as a
// luxury; and that an old save holding a limo, a rented car and a getting-around choice loads with the new names.
// Usage: node tools/no-transport-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, migrate, OFFERS, LIFE, LIFE_ART, luxuryKinds, stashList, cashList, lifeLine, rankNo, queueSheet, stayBill, expenseRows };\n";
const src = fs.readFileSync(dir + '/game.html', 'utf8');
fs.writeFileSync(dir + '/nt-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  src.replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;").replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
// every quoted string the player can see: no transport words (comments and ids are not shown)
const WORDS = /\b(limos?|chauffeur|drivers?|cars?|taxis?|cabs?|bus|buses|shuttle|jets?|helicopter|valet|monorail|airport|flight|parking|leased?|rental car|getting around|get around)\b/i;
// the table that renames old saves' things, and the line that renames old history, hold the old names on purpose
// the situations tell stories, where a cab driver or a bus is somebody's trouble, not a way of getting about (2027-01-01)
const scan = src.replace(/\/\*SITS\*\/[\s\S]*?\/\*SITS-END\*\//, '').replace(/const TRANSPORT_NAMES = \{[^}]*\};/, '').replace(/if \(c\.what === 'the penthouse and your car'\)/, '');
// a limo and a helicopter are back as things to buy on the trip, not ways of getting about (Mike, 2026-12-23: "limo service")
const TRIP = /^(a limo for the evening|a helicopter ride over the Strip|ten laps in a race car|a flight in a fighter jet|a private jet for a night out)$/i;
const shown = []; for (const m of scan.matchAll(/(["'])((?:(?!\1)[^\\\n]|\\.){3,}?)\1/g)) { const t = m[2]; if (/ /.test(t) && WORDS.test(t) && !/^(data:|<svg)/.test(t) && !TRIP.test(t)) shown.push(t); }
check('noTransportWords', shown.length === 0, shown);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/nt-page.html'); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; __bj.hideSheets(); });
  check('lifeHasNoTravel', await p.evaluate(() => __bj.LIFE.every(L => !('go' in L) && !('ride' in L)) && __bj.LIFE_ART.every(a => a.length === 2)), '');
  check('noOfferCoversTravel', await p.evaluate(() => __bj.OFFERS.every(o => o.covers !== 'ride')), '');
  check('oldTravelIds', await p.evaluate(() => ['buspass', 'usedcar', 'carrental', 'newcar', 'carlease', 'luxcar', 'limo', 'jet'].map(id => { const o = __bj.OFFERS.find(x => x.id === id); return o.kind + ':' + o.name; })).then(a => { out.oldTravelIdsList = a; return a.every(x => /^rank:/.test(x)); }), '');
  // an old save: a limo and a used car owned, past purchases of a rental car, a getting-around choice
  const old = await p.evaluate(() => { const S = __bj.S; S.presHigh = 0, S.playPres = 300000;
    S.stash = [{ id:'a', oid:'limo', item:'your own limo', art:'🚘', paid:400000 }, { id:'b', oid:'usedcar', item:'a used car', art:'🚗', paid:4000 }];
    S.cash = [{ t:1, s:1, a:0, b:0, k:'buy', item:'a rental car', amt:900 }, { t:2, s:1, a:0, b:0, k:'comp', what:'the penthouse and your car', amt:6500, whale:1 }];
    S.choice = { ride: 0, room: 4 }; __bj.migrate();
    return { stash: __bj.stashList().map(x => x.item + ' ' + x.art), cash: __bj.cashList().map(c => c.item || c.what), choice: S.choice, lux: Object.keys(__bj.luxuryKinds()) }; });
  check('oldSaveRenamed', old.stash.join('|') === 'Marilyn Monroe’s pink Pucci dress 👗|a leather armchair 🛋️' && old.cash.join('|') === 'a big tip for the dealer|the penthouse' && !('ride' in old.choice) && old.choice.room === 4, old);
  check('limoNoLongerLuxury', old.lux.length === 0, old.lux);
  // the end-of-day bill is the room alone, and the day's expenses have no travel row
  await p.evaluate(() => { const S = __bj.S; S.stash = []; S.choice = {}; S.presHigh = 0, S.playPres = 12000; S.settings.rules.stay = true; __bj.render(); __bj.hideSheets(); __bj.queueSheet(() => __bj.stayBill(3, 1)); }); await p.waitForTimeout(500);
  const bill = (await p.textContent('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ');
  check('billIsTheRoom', /^End of day 1: your room \| A night in a deluxe room at the casino: comped by the casino$/.test(bill), bill);
  const rows = await p.evaluate(() => __bj.expenseRows().map(r => r.what));
  check('expensesRoomAndMeals', rows.join('|') === 'Room|Meals|A day in all', rows);
  const who = await p.evaluate(() => __bj.lifeLine(__bj.rankNo()));
  check('whoNoTravel', !/get around|walk|ride|taxi|car\b/i.test(who) && /You stay in a deluxe room at the casino, comped, and eat at a café: \$67 a day in all/.test(who), who);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/nt-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
