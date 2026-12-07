// The Super Whale treasures (Mike, 2026-12-06): about $20M of fun, specific things offered only at Super Whale; owning
// them all ends the game in a win. Also checks that every meal's picture is the dish itself, or a covered plate or
// takeout bag. Usage: node tools/treasure-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, availableOffers, OFFERS, EXCL, exclOwned, fenceOffer, fenceBuy, showDead, newGame, rankNo, dishArt, MENUS, stayBill, LIFE, MEAL_LUCK, CLOCHE_ART, TAKEOUT_ART };\n";
fs.writeFileSync(dir + '/tr-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/tr-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  await p.click('#bankStart'); await p.waitForTimeout(400);
  const shot = async name => { if (shots) await p.locator('#fenceSheet .panel, #deadSheet .panel').filter({ visible: true }).first().screenshot({ path: shots + '/' + name + '.png' }); };

  // the set: seven things, about $20M together, all at Super Whale, none sold anywhere else under the same name
  const set = await p.evaluate(() => { const x = __bj.EXCL(); return { n: x.length, total: x.reduce((a, o) => a + o.price, 0), ranks: [...new Set(x.map(o => o.rank))], kinds: [...new Set(x.map(o => o.kind))],
    dup: x.filter(o => __bj.OFFERS.some(y => y !== o && !y.excl && y.name && y.name.toLowerCase() === o.name.toLowerCase())).map(o => o.name) }; });
  check('set', set.n === 7 && set.total === 22304965 && set.ranks.join() === '6' && set.kinds.join() === 'rank' && !set.dup.length, set);

  // offered only at Super Whale
  const at = async r => p.evaluate(r => { const S = __bj.S; __bj.hideSheets(); S.bankroll = 3e7; S.card = 0; S.shark = 0; S.stash = []; S.gifted = r; S.level = r; S.playPres = 0; __bj.render(); return { rank: __bj.rankNo(), excl: __bj.availableOffers().filter(x => x.o.excl).length }; }, r);
  const whale = await at(5), sw = await at(6);
  check('onlySuperWhale', whale.rank === 5 && whale.excl === 0 && sw.rank === 6 && sw.excl === 7, { whale, sw });

  // the offer says what it is and how many you own
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'db5')); });
  await p.waitForTimeout(300);
  const offer = (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ');
  check('offerText', /Bond/.test(offer) && /One of 7 treasures sold only to Super Whales\. You own 0 of 7\./.test(offer) && /\$6,385,000/.test(offer) && /You win the game/.test(offer), offer);
  await shot('treasure-offer');

  // buying six doesn't end the game; the seventh does
  const buy = id => p.evaluate(id => { __bj.hideSheets(); __bj.fenceBuy(__bj.OFFERS.find(o => o.id === id)); }, id);
  for (const id of ['piano', 'db5', 'g4', 'space', 'lambo', 'elvis']){ await buy(id); await p.waitForTimeout(80); }
  const six = await p.evaluate(() => ({ dead: !!__bj.S.dead, owned: __bj.exclOwned() }));
  check('sixNotOver', !six.dead && six.owned === 6, six);
  await p.evaluate(() => { __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'warhol')); }); await p.waitForTimeout(300);
  const last = await p.innerText('#fenceText');
  check('lastSaysWin', /It’s the last one/.test(last), last);
  await buy('warhol'); await p.waitForTimeout(2500);
  const won = await p.evaluate(() => ({ won: __bj.S.dead && __bj.S.dead.won, h: document.getElementById('fenceH').textContent, t: document.getElementById('fenceText').textContent }));
  check('winSheet', won.won === true && won.h === 'You bought it all' && /nothing left to buy/i.test(won.t), won);
  await shot('treasure-win');
  await p.click('#fenceBtns button'); await p.waitForTimeout(400);
  const fin = await p.evaluate(() => ({ h: document.getElementById('deadH').textContent, art: document.getElementById('deadArt').textContent, t: document.getElementById('deadText').textContent, btn: document.getElementById('deadStart').textContent, shown: !document.getElementById('deadSheet').hidden }));
  check('finalCard', fin.shown && fin.h === 'You win' && fin.art === 'You own Vegas' && /all 7 Super Whale treasures/.test(fin.t) && fin.btn === 'Start a new game with $1,000', fin);
  await shot('treasure-final');
  // play stays blocked until a new game, and the new game starts clean with the usual wording back
  await p.click('#deadStart'); await p.waitForTimeout(600);
  const fresh = await p.evaluate(() => ({ dead: !!__bj.S.dead, bank: __bj.S.bankroll, owned: __bj.exclOwned() }));
  check('newGame', !fresh.dead && fresh.bank === 1000 && fresh.owned === 0, fresh);

  // every dish's picture: an emoji of the dish, or a covered plate / takeout bag; takeout only where you eat on the run
  const arts = await p.evaluate(() => Object.entries(__bj.MENUS).flatMap(([place, m]) => m.flat().map(([d]) => { const a = __bj.dishArt(d, place); return [place, d, a === __bj.CLOCHE_ART ? 'plate' : a === __bj.TAKEOUT_ART ? 'bag' : a]; })));
  const want = { 'a 10-ounce top sirloin with a salad, mashed potatoes, green beans and a house root beer': '🥩', 'an 8-ounce steak with three grilled jumbo shrimp, a salad and a baked potato': '🥩', 'the wok-fried Maine lobster with ginger and scallions, and a glass of white Burgundy': '🦞', 'The Original 1762, hot roast beef with sharp cheddar and creamy horseradish sauce on warm bread, with chips and a lemonade': '🥪', 'bluefin otoro nigiri, fatty tuna brushed with soy on seasoned rice, and a cup of green tea': '🍣',
    'an 8-count of Chick-fil-A Nuggets with Polynesian sauce, Waffle Potato Fries and a Frosted Lemonade': '🍗', 'Oscietra caviar service with tiny waffles, crème fraîche and chives, and a glass of champagne': 'plate', 'a warm Classic Roll dripping with cream cheese frosting, and a cold brew': 'bag', 'Imperial Peking duck, sliced at the table and rolled in thin wrappers with scallion, cucumber and hoisin, and jasmine tea': 'plate', 'the famous fresh fruit salad, a heaped plate of melon, pineapple, strawberries and grapes, and an iced tea': 'plate' };
  const bad = Object.entries(want).filter(([d, a]) => (arts.find(x => x[1] === d) || [])[2] !== a);
  const bagOff = arts.filter(x => x[2] === 'bag' && !['the fast-food counter', 'the casino food court'].includes(x[0]));
  check('dishArt', !bad.length && !bagOff.length && arts.length === 168, { bad, bagOff, n: arts.length });
  // no vague dish names left
  const vague = arts.map(x => x[1]).filter(d => /special\b|combo platter|seafood (platter|tower)|tasting menu|omakase$|dégustation|prix fixe|Box Combo|Caniac Combo/i.test(d) && !/Milos Special/.test(d));
  check('noVague', !vague.length, vague);
  // the meal message shows the dish's picture
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.stay = true; S.gifted = 4; S.level = 4; S.bankroll = 5e5; __bj.MEAL_LUCK.roll = () => 0.55; S.dishLast = {}; __bj.render(); __bj.hideSheets(); S.day = { ok:0, all:0, bills:0 }; __bj.stayBill(2, 1); });
  await p.waitForTimeout(300);
  const meal = await p.evaluate(() => ({ art: document.getElementById('fenceArt').textContent, text: document.getElementById('fenceText').textContent }));
  check('mealPicture', meal.art === '🥩' && /tomahawk/.test(meal.text), meal);
  await shot('meal-picture');

  check('noErrors', !errs.length, errs);
  console.log(JSON.stringify(out, null, 1));
  console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'ALL PASS');
  await b.close(); fs.unlinkSync(dir + '/tr-page.html');
  process.exit(fails.length ? 1 : 0);
})();
