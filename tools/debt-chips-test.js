// Borrowed chips don't drop your prestige, and the juice man tightened (Mike, 2026-11-30). Replays Mike's report: a Whale
// who owed the juice man and lost everything takes the rescue loan; he must stay a Whale while holding the money, the
// rescue gives at most $500,000 (and since 2026-12-02 at most 4x the best open table's top bet: $400,000), his rate is 20% every 5 hands whatever the rank (+10% after each rescue), and after two
// rescues he cuts you off. Losing the borrowed money lowers the figure underneath, but never the rank or the bar (2026-12-12). Usage: node tools/debt-chips-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, prestige, rawPres, levelOf, LEVELS, sharkRescue, sharkRate, sharkCut, sharkCutOff, fenceSellOffer, fenceOffer, OFFERS };\n";
fs.writeFileSync(dir + '/dc-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/dc-page.html'); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const st = () => p.evaluate(() => { const S = __bj.S; return { rank: __bj.LEVELS[__bj.levelOf(__bj.prestige())].name, chips: S.bankroll, owes: S.shark, rate: Math.round(__bj.sharkRate() * 100) / 100, rescues: S.sharkRescues || 0 }; });
  const rescueButtons = async () => { await p.evaluate(() => __bj.sharkRescue()); await p.waitForTimeout(700); return { text: (await p.innerText('#fenceText')).replace(/\n+/g, ' / '), btns: await p.$$eval('#fenceBtns button', bs => bs.map(x => x.innerText)) }; };
  // Mike's case: a Whale who owed $100,000 and lost every chip
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.settings.rules.fence = false; S.buyBonus = 8000; S.openSeen = 4; S.presHigh = 0, S.playPres = 400000; S.level = 5; S.gifted = 5; S.bankroll = 0; S.shark = 100000; S.sharkNext = 0; S.sharkRescues = 0; S.stash = []; S.line = null; S.card = 0; S.sharkOffer = { cut: 20000, broke: true }; __bj.hideSheets(); __bj.render(); __bj.hideSheets(); });
  const before = await st();
  check('sameRateAtWhale', before.rate === 0.2, before);
  const r1 = await rescueButtons();
  check('rescueCapped', r1.btns.includes('His interest plus $400,000 to play with') && !r1.btns.some(x => /1,000,000/.test(x)), r1);
  await p.click('#fenceBtns button:nth-child(2)'); await p.waitForTimeout(700);
  const after = await st();
  check('staysWhaleHoldingLoan', after.rank === 'Whale' && after.chips === 400000 && after.owes === 520000, after);
  check('rateAfterOneRescue', after.rate === 0.3, after);
  // losing the borrowed money takes $260,000 off the figure underneath (owing $520,000 with nothing in hand), but the rank
  // and the bar stay exactly where they were (2026-12-12): still a Whale
  const shownHolding = await p.evaluate(() => __bj.prestige());
  await p.evaluate(() => { __bj.S.bankroll = 0; });
  const lost = await st();
  check('losingItKeepsRank', lost.rank === 'Whale' && (await p.evaluate(() => __bj.rawPres())) === 140000 && (await p.evaluate(() => __bj.prestige())) === shownHolding, [lost, shownHolding, await p.evaluate(() => [__bj.prestige(), __bj.rawPres()])]);   // the figure underneath falls, the bar doesn't (2026-12-12: "It should never drop.")
  // second rescue: says it's the last; after it he's cut off
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.sharkOffer = { cut: 30000, broke: true }; });
  const r2 = await rescueButtons();
  check('secondIsLast', /His last loan: 8% a hand\b.*Say no and he hurts you\.$/.test(r2.text), r2);
  await p.click('#fenceBtns button:nth-child(1)'); await p.waitForTimeout(700);
  check('cutOffAfterTwo', await p.evaluate(() => __bj.sharkCutOff()) && (await st()).rescues === 2, await st());
  // rank doesn't change his rate: a Guppy pays the same base as a Whale
  await p.evaluate(() => { const S = __bj.S; S.sharkRescues = 0; S.presHigh = 0, S.playPres = 0; S.gifted = 0; S.level = 0; S.shark = 500; S.bankroll = 0; });
  check('guppySameRate', (await st()).rate === 0.2 && (await st()).rank === 'Guppy', await st());
  // a purchase preview while in debt: spending chips on a thing is a swap, not a gain or a loss
  await p.evaluate(() => { const S = __bj.S; S.presHigh = 0, S.playPres = 400000; S.shark = 0; S.card = 0; S.bankroll = 4000000; S.stash = []; });
  const pres0 = await p.evaluate(() => __bj.prestige());
  const pres1 = await p.evaluate(() => __bj.prestige(3000000, 0, -3000000));
  check('buyPreviewNoDebt', pres1 - pres0 === 3000000, [pres0, pres1]);
  await p.evaluate(() => { const S = __bj.S; S.shark = 2000000; });
  const pres2 = await p.evaluate(() => __bj.prestige()), pres3 = await p.evaluate(() => __bj.prestige(3000000, 0, -3000000));
  check('buyPreviewInDebt', pres2 === 400000 && pres3 === 400000 + 3000000 - 500000, [pres2, pres3]);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/dc-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
