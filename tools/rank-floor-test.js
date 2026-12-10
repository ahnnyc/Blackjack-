// Every offer moves you at least 3% toward your next rank (Mike, 2026-12-04: "seems like we shouldn't have anyting lower than
// 3%", then "1, for every offer"). Opens every offer on sale, at the bottom of its own rank, and reads the percent it promises;
// buys a cigar and checks it counts its price plus 3% of Guppy (Mike, 2026-12-10: cheaper offers give less); sells a thing bought with a bonus and checks the bonus goes with it;
// checks eye candy too.
// Usage: node tools/rank-floor-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, OFFERS, LEVELS, fenceOffer, hostOffer, prestige, stashList, fenceSellOffer };\nRANK_LUCK.roll = () => 2 / 3;   // the rank roll fixed at what offers gave before the range (2026-12-05); tools/rank-range-test.js tests the roll\n";
const src = fs.readFileSync(dir + '/game.html', 'utf8');
fs.writeFileSync(dir + '/rf-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  src.replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + dir + '/rf-page.html'); await p.waitForTimeout(1500);
  await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; S.settings.rules.host = true; __bj.applyMotion(); S.fenceLast = 1e9; S.bankroll = 1e8; __bj.hideSheets(); });
  const ids = await p.evaluate(() => __bj.OFFERS.filter(o => !o.retired && o.kind !== 'credit').map(o => o.id));
  const low = [];
  for (const id of ids){
    const t = await p.evaluate(id => { const S = __bj.S, o = __bj.OFFERS.find(x => x.id === id); S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.people = {}; S.peoplePres = {}; S.deals = {};
      S.playPres = __bj.LEVELS[o.rank].at; __bj.hideSheets(); o.kind === 'people' ? __bj.hostOffer(id) : __bj.fenceOffer(o);
      return document.getElementById('fenceSheet').hidden ? null : document.getElementById('fenceText').innerText; }, id);
    const m = t && t.match(/gets you (?:at least )?(\d+)%(?: to \d+%)? closer/), top = t && (/Makes you a|Impresses the casino\.(\n|$)/.test(t) || (/treasures sold only to Super Whales/.test(t) && !/Impresses/.test(t)));   // a Super Whale treasure names the set and the win instead (Mike, 2026-12-08)
    out['pct_' + id] = m ? +m[1] : top ? 'rank up / top' : t;
    if (!(m ? +m[1] >= 3 : top)) low.push(id);
  }
  check('everyOfferAtLeast3', low.length === 0, low);
  // a cigar ($30) at the bottom of Guppy counts its price plus 3% of the $1,000 to Minnow: $60
  const cig = await p.evaluate(async () => { const S = __bj.S; S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.people = {}; S.playPres = 0; __bj.hideSheets();
    const p0 = __bj.prestige(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'cigar')); return p0; });
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(300);
  check('cigarCounts60', (await p.evaluate(() => __bj.prestige())) === cig + 60, [cig, await p.evaluate(() => __bj.prestige())]);
  // a scarf at Shark costs $506: counts its price plus 3% of Shark's gap ($6,750), and selling takes it all away
  const sold = await p.evaluate(async () => { const S = __bj.S; S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.playPres = 25000; __bj.hideSheets(); return __bj.prestige(); });
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'suit'))); await p.waitForTimeout(200);
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(300);
  const after = await p.evaluate(() => ({ p: __bj.prestige(), x: __bj.stashList()[0] }));
  check('suitBonus', after.p === sold + 7256 && after.x.paid === 506 && after.x.bonus === 6750, after);
  await p.evaluate(() => { __bj.hideSheets(); __bj.fenceSellOffer(__bj.stashList()[0]); }); await p.waitForTimeout(200);
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(300);
  check('sellTakesBonus', (await p.evaluate(() => __bj.prestige())) === sold, await p.evaluate(() => __bj.prestige()));
  await b.close(); fs.unlinkSync(dir + '/rf-page.html');
  console.log(JSON.stringify({ ...out, errors, fails }, null, 1)); process.exit(fails.length || errors.length ? 1 : 0);
})();
