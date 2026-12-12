// Casino credit comes with rank (Mike, 2026-12-12: "I should have casino credit at least when I'm swordfish", then "Tie casino
// credit to rank."): with nothing owned, a Minnow is offered $10,000, a Barracuda $25,000 and a Swordfish $50,000; a player
// on the $10,000 line who reaches Swordfish is offered the $50,000 line; a Guppy's Credit screen names Minnow; the scarf,
// Keepall and ring no longer say they unlock credit; and no wording anywhere says to buy something to unlock credit.
// Usage: node tools/credit-rank-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const url = require('./page')('cr-page.html', { hook: 'window.__bj = { get S(){ return S; }, OFFERS, availableOffers, hideSheets, render, applyMotion, openCashier, fenceOffer, dealerUpsell, renderStoryCredit, rankNo };' });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500); await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets(); });
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const credit = (pres, line) => p.evaluate(([pres, line]) => { const S = __bj.S; S.playPres = pres; S.gifted = 0; S.bankroll = 5000; S.stash = []; S.line = line; S.card = 0; __bj.render(); __bj.hideSheets(); S.bankroll = 5000;
    return { rank: __bj.rankNo(), offered: __bj.availableOffers().filter(x => x.o.kind === 'credit').map(x => x.o.id + ':' + x.o.limit) }; }, [pres, line]);
  // nothing owned: each rank's own line is offered
  const g = await credit(0, null); check('guppyNoCredit', g.rank === 0 && !g.offered.length, g);
  const m = await credit(1000, null); check('minnow10k', m.rank === 1 && m.offered.includes('card:10000'), m);
  const ba = await credit(5000, null); check('barracuda25k', ba.rank === 2 && ba.offered.includes('card2:25000'), ba);
  const sw = await credit(10000, null); check('swordfish50k', sw.rank === 3 && sw.offered.includes('gold:50000'), sw);
  // on the $10,000 line at Swordfish: offered the $50,000 line (and $25,000, also bigger than what you have)
  const up = await credit(10000, { id: 'card', name: 'casino credit', limit: 10000, rate: 0.015 });
  check('upgradeTo50k', up.offered.includes('gold:50000') && !up.offered.includes('card:10000'), up);
  // a game that already has a line keeps it
  const kept = await p.evaluate(() => __bj.S.line && __bj.S.line.id); check('lineKept', kept === 'card', kept);
  // a Guppy's Credit screen names the rank, not an item
  await credit(0, null); await p.evaluate(() => __bj.openCashier()); await p.waitForTimeout(300);
  const note = await p.evaluate(() => document.getElementById('cardNote').textContent);
  check('guppyNoteNamesMinnow', note === 'No credit yet. The casino offers it at Minnow.', note);
  await credit(1000, null); await p.evaluate(() => __bj.openCashier()); await p.waitForTimeout(300);
  const note2 = await p.evaluate(() => document.getElementById('cardNote').textContent);
  check('minnowNote', note2 === 'No credit yet. The casino will offer it between hands.', note2);
  // the scarf, Keepall and ring offer cards no longer mention credit
  for (const id of ['suit', 'watch', 'ring']){
    const t = await p.evaluate(id => { const S = __bj.S; S.line = null; __bj.render(); __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === id)); return document.getElementById('fenceSheet').innerText; }, id);
    check(id + 'NoUnlock', !/unlock|casino credit/i.test(t), t);
  }
  // the dealer's credit hints, and the whole game's wording: nothing says to buy something to unlock credit
  const hints = await p.evaluate(() => { __bj.hideSheets(); return [...Array(400)].map(() => __bj.dealerUpsell()).join(' | '); });
  check('hintsNoItem', !/credit[^|]*(scarf|Hermès|Louis Vuitton|bag|diamond|Tiffany)|(scarf|Hermès|Louis Vuitton|bag|diamond|Tiffany)[^|]*credit/i.test(hints), hints.slice(0, 300));
  const src = fs.readFileSync(dir + '/game.html', 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
  const bad = src.match(/['"][^'"\n]*(Buy [^'"\n]*unlock|[Uu]nlocks? [^'"\n]*credit|credit opens up (once|with)|credit comes with a (diamond|Louis|scarf))[^'"\n]*['"]/g);
  check('noUnlockWording', !bad, bad);
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
