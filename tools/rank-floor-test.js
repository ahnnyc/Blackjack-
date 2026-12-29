// Every offer moves you between 1% and 10% toward your next rank (Mike, 2026-12-10: "I don't want purchases to raise ranking
// more than 9 or ten percent max. It could be as low as one percent"; this replaced the 3% minimum of 2026-12-04). Opens every
// offer on sale, at the bottom of its own rank, and reads the percent it promises; buys a cigar and checks what it counts;
// sells a thing and checks what it gave goes with it from the figure underneath, while the bar keeps it (2026-12-12).
// Usage: node tools/rank-floor-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, OFFERS, LEVELS, fenceOffer, hostOffer, prestige, rawPres, stashList, fenceSellOffer, rangeWords, PEOPLE, rankRange };\nRANK_LUCK.roll = () => 2 / 3;   // the rank roll fixed at what offers gave before the range (2026-12-05); tools/rank-range-test.js tests the roll\n";
const src = fs.readFileSync(dir + '/game.html', 'utf8');
fs.writeFileSync(dir + '/rf-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  src.replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + dir + '/rf-page.html'); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; S.settings.rules.host = true; __bj.applyMotion(); S.fenceLast = 1e9; S.bankroll = 1e8; __bj.hideSheets(); });
  const ids = await p.evaluate(() => __bj.OFFERS.filter(o => !o.retired && o.kind !== 'credit').map(o => o.id));
  const low = [];
  for (const id of ids){
    const seen = await p.evaluate(id => { const S = __bj.S, o = __bj.OFFERS.find(x => x.id === id); S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.people = {}; S.peoplePres = {}; S.deals = {};
      S.presHigh = 0, S.playPres = __bj.LEVELS[o.rank].at; __bj.hideSheets(); o.kind === 'people' ? __bj.hostOffer(id) : __bj.fenceOffer(o);
      return document.getElementById('fenceSheet').hidden ? null : document.getElementById('fenceText').innerText; }, id);
    const t = seen && !/you win the game/.test(seen) && await p.evaluate(id => { const o = __bj.OFFERS.find(x => x.id === id); if (!__bj.LEVELS[o.rank + 1]) return ''; const P = o.kind === 'people', rr = P ? __bj.rankRange(__bj.PEOPLE[id].prestige, __bj.prestige()) : __bj.rankRange(o.price, __bj.prestige(), o); return __bj.rangeWords(rr, P, __bj.prestige(), P ? 0 : o.price); }, id);   // the range is no longer on the card (2026-12-22)
    const gap = await p.evaluate(id => { const o = __bj.OFFERS.find(x => x.id === id), L = __bj.LEVELS; return L[o.rank + 1] ? L[o.rank + 1].at - L[o.rank].at : 1; }, id);
    // the card says points since 2026-12-19; read back as the share of the way the rule is set in (whole percents, as the bar showed them)
    const mp = t && t.match(/^([\d,]+)(?: to ([\d,]+))? prestige/), pc = v => v == null ? v : String(Math.floor(100 * +v.replace(/,/g, '') / gap)), m = mp && [mp[0], pc(mp[1]), pc(mp[2])], top = seen && !mp;   // the offer card's short line (2026-12-11)   // a Super Whale treasure names the set and the win instead (Mike, 2026-12-08)
    out['pct_' + id] = m ? +m[1] : top ? 'rank up / top' : t;
    const used = await p.evaluate(id => { const o = __bj.OFFERS.find(x => x.id === id); return o.kind === 'treat' || !!o.tip || (o.kind === 'save' && !o.keep); }, id), spendTop = await p.evaluate(id => { const o = __bj.OFFERS.find(x => x.id === id), L = __bj.LEVELS; return L[o.rank + 1] ? Math.ceil(100 * 2 * Math.max(0.2, 4.5 * [0.21, 0.28, 0.19, 0.22, 0.58, 1.25, 2.63, 6.58, 15.8][o.rank] || 0) * (o.price || 0) * (o.deal ? 2 : o.flop ? 1.6 : 1) / (L[o.rank + 1].at - L[o.rank].at)) : 0; }, id);   // no cap since 2026-12-18: up to double 20 cents per dollar   // used up: half, 0.5% (shown 0%) to 5% (2026-12-12)
    if (!(m ? +m[1] >= (used ? 0 : 1) && +(m[2] || m[1]) <= Math.max(used ? 12 : 10, spendTop) && +(m[2] || m[1]) > 0 : top)) low.push(id);
  }
  check('everyOfferIn1To10_usedUpTo5', low.length === 0, low);
  // a cigar ($30, 3% of the $1,000 to Minnow) counts $17.63: half of $35.26, as it is used up (2026-12-12; 2026-12-10: 1% to 10%, by price)
  const cig = await p.evaluate(async () => { const S = __bj.S; S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.people = {}; S.presHigh = 0, S.playPres = 0; __bj.hideSheets();
    const p0 = __bj.prestige(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'cigar')); return p0; });
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300);
  check('cigarCounts29', (await p.evaluate(() => __bj.prestige())) === cig + 28,   /* $30 at Guppy counts 28.35 points: 94.5 cents per dollar (2026-12-26) */ [cig, await p.evaluate(() => __bj.prestige())]);
  // a scarf at Shark costs $506 (0.2% of the $225,000 gap): counts $5,318.36, and selling takes it all away underneath, but the bar keeps it (2026-12-12: "It should never drop.")
  const sold = await p.evaluate(async () => { const S = __bj.S; S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.presHigh = 0, S.playPres = 25000; __bj.hideSheets(); return __bj.prestige(); });
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'suit'))); await p.waitForTimeout(200);
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300);
  const after = await p.evaluate(() => ({ p: __bj.prestige(), x: __bj.stashList()[0] }));
  check('suitBonus', after.p === sold + 5318 && after.x.paid === 506 && after.x.bonus === 4812.36, after);
  await p.evaluate(() => { __bj.hideSheets(); __bj.fenceSellOffer(__bj.stashList()[0]); }); await p.waitForTimeout(200);
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300);
  check('sellTakesBonus', (await p.evaluate(() => [__bj.rawPres(), __bj.prestige()])).join() === [sold, after.p].join(), await p.evaluate(() => [__bj.rawPres(), __bj.prestige()]));
  await b.close(); fs.unlinkSync(dir + '/rf-page.html');
  console.log(JSON.stringify({ ...out, errors, fails }, null, 1)); process.exit(fails.length || errors.length ? 1 : 0);
})();
