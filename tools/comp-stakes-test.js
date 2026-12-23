// Comps follow your stakes (Mike, 2026-12-19): from Shark up, a day's average bet above the usual one raises the room's
// comp and the chance a meal is comped, all of it at 3x; below Shark nothing changes; a low-bet day takes back a share.
// Usage: node tools/comp-stakes-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, rankNo, compBoost, stakeRatio, stayBill, hideSheets, render, MEAL_LUCK, LIFE };\n";
const testPage = require('./test-page'), PAGE = 'comp-stakes-test-page.html';
const url = testPage(PAGE, HOOK, g => g.replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;"));
const cleanup = () => fs.rmSync(dir + '/' + PAGE, { force: true });
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 } })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const fails = [], check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const at = (pres, bet, lvl) => p.evaluate(([pres, bet, lvl]) => { const S = __bj.S; S.presHigh = 0; S.playPres = pres; S.bankroll = 5000000; S.day = { ok:0, all:0, bills:0, bet: bet * 10, hands: 10, lvl }; S.choice = {}; __bj.render();
    return { r: __bj.rankNo(), room: __bj.compBoost(__bj.LIFE[__bj.rankNo()].comp || 0, __bj.rankNo()) }; }, [pres, bet, lvl]);
  const sheet = async () => { await p.waitForTimeout(300); return (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : ''; };
  // Shark (level $250)
  let s = await at(30000, 250, 250); check('sharkUsual', s.r === 4 && s.room === 0.75, s);
  s = await at(30000, 100, 250); check('sharkUnderNoChange', s.room === 0.75, s);
  s = await at(30000, 500, 250); check('sharkDouble', Math.abs(s.room - 0.875) < 1e-9, s);
  s = await at(30000, 750, 250); check('sharkTriple', s.room === 1, s);
  s = await at(30000, 5000, 250); check('sharkCapped', s.room === 1, s);
  // the room bill shows the bigger comp
  await at(30000, 500, 250); await p.evaluate(() => __bj.stayBill(3, 1));
  let t = await sheet(); check('roomBillDouble', /\$121 \(the casino comps \$847\)/.test(t), t); await p.evaluate(() => __bj.hideSheets());
  await at(30000, 750, 250); await p.evaluate(() => __bj.stayBill(3, 1));
  t = await sheet(); check('roomBillTriple', /comped by the casino/.test(t), t); await p.evaluate(() => __bj.hideSheets());
  await at(30000, 250, 250); await p.evaluate(() => __bj.stayBill(3, 1));
  t = await sheet(); check('roomBillUsual', /\$242 \(the casino comps \$726\)/.test(t), t); await p.evaluate(() => __bj.hideSheets());
  // meals: a roll of 0.7 is paid at the Shark's 50%, comped at 2x (75%)
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => 0.7; });
  await at(30000, 250, 250); await p.evaluate(() => __bj.stayBill(1, 1)); t = await sheet(); check('mealUsualPaid', /taken from your chips/.test(t) && !/Comped/i.test(t), t); await p.evaluate(() => __bj.hideSheets());
  await at(30000, 500, 250); await p.evaluate(() => __bj.stayBill(1, 1)); t = await sheet(); check('mealDoubleComped', /Comped/i.test(t), t); await p.evaluate(() => __bj.hideSheets());
  // below Shark: Swordfish (level $50) betting 10x gets no more
  s = await at(12000, 500, 50); check('swordfishNoBoost', s.r === 3 && s.room === 0, s);
  await p.evaluate(() => { __bj.MEAL_LUCK.roll = () => 0.5; });
  await p.evaluate(() => __bj.stayBill(1, 1)); t = await sheet(); check('swordfishMealNotBoosted', !/Comped/i.test(t), t);
  // the comps table under Daily costs on the Rules screen (2026-12-19)
  await p.evaluate(() => { document.querySelectorAll('.sheet').forEach(x => x.hidden = true); document.getElementById('openRules').click(); }); await p.waitForTimeout(400);
  t = (await p.innerText('#compsTable')).replace(/\s+/g, ' ');
  check('table', /Guppy Free couch Never Minnow Full price Never Barracuda Half price Rarely \(1 in 50\) Swordfish All of it Rarely \(1 in 25\) Shark 75% About half Whale 75% Most \(80%\) Super Whale All of it Every one/.test(t)
    && /Usual bet 75% Shark about half, Whale most Twice the usual 87.5% Shark 75%, Whale 90% 3 times or more All of it Every one/.test(t), t);
  console.log(errs.length ? 'FAIL page errors ' + errs.join(' ') : 'PASS no page errors');
  await b.close(); cleanup();
  console.log(fails.length || errs.length ? 'FAIL: comp-stakes-test' : 'PASS: comp-stakes-test'); process.exit(fails.length || errs.length ? 1 : 0);
})();
