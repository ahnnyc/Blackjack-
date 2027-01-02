// Meals (Mike, 2026-12-05): every meal is a named dish from where your prestige eats, over 20 per place, priced like the place;
// since 2026-12-08 a meal is comped by chance, by where you eat: never fast food or the food court, 2% at the diner, 4% at
// the café, half at fine dining, 80% at the chef's table, every Super Whale meal. The meal plans
// you buy are gone; the personal chef stays. Since 2026-12-11 each meal is a menu card: where, the mood opener, the dish, its
// price, then a stamp in words (COMPED or FREE, the café chalking Comped, Free; since 2026-12-12 a paid meal has none) and one line on what it cost. Usage: node tools/meals-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, stayBill, availableOffers, MENUS, LIFE, MEAL_LUCK, OFFERS, rankNo, RULES, MEAL_TEXT, RANK_GETS };\n";
fs.writeFileSync(dir + '/ml-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/ml-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  // every place a rank eats has a menu of more than 20 dishes, no repeats
  const menus = await p.evaluate(() => __bj.LIFE.map(L => { const m = __bj.MENUS[L.eat]; if (!m) return [L.eat, 0]; const all = m.flat(); return [L.eat, all.length, new Set(all.map(x => [].concat(x[0]).join('|'))).size, m.map(x => x.length).join('/'), all.every(x => Array.isArray(x) && x.length === 2 && Array.isArray(x[0]) && x[0].length >= 2 && x[0].every(t => typeof t === 'string' && /^[A-Z0-9]/.test(t)) && x[1])]; }));
  check('menus', menus.every(m => m[1] === 24 && m[2] === 24 && m[3] === '8/8/8' && m[4]), menus);
  // made-up places only, eight a rank, each with a breakfast, a lunch and a dinner (Mike, 2026-12-23: "these will replace the real places")
  const places = await p.evaluate(() => Object.values(__bj.MENUS).map(m => m.map(x => x.map(d => d[1]).sort().join('|'))));
  check('twoToFourLines', await p.evaluate(() => Object.values(__bj.MENUS).flat(2).every(d => d[0].length >= 2 && d[0].length <= 4)), '');
  const real = await p.evaluate(() => (JSON.stringify(__bj.MENUS).match(/McDonald|Wendy|Taco Bell|In-N-Out|Shake Shack|Chipotle|Denny|IHOP|Peppermill|Bouchon|Nobu|Robuchon|Guy Savoy|Delilah|Mott 32|Ramsay|Wynn|Caesars|Bellagio|Dom P|Krug/g) || []));
  check('madeUpPlaces', places.length === 7 && places.every(m => new Set(m).size === 1 && new Set(m[0].split('|')).size === 8) && new Set(places.flatMap(m => m[0].split('|'))).size === 56 && !real.length, real);
  check('noMealPlans', await p.evaluate(() => !__bj.availableOffers().some(x => ['mealdeal', 'dinerplan'].includes(x.o.id)) && __bj.OFFERS.find(o => o.id === 'chefhire').retired !== true), '');
  // no meal is for sale (Mike, 2026-12-11: "do not offer meals as purchase items"): every offer that is a meal is retired
  const sold = await p.evaluate(() => __bj.OFFERS.filter(o => !o.retired && o.name && o.id !== 'chefhire' && /dinner|lunch|brunch|breakfast|tasting menu|\bmeal\b|feast/i.test(o.name + ' ' + (o.blurb || ''))).map(o => o.id));
  check('noMealsSold', sold.length === 0, sold);
  const bill = async (pres, set, i, name) => {
    await p.evaluate(([pres, set, i]) => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.motion = false; S.settings.rules.stay = true; S.fenceLast = 1e9; S.presHigh = 0, S.playPres = pres; S.card = 0; S.shark = 0; S.deals = {}; S.stash = []; S.mealW = 0; S.mealN = 0; S.gifted = 0; S.level = 0; Object.assign(S, set); __bj.render(); __bj.hideSheets(); S.day = { ok:0, all:0, bills:0 }; window.__b0 = S.bankroll; __bj.stayBill(i, 1); }, [pres, set, i]);
    await p.waitForTimeout(250);
    const t = (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ');
    if (shots && name) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/meal-' + name + '.png' });
    return t;
  };
  const spent = () => p.evaluate(() => window.__b0 - __bj.S.bankroll);
  // a Guppy pays for fast food
  const g = await bill(0, { bankroll: 1000 }, 1, 'guppy');
  check('guppyPays', /^ \| [A-Z][^|]+ \/ You [^|]*(lunch|luncheon|midday meal) at [^|]+ \/ (?:[^|/]+ \/ ){2,5}\$15, taken from your chips\.$/.test(g) && (await spent()) === 15, [g, await spent()]);
  // a Whale pays when the casino doesn't comp this one (a roll above its 80%)
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => 0.99; });
  const w = await bill(2000000, { bankroll: 200000 }, 2, 'whale');
  check('whalePays', /^ \| [A-Z][^|]+ \/ You [^|]*(dinner|supper)[^|]* at [^|]+ \/ (?:[^|/]+ \/ ){2,5}\$807, taken from your chips\.$/.test(w) && (await spent()) === 807, [w, await spent()]);
  // a Super Whale's meals and room are both comped by the casino (Mike, 2026-12-08: "Make Super Whale meals comped by the casino")
  const sw = await bill(6000000, { bankroll: 900000 }, 0, 'superwhale'), swSpent = await spent(), room = await bill(6000000, { bankroll: 900000 }, 3);
  check('superWhaleMeal', /^ \| [A-Z][^|]+ \/ You [^|]*(breakfast|brunch|morning meal)[^|]* at [^|]+ \/ (?:[^|/]+ \/ ){2,5}COMPED \/ On the house, as always\.$/.test(sw) && swSpent === 0, [sw, swSpent]);
  check('superWhaleRoom', /The penthouse: comped/.test(room), room);
  check('youHad', [g, w, sw].every(t => /\. \/ (?:\$[\d,]+ \/ )?[A-Z0-9][^|/]* \/ [A-Z0-9][^|/]* \/ /.test(t)), [g, w, sw]);   // what you had, as a list (Mike, 2026-12-21)
  check('youAteAt', [g, w, sw].every(t => / \/ You [a-z][^|/]* at [A-Z][^|/]*\. \/ (?:\$[\d,]+ \/ )?[A-Z0-9]/.test(t)), [g, w, sw]);   // and says where (Mike, 2026-12-15: "say you ate at")   // each card says you ate it (Mike, 2026-12-11: "make it clear the player had the meal")
  // Meal comps by where you eat (Mike, 2026-12-08: "it would be unusual to get comped before that", "The house shouldn't comp
  // me on fast food meals", Shark about half). The luckiest roll (0) never comps fast food or the food court, even betting big
  // or in debt, which comped before.
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => 0; });
  const big = await bill(0, { bankroll: 1000, mealW: 200, mealN: 10 }, 2, 'big-bet');
  check('fastFoodNeverComped', /\$16, taken from your chips/.test(big) && !/comped/i.test(big), big);
  const debt = await bill(0, { bankroll: 300, shark: 1000 }, 0);
  check('fastFoodInDebtPays', /\$11, taken from your chips/.test(debt) && !/comped/i.test(debt), debt);
  const court = await bill(2000, { bankroll: 1000 }, 1), courtRank = await p.evaluate(() => __bj.rankNo());
  check('foodCourtNeverComped', courtRank === 1 && /food court|\$20, taken from your chips/.test(court) && !/comped/i.test(court), [courtRank, court]);
  // [prestige, chips, roll, rank, comped?]: the diner 2%, the café 4%, fine dining 50%, the chef's table 80%
  const cases = [[6000, 1000, 0.01, 2, true], [6000, 1000, 0.03, 2, false], [15000, 1000, 0.03, 3, true], [15000, 1000, 0.05, 3, false],
    [50000, 5000, 0.49, 4, true], [50000, 5000, 0.51, 4, false], [2000000, 200000, 0.79, 5, true], [2000000, 200000, 0.81, 5, false]];
  for (const [pres, chips, roll, rank, comped] of cases){
    await p.evaluate(r => { __bj.MEAL_LUCK.roll = () => r; }, roll);
    const t = await bill(pres, { bankroll: chips }, 2, comped ? 'comp-' + rank : ''), sp = await spent(), rk = await p.evaluate(() => __bj.rankNo());
    const dc = await p.evaluate(() => __bj.S.day.comped || 0);
    const rare = rank < 4 ? /Your casino host picked up the check\. That doesn’t happen often\./ : /The casino picked up the check\./;
    check('comp-' + rank + '-' + roll, rk === rank && (comped ? /\/ (?:[^|/]+ \/ ){2,5}COMPED \/ /i.test(t) && rare.test(t) && !/PAID|taken from your chips/i.test(t) && sp === 0 && dc > 0 : /at [^|/]+\. \/ (?:[^|/]+ \/ ){2,5}\$[\d,]+, taken from your chips\.$/.test(t) && !/paid|comped/i.test(t) && sp > 0), [rk, t, sp, dc]);
  }
  // a Shark who chooses the diner gets the diner's chance, not fine dining's
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => 0.03; });
  const cheap = await bill(50000, { bankroll: 5000, choice: { meals: 2 } }, 2);
  check('cheaperChoiceDinerOdds', /\$53, taken from your chips/.test(cheap), cheap);
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => 0.01; });
  const cheap2 = await bill(50000, { bankroll: 5000, choice: { meals: 2 } }, 2);
  check('cheaperChoiceDinerComped', /Your casino host picked up the check/.test(cheap2), cheap2);
  await p.evaluate(() => { __bj.S.choice = {}; });
  // the words agree everywhere: rules text, Expenses notes, rank descriptions
  const words = await p.evaluate(() => [__bj.RULES.find(r => r.k === 'stay').desc, __bj.MEAL_TEXT.join(' | '), __bj.RANK_GETS.join(' | ')]);
  check('wordsAgree', /What the casino comps is in the tables below/.test(words[0])   /* the table itself: comp-stakes-test (2026-12-19) */
    && !/bet big|in debt|owe more/.test(words.join(' ')) && /about half your meals comped/.test(words[2]) && /most of your meals comped/.test(words[2]) && /every meal, comped/.test(words[2]), words);
  // never the same dish twice in a row
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => 0; });
  const d1 = await bill(0, { bankroll: 1000 }, 1), d2 = await bill(0, { bankroll: 1000 }, 1);
  const dish = d => { const a = d.split(' / ').filter(x => !/^\$[\d,]+$/.test(x));   // the price comes before the list on the cheaper cards (2027-01-02)
    return a[a.findIndex(x => /^You /.test(x)) + 1]; };
  check('noRepeat', dish(d1) !== dish(d2), [d1, d2]);   // the dish (since the menu card, part 2 is the opening phrase, which may repeat)
  // the chef cooks
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => Math.random(); });
  const chef = await bill(1000000, { bankroll: 50000, deals: { chefhire: 1e9 } }, 2, 'chef');
  check('chefCooks', /^ \| [^|]+ \/ Your hired chef made your (dinner|supper), from the house recipe \/ (?:[^|/]+ \/ ){2,5}FREE \/ Nothing taken from your chips\.$/.test(chef), chef);
  // a Super Whale's chef cooks on the casino (Mike, 2026-12-08: "Make the chef free at Super Whale too", "The first")
  const swChef = await bill(6000000, { bankroll: 900000, deals: { chefhire: 1e9 } }, 1, 'chef-superwhale'), swChefSpent = await spent();
  check('superWhaleChefComped', /^ \| [^|]+ \/ Your hired chef made your (lunch|luncheon|midday meal), from the house recipe \/ (?:[^|/]+ \/ ){2,5}COMPED \/ On the house, as always\.$/.test(swChef) && swChefSpent === 0, [swChef, swChefSpent]);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/ml-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
