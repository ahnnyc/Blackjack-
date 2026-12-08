// Meals (Mike, 2026-12-05): every meal is a named dish from where your rank eats, over 20 per place, priced like the place;
// meals are always paid, Whales and Super Whales included, unless the casino comps one: for an average bet since the
// last meal of at least twice the rank's usual bet, or half the time when you owe more than you hold. The meal plans
// you buy are gone; the personal chef stays. Usage: node tools/meals-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, stayBill, availableOffers, MENUS, LIFE, MEAL_LUCK, OFFERS, rankNo };\n";
fs.writeFileSync(dir + '/ml-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/ml-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  await p.click('#bankStart'); await p.waitForTimeout(400);
  // every place a rank eats has a menu of more than 20 dishes, no repeats
  const menus = await p.evaluate(() => __bj.LIFE.map(L => { const m = __bj.MENUS[L.eat]; if (!m) return [L.eat, 0]; const all = m.flat(); return [L.eat, all.length, new Set(all.map(x => x[0])).size, m.map(x => x.length).join('/'), all.every(x => Array.isArray(x) && x.length === 2 && x[0] && x[1])]; }));
  check('menus', menus.every(m => m[1] === 24 && m[2] === 24 && m[3] === '8/8/8' && m[4]), menus);
  check('noMealPlans', await p.evaluate(() => !__bj.availableOffers().some(x => ['mealdeal', 'dinerplan'].includes(x.o.id)) && __bj.OFFERS.find(o => o.id === 'chefhire').retired !== true), '');
  const bill = async (pres, set, i, name) => {
    await p.evaluate(([pres, set, i]) => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.motion = false; S.settings.rules.stay = true; S.fenceLast = 1e9; S.playPres = pres; S.card = 0; S.shark = 0; S.deals = {}; S.stash = []; S.mealW = 0; S.mealN = 0; S.gifted = 0; S.level = 0; Object.assign(S, set); __bj.render(); __bj.hideSheets(); S.day = { ok:0, all:0, bills:0 }; window.__b0 = S.bankroll; __bj.stayBill(i, 1); }, [pres, set, i]);
    await p.waitForTimeout(250);
    const t = (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ');
    if (shots && name) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/meal-' + name + '.png' });
    return t;
  };
  const spent = () => p.evaluate(() => window.__b0 - __bj.S.bankroll);
  // a Guppy pays for fast food
  const g = await bill(0, { bankroll: 1000 }, 1, 'guppy');
  check('guppyPays', /^Lunch \| [A-Z][^|]+ at [^|]+\. \/ \$8, taken from your chips\.$/.test(g) && (await spent()) === 8, [g, await spent()]);
  // a Whale pays full price too (no rank comp on meals)
  const w = await bill(2000000, { bankroll: 200000 }, 2, 'whale');
  check('whalePays', /^Dinner \| [A-Z][^|]+ at [^|]+\. \/ \$500, taken from your chips\.$/.test(w) && (await spent()) === 500, [w, await spent()]);
  // a Super Whale's meals and room are both comped by the casino (Mike, 2026-12-08: "Make Super Whale meals comped by the casino")
  const sw = await bill(6000000, { bankroll: 900000 }, 0, 'superwhale'), swSpent = await spent(), room = await bill(6000000, { bankroll: 900000 }, 3);
  check('superWhaleMeal', /^Breakfast \| [A-Z][^|]+ at [^|]+\. \/ Comped by the casino\.$/.test(sw) && swSpent === 0, [sw, swSpent]);
  check('superWhaleRoom', /The penthouse: comped/.test(room), room);
  // betting big since the last meal: comped
  const big = await bill(0, { bankroll: 1000, mealW: 200, mealN: 10 }, 2, 'big-bet');
  check('bigBetComped', /Comped \(\$11\)\. Your average bet since your last meal was \$20, at least twice what a Guppy usually bets/.test(big), big);
  const small = await bill(0, { bankroll: 1000, mealW: 90, mealN: 10 }, 2);
  check('smallBetPays', /\$11, taken from your chips/.test(small), small);
  // in debt: comped on a lucky roll, paid otherwise
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => 0.2; });
  const debt = await bill(0, { bankroll: 300, shark: 1000 }, 0, 'debt');
  check('debtComped', /Comped \(\$6\)\. You owe more than you have, so the casino picked this one up\. Rough night\./.test(debt), debt);
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => 0.9; });
  const debt2 = await bill(0, { bankroll: 300, shark: 1000 }, 0);
  check('debtUnluckyPays', /\$6, taken from your chips/.test(debt2), debt2);
  const notDebt = await bill(0, { bankroll: 3000, shark: 1000 }, 0);
  check('owingLessThanChipsPays', /\$6, taken from your chips/.test(notDebt), notDebt);
  // never the same dish twice in a row
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => 0; });
  const d1 = await bill(0, { bankroll: 1000 }, 1), d2 = await bill(0, { bankroll: 1000 }, 1);
  check('noRepeat', d1.split(' / ')[0] !== d2.split(' / ')[0], [d1, d2]);
  // the chef cooks
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => Math.random(); });
  const chef = await bill(1000000, { bankroll: 50000, deals: { chefhire: 1e9 } }, 2, 'chef');
  check('chefCooks', /^Dinner \| Your hired chef made [^|]+, from [^|]+’s recipe: free\.$/.test(chef), chef);
  // a Super Whale's chef cooks on the casino (Mike, 2026-12-08: "Make the chef free at Super Whale too", "The first")
  const swChef = await bill(6000000, { bankroll: 900000, deals: { chefhire: 1e9 } }, 1, 'chef-superwhale'), swChefSpent = await spent();
  check('superWhaleChefComped', /^Lunch \| Your hired chef made [^|]+, from [^|]+’s recipe: comped by the casino\.$/.test(swChef) && swChefSpent === 0, [swChef, swChefSpent]);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/ml-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
