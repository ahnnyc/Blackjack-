// One meal a day, breakfast, lunch and dinner in turn, and the room at the day's end (Mike, 2026-12-25: "Cut meals to one a day").
// Plays the hand count through seven days and reads what each hand queues; the Expenses figure is the average of the three.
// Usage: node tools/one-meal-test.js
const { chromium } = require('playwright');
const url = require('./page')('om-page.html', { hook: 'window.__got = []; stayBill = (i, day) => { __got.push([i, day, __n]); }; queueSheet = f => f(); sponsorDay = () => {};\nwindow.__bj = { get S(){ return S; }, get history(){ return history; }, stayAfterHand, mealsDay, dayCost, LIFE, handsThisGame, MEAL_TEXT };' });
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts/, r => r.abort());
  await p.goto(url); await p.waitForTimeout(1200); const fails = [], check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const got = await p.evaluate(() => { const S = __bj.S; S.settings.rules.stay = true; S.staySeen = __bj.handsThisGame(); __got.length = 0;
    for (window.__n = 1; __n <= 525; __n++){ __bj.history.push({ s: S.session, n: 0, w: 0, t: 1, b: S.bankroll, d: [], h: [], tb: 0 }); S.round = null; __bj.stayAfterHand(); } return __got; });
  const want = []; for (let d = 1; d <= 7; d++) want.push([(d - 1) % 3, d, d * 75 - 38], [3, d, d * 75]);
  check('oneMealAndOneRoomADay', JSON.stringify(got) === JSON.stringify(want), got);
  const avg = await p.evaluate(() => __bj.LIFE.map(L => [__bj.mealsDay(L), L.comped ? 0 : Math.round(L.meals.reduce((a, x) => a + x, 0) / 3)]));
  check('averageShown', avg.every(([a, w]) => a === w) && avg[0][0] === 14, avg);
  check('saysOne', await p.evaluate(() => !__bj.MEAL_TEXT.some(t => /hree/.test(t))), ''); check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
