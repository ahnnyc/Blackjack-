// Small regulars get rewarded: free chips the first time you reach Minnow ($100), Barracuda ($500) and Swordfish ($1,000),
// once per game, and the new-rank message never contradicts itself about the price; breakfast comped at Minnow; the room at half price at Barracuda and comped at Swordfish.
// Usage: node tools/perks-test.js [shotsdir]   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, prestige, rankNo, hideSheets, render, applyMotion, stayBill, whoYouAre, welcomeBack };\n";
fs.writeFileSync(dir + '/pk-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/pk-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.textContent('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.stay = true; S.bankroll = 5000; __bj.hideSheets(); __bj.render(); });
  const rankTo = async (pres, name) => { await p.evaluate(v => { __bj.S.presHigh = 0, __bj.S.playPres = v; __bj.render(); }, pres); await p.waitForTimeout(700);
    const s = await sheet(); if (shots && name) await p.screenshot({ path: shots + '/' + name + '.png' }); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(300); return s; };
  const bank = () => p.evaluate(() => __bj.S.bankroll);
  const bill = async (i) => { await p.evaluate(i => { __bj.S.day = { ok:0, all:0, bills:0 }; __bj.stayBill(i, 1); }, i); await p.waitForTimeout(300); const s = await sheet(); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(200); return s; };
  // no free chips at a new rank any more (Mike, 2026-12-14: "don't give free chips with the card"); meals are always paid, each a named dish (2026-12-05)
  let b0 = await bank();
  const m = await rankTo(1000, 'rank-minnow');
  check('minnowNoChips', /^New rank \| You are now a Minnow\. \/ The casino gives you casino credit: \$10,000 to borrow, 1\.5% interest a day and a 5% fee on each withdrawal\. Borrow it from Credit at the top of the screen\.[^/]* \/ You pay \$22 a night for a discount room at the casino and eat at the casino food court: \$47 a day in all\./.test(m || '') && !/free chips|Welcome gift/.test(m || '') && (await bank()) === b0, [m, await bank() - b0]);
  check('breakfastComped', /^ \| [A-Z][^|]+ \/ You [^|]*(breakfast|brunch|morning meal) at [^|]+ \/ \$6 \/ \$6, taken from your chips\.$/.test(await bill(0) || ''), await bill(0));
  check('lunchCharged', /^ \| [A-Z][^|]+ \/ You [^|]*(lunch|luncheon|midday meal)[^|]* at [^|]+ \/ \$8 \/ \$8, taken from your chips\.$/.test(await bill(1) || ''), await bill(1));
  // a deal covers only its own place: the hostel rate pays for the hostel at Minnow, not the casino room at Barracuda
  await p.evaluate(() => { __bj.S.deals = { extstay: 1e9 }; });
  check('hostelDealAtHostel', /A night in a discount room at the casino: free \(your weekly discount-room rate\)/.test(await bill(3) || ''), await bill(3));
  // Barracuda: $500, room half price
  b0 = await bank();
  const bc = await rankTo(5000, 'rank-barracuda');
  check('barracudaNoChips', /You are now a Barracuda\. \/ The casino gives you its room rate: half price\. The casino gives you more casino credit: \$25,000 to borrow, 1\.5% interest a day and a 5% fee on each withdrawal\. Borrow it from Credit at the top of the screen\.[^/]* \/ You pay \$30 a night for a standard room at the casino \(half price\) and eat at the casino’s diner: \$75 a day in all\./.test(bc || '') && !/free chips|Welcome gift/.test(bc || '') && (await bank()) === b0, [bc, await bank() - b0]);
  check('hostelDealNotAtCasino', /A night in a standard room at the casino \(half price\): \$30/.test(await bill(3) || '') && !/hostel rate/.test(await p.evaluate(() => __bj.whoYouAre())), [await bill(3), await p.evaluate(() => __bj.whoYouAre())]);
  await p.evaluate(() => { __bj.S.deals = {}; });
  check('roomHalf', /A night in a standard room at the casino \(half price\): \$30/.test(await bill(3) || ''), await bill(3));
  // Swordfish: $1,000, room comped
  b0 = await bank();
  const sw = await rankTo(10000, 'rank-swordfish');
  check('swordfishNoChips', /You are now a Swordfish\. \/ Your room is comped from now on\. The casino gives you VIP casino credit: \$50,000 to borrow, 1\.2% interest a day and a 5% fee on each withdrawal\. Borrow it from Credit at the top of the screen\.[^/]* \/ You stay in a deluxe room at the casino, comped, and eat at a café: \$95 a day in all\./.test(sw || '') && !/free chips|Welcome gift/.test(sw || '') && (await bank()) === b0, [sw, await bank() - b0]);
  check('roomComped', /^End of day 1: your room \| A night in a deluxe room at the casino: comped by the casino$/.test(await bill(3) || ''), await bill(3));
  check('whoSwordfish', /You stay in a deluxe room at the casino, comped, and eat at a café: \$95 a day in all\./.test(await p.evaluate(() => __bj.whoYouAre())), await p.evaluate(() => __bj.whoYouAre()));
  // the rank's name in words (the fish badges were removed 2026-12-03) on the new-rank message and on Welcome back
  await p.evaluate(() => { __bj.S.presHigh = 0, __bj.S.playPres = 30000; __bj.render(); }); await p.waitForTimeout(700);
  check('badgeOnNewRank', (await p.$eval('#fenceArt', e => e.querySelector('.rankword') ? 'rankword ' + e.textContent : e.innerHTML)) === 'rankword Shark', await p.$eval('#fenceArt', e => e.innerHTML));
  if (shots) await p.screenshot({ path: shots + '/badge-marlin.png' });
  await p.evaluate(() => { __bj.hideSheets(); __bj.welcomeBack(); }); await p.waitForTimeout(300);
  check('badgeOnWelcome', (await p.$eval('#fenceArt', e => e.textContent)) === 'Shark' && !!(await p.$('#fenceArt .rankword')), await p.$eval('#fenceArt', e => e.innerHTML));
  if (shots) await p.screenshot({ path: shots + '/badge-welcome.png' });
  await p.evaluate(() => __bj.hideSheets());
  await p.evaluate(() => { __bj.S.presHigh = 0, __bj.S.playPres = 10000; __bj.render(); }); await p.waitForTimeout(700); await p.evaluate(() => __bj.hideSheets());
  // dropping back and climbing again gives no second gift
  await rankTo(5000); b0 = await bank();
  const again = await rankTo(10000);
  check('noSecondGift', !/Welcome gift/.test(again || '') && (await bank()) === b0, [again, await bank() - b0]);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/pk-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
