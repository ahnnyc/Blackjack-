// Your rank and the rank bar's share never go down (Mike, 2026-12-12: "My rank dropped. It should never drop.").
// A Shark a third of the way to Whale borrows $100,000 through the cashier and loses it all (debt beyond the chips), buys a
// thing, sells it back, and sends the eye candy home. Every number the bar shows is recorded as it changes, and none may
// be lower than the one before. The purchase, made while the figure underneath is $50,000 below the bar's mark, must
// still promise a gain on its card and raise the bar. An old save with no mark starts it at what it has now.
// Usage: node tools/rank-never-drops-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const url = require('./page')('rnd-page.html', { hook: 'window.__bj = { get S(){ return S; }, prestige, rawPres, rankNo, hideSheets, render, applyMotion, openCashier, fenceOffer, fenceSellOffer, stashList, sendHome, OFFERS };\nRANK_LUCK.roll = () => 2 / 3;' });
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9;
    S.playPres = 100000; S.bankroll = 20000; S.open = [true, true, true, true]; S.table = 1;
    S.line = { id:'testline', name:'a bigger casino marker', limit:1000000, rate:0.03 };
    S.people = { candy: true }; S.peoplePres = { candy: 5000 }; __bj.render(); __bj.hideSheets();
    // every share and rank the bar shows, as it changes
    window.__seen = []; const note = () => __seen.push([document.getElementById('levelBtn').textContent, document.getElementById('rbN').textContent]);
    new MutationObserver(note).observe(document.getElementById('top'), { subtree: true, childList: true, characterData: true }); note(); });
  const bar = () => p.evaluate(() => [document.getElementById('levelBtn').textContent, document.getElementById('rbN').textContent, __bj.prestige(), __bj.rawPres()]);
  const settle = async () => { for (let i = 0; i < 4; i++){ await p.evaluate(() => { __bj.hideSheets(); __bj.render(); }); await p.waitForTimeout(400); } };
  const start = await bar(); out.start = start;
  check('startShark', start[0] === 'Shark' && start[1] === '105,000 / 250,000 pts', start);
  // borrow through the real cashier ($95,238 plus the 5% fee: $100,000 owed), then lose every chip but $5,000
  await p.evaluate(() => __bj.openCashier('cardBor')); await p.waitForTimeout(200);
  await p.fill('#cardInput', '95238'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(700);
  await p.evaluate(() => { __bj.S.bankroll = 5000; __bj.render(); }); await settle();
  const debt = await bar(); out.inDebt = debt;
  check('debtNoDrop', debt[0] === start[0] && debt[1] === start[1] && debt[2] === start[2] && debt[3] < start[3], debt);
  // buy a thing while the figure underneath is below the bar's mark: the card promises a gain and the bar goes up
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'suit'))); await p.waitForTimeout(300);
  const card = await p.innerText('#fenceText'); out.offerCard = card.replace(/\n+/g, ' / ');
  const m = card.match(/Worth (?:at least )?([\d,]+)(?: to ([\d,]+))? pts toward/); check('offerPromisesGain', !!m && +(m[2] || m[1]).replace(/,/g, '') > 0, out.offerCard);
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(600);
  const said = await p.textContent('#msg').catch(() => ''); out.boughtSaid = said;
  await settle();
  const bought = await bar(); out.bought = bought;
  check('buyRaisesBar', bought[0] === start[0] && parseInt(bought[1]) > parseInt(debt[1]) && bought[2] > debt[2], bought);
  // sell it back: the sell card says your rank stays, and it does
  const x = await p.evaluate(() => __bj.stashList().length);
  await p.evaluate(() => __bj.fenceSellOffer(__bj.stashList()[__bj.stashList().length - 1])); await p.waitForTimeout(300);
  const sellCard = (await p.innerText('#fenceText')).replace(/\n+/g, ' / '); out.sellCard = sellCard;
  check('sellCardSaysStays', /Your rank stays where it is/.test(sellCard) && !/fall back|lowers your rank/i.test(sellCard), sellCard);
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(500); await settle();
  const sold = await bar(); out.sold = sold;
  check('sold', (await p.evaluate(() => __bj.stashList().length)) === x - 1, x);
  check('sellNoDrop', sold[0] === bought[0] && sold[1] === bought[1] && sold[2] === bought[2], sold);
  // the eye candy goes home: no drop
  await p.evaluate(() => { __bj.sendHome('candy'); __bj.render(); }); await settle();
  const home = await bar(); out.sentHome = home;
  check('sendHomeNoDrop', home[1] === bought[1] && home[2] === bought[2], home);
  // borrow more and lose it all: still no drop
  await p.evaluate(() => __bj.openCashier('cardBor')); await p.waitForTimeout(200);
  await p.fill('#cardInput', '95238'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(700);
  await p.evaluate(() => { __bj.S.bankroll = 0; __bj.render(); }); await settle();
  const deep = await bar(); out.deeperDebt = deep;
  check('deeperDebtNoDrop', deep[1] === bought[1] && deep[2] === bought[2], deep);
  // every share the bar showed along the way, in order: never lower than the one before, never a lower rank
  const seen = await p.evaluate(() => window.__seen.filter(([r, n]) => n !== ''));
  const order = ['Guppy', 'Minnow', 'Barracuda', 'Swordfish', 'Shark', 'Whale', 'Super Whale'];
  const drops = seen.filter((v, i) => i && (order.indexOf(v[0]) < order.indexOf(seen[i - 1][0]) || (v[0] === seen[i - 1][0] && parseInt(v[1].replace(/,/g, '')) < parseInt(seen[i - 1][1].replace(/,/g, '')))));
  check('barNeverFell', seen.some(v => v[1] === start[1]) && seen.some(v => v[1] === bought[1]) && drops.length === 0,   // how many readings depends on the machine; both shares must have been seen
     { readings: seen.length, shares: [...new Set(seen.map(v => v.join(' ')))], drops });
  // the mark is saved with the game: reload and the bar is where it was
  await p.reload(); await p.waitForTimeout(1500);
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets(); __bj.render(); }); await p.waitForTimeout(300);
  const back = await bar(); out.afterReload = back;
  check('keptOnReload', back[1] === bought[1] && back[2] === bought[2], back);
  // an old save (no mark): it starts at what the game has now, nothing invented
  const old = await p.evaluate(() => { delete __bj.S.presHigh; const v = __bj.prestige(); return [v, __bj.rawPres(), __bj.S.presHigh]; });
  check('oldSaveStartsNow', old[0] === old[1] && old[2] === old[1], old);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/rnd-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
