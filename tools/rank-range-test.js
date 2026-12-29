// What an offer does for your prestige is a range, revealed when you buy (Mike, 2026-12-05). The offer says "3% to 12% closer";
// buying rolls a value in that range, the message reveals it ("+7% toward Minnow"; what it could have been is not said since 2026-12-22), a low roll
// gives half, a high one double, the percent counts up and stays a few seconds, the 3% minimum holds, the roll averages what the offer used to give, selling takes back
// exactly what it gave from the figure underneath (the bar keeps it, 2026-12-12), and eye candy rolls too. Usage: node tools/rank-range-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, OFFERS, LEVELS, fenceOffer, hostOffer, prestige, rawPres, stashList, fenceSellOffer, rankRange, LOT, rollRank, rankValue, RANK_LUCK, personPres, fenceBuy, rankPct, rangeWords, PEOPLE };\n";
fs.writeFileSync(dir + '/rr-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + dir + '/rr-page.html'); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const reset = (pres, luck) => p.evaluate(([pres, luck]) => { const S = __bj.S; S.settings.rules.motion = false; S.settings.rules.host = true; S.settings.rules.dealerTalk = false;   /* the dealer's remark on a treat now holds the next offer back (2026-12-16); these checks are about rank, not him */ __bj.applyMotion(); S.fenceLast = 1e9; S.bankroll = 1e7;
    S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.people = {}; S.peoplePres = {}; S.deals = {}; S.tipped = {}; S.presHigh = 0, S.playPres = pres; S.level = 0; S.gifted = 0; __bj.RANK_LUCK.roll = () => luck; __bj.hideSheets(); __bj.render(); __bj.hideSheets(); }, [pres, luck]);
  // the dice: half at 0, the old amount at 2/3, double at 1; averages the old amount
  const dice = await p.evaluate(() => { const rr = { base: 1000, lo: 500, hi: 2000 }; const at = u => { __bj.RANK_LUCK.roll = () => u; return __bj.rollRank(rr); };
    const ends = [at(0), at(2 / 3), at(1)]; let sum = 0, n = 200000; for (let i = 0; i < n; i++) sum += at(Math.random()); return { ends, mean: Math.round(sum / n) }; });
  check('diceEnds', dice.ends.join() === '500,1000,2000', dice.ends);
  check('diceAveragesOld', Math.abs(dice.mean - 1000) <= 10, dice.mean);
  // sunglasses ($191) at the start of Guppy, 19% of the $1,000 gap: worth $43.57 (2026-12-10: 1% to 10%), so $21.79 to $87.14: 2% to 8% of the way to Minnow
  await reset(0, 0);
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'shirt'))); await p.waitForTimeout(200);
  const offer = await p.innerText('#fenceText') + ' ' + await p.innerText('#fenceBtns');   // the price is on the button (2026-12-23)
  check('offerHidesRank', /\$191/.test(offer) && /Your cash/i.test(offer) && !/\d prestige|toward|rank|Makes you|WHAT YOU GET|One use|Yours to keep/i.test(offer), offer);   // only the offer, its cost and your cash (Mike, 2026-12-22)
  for (const [luck, pct, pts] of [[0, 2, 21], [1, 8, 87]]){   // in points since 2026-12-19; the count still steps once per old percent
    await reset(0, luck);
    await p.evaluate(() => { __bj.S.settings.rules.motion = true; __bj.applyMotion(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'shirt')); }); await p.waitForTimeout(900);   // animations on, as most players have them
    await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(600);
    const early = await p.evaluate(() => document.getElementById('reveal').hidden);   // waits for the card flying to your stuff
    await p.waitForTimeout(1000);
    const counting = await p.evaluate(() => document.getElementById('reveal').hidden ? null : document.querySelector('#reveal .rv-n').textContent);
    await p.waitForTimeout(Math.max(2000, Math.min(4400, (pct + 1) * 1000) + 500));   // the count takes 4.4 s at most (2026-12-26)
    const r = await p.evaluate(() => ({ p: __bj.prestige(), msg: document.getElementById('msg') ? document.getElementById('msg').innerText : '', x: __bj.stashList()[0] }));
    check('reveal_' + luck, r.p === (luck ? 87 : 21), r);
    const say = await p.evaluate(() => [...document.querySelectorAll('#msg, .msg, #status, #message')].map(e => e.innerText).join(' | ') || document.body.innerText.match(/You bought[^\n]*/)?.[0]);
    const card = await p.evaluate(() => document.getElementById('reveal').hidden ? null : document.getElementById('reveal').innerText.replace(/\n+/g, ' / '));
    check('waitsForCard_' + luck, early, early);
    check('countsUp_' + luck, !!counting && +counting.replace(/\D/g, '') < pts, counting);   // still on its way up a moment after buying
    check('revealCard_' + luck, card === '+' + pts + ' prestige toward Minnow', card);
    check('revealSays_' + luck, new RegExp('\\+' + pts + ' prestige toward Minnow\\.').test(say || ''), say);
    // selling takes back exactly what it gave from the figure underneath, but the bar keeps it (2026-12-12: "It should never drop.")
    await p.evaluate(() => { __bj.hideSheets(); __bj.fenceSellOffer(__bj.stashList()[0]); }); await p.waitForTimeout(200);
    await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300);
    check('sellTakesBack_' + luck, (await p.evaluate(() => [__bj.rawPres(), __bj.prestige()])).join() === '0,' + r.p, await p.evaluate(() => [__bj.rawPres(), __bj.prestige()]));   // underneath, back where it started (chips you hold don't count); the bar stays
  }
  // a $25 offer at Guppy (2.5% of the gap) is worth $34.45, so $17.23 to $68.90: inside 1% to 10%
  await reset(0, 0);
  check('floorHolds', (await p.evaluate(() => JSON.stringify(__bj.rankRange(25)))) === JSON.stringify({ base: 34.45, lo: 17.23, hi: 68.9 }), await p.evaluate(() => __bj.rankRange(25)));
  // eye candy rolls too, and keeps its roll
  await reset(25000, 1);
  const before = await p.evaluate(() => __bj.prestige());
  await p.evaluate(() => __bj.hostOffer('candy')); await p.waitForTimeout(200);
  const ctext = await p.innerText('#fenceText') + ' ' + await p.innerText('#fenceBtns');
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(400);
  const got = await p.evaluate(() => [__bj.prestige(), __bj.personPres('candy')]);
  check('candyRolls', /\$300/.test(ctext) && !/\d prestige|toward|closer|rank/i.test(ctext) && Math.abs(got[0] - before - got[1]) < 1 && got[1] > 0, [ctext, before, got]);
  // every offer on sale, at the bottom of its rank, shows a range inside 1% to 10% (Mike, 2026-12-10: "I don't want purchases to raise
  // ranking more than 9 or ten percent max. It could be as low as one percent")
  const ids = await p.evaluate(() => __bj.OFFERS.filter(o => !o.retired && o.kind !== 'credit').map(o => o.id)), bad = [];
  for (const id of ids){
    await p.evaluate(id => { const S = __bj.S, o = __bj.OFFERS.find(x => x.id === id); S.stash = []; S.people = {}; S.peoplePres = {}; S.deals = {}; S.tipped = {}; S.presHigh = 0, S.playPres = __bj.LEVELS[o.rank].at; S.level = o.rank; S.gifted = o.rank; __bj.hideSheets(); __bj.render(); __bj.hideSheets();
      o.kind === 'people' ? __bj.hostOffer(id) : __bj.fenceOffer(o); }, id);
    if (await p.evaluate(() => document.getElementById('fenceSheet').hidden)) await p.waitForSelector('#fenceSheet:not([hidden])', { timeout: 3000 }).catch(() => {});   // the first waits for the last hand's table to clear (2026-12-14)
    const seen = await p.evaluate(() => document.getElementById('fenceSheet').hidden ? null : document.getElementById('fenceText').innerText), t = seen && !/you win the game/.test(seen) && await p.evaluate(id => { const o = __bj.OFFERS.find(x => x.id === id); if (!__bj.LEVELS[o.rank + 1]) return ''; const P = o.kind === 'people', rr = P ? __bj.rankRange(__bj.PEOPLE[id].prestige, __bj.prestige()) : __bj.rankRange(o.price, __bj.prestige(), o); return __bj.rangeWords(rr, P, __bj.prestige(), P ? 0 : o.price); }, id);
    if (!seen || /\bpts\b|Counts toward|Makes you a|closer to your next (?:rank|prestige level)/.test(seen)) bad.push(id + ' card');   // the card never says what it does for your prestige (2026-12-22)
    const gap = await p.evaluate(id => { const o = __bj.OFFERS.find(x => x.id === id), L = __bj.LEVELS; return L[o.rank + 1] ? L[o.rank + 1].at - L[o.rank].at : 1; }, id);
    // the card says points since 2026-12-19; read back as the share of the way the rule is set in (whole percents, as the bar showed them)
    const mp = t && t.match(/^([\d,]+)(?: to ([\d,]+))? prestige/), pc = v => v == null ? v : String(Math.floor(100 * +v.replace(/,/g, '') / gap)), m = mp && [mp[0], pc(mp[1]), pc(mp[2])], top = seen && !mp;   // the offer card's short line (2026-12-11)   // a Super Whale treasure names the set and the win instead (Mike, 2026-12-08)
    out['range_' + id] = m ? m[0] : top ? 'rank up / top' : t;
    const used = await p.evaluate(id => { const o = __bj.OFFERS.find(x => x.id === id); return o.kind === 'treat' || !!o.tip || (o.kind === 'save' && !o.keep); }, id), spendTop = await p.evaluate(id => { const o = __bj.OFFERS.find(x => x.id === id), L = __bj.LEVELS; return L[o.rank + 1] ? Math.ceil(100 * 2 * Math.max(0.2, 4.5 * [0.21, 0.28, 0.19, 0.22, 0.58, 1.25, 2.63, 6.58, 15.8][o.rank] || 0) * (o.price || 0) * (o.deal ? 2 : o.flop ? 1.6 : 1) / (L[o.rank + 1].at - L[o.rank].at)) : 0; }, id);   // no cap since 2026-12-18: up to double 20 cents per dollar   // used up: half, so 0.5% (shown as 0%) to 5% (2026-12-12)
    if (!(m ? +m[1] >= (used ? 0 : 1) && +(m[2] || m[1]) <= Math.max(used ? 12 : 10, spendTop) && +(m[2] || m[1]) > 0 : top)) bad.push(id);
  }
  check('everyOfferIn1To10_usedUpTo5', bad.length === 0, bad);
  // the boost follows the price (Mike, 2026-12-10: "Cheaper offers should have less boost"): at every rank, of all the offers
  // that can be on sale there, a dearer one never counts for less; among that rank's own offers, it counts for more. Offers
  // from lower ranks that cost under 0.1% of the gap all sit at the bottom, 1% to 4%
  const order = await p.evaluate(() => { const L = __bj.LEVELS, bad = []; __bj.S.gifted = 0; __bj.S.level = 0;   // the rank comes from each loop's own prestige
    for (let r = 0; r < L.length - 1; r++){
      const list = __bj.OFFERS.filter(o => !o.retired && o.kind !== 'credit' && o.kind !== 'people' && o.rank <= r).map(o => ({ id: o.id, rank: o.rank, price: o.price, vegas: o.vegas, rr: __bj.rankRange(o.price, L[r].at) })).sort((a, b) => a.price - b.price);
      for (let i = 1; i < list.length; i++){ const a = list[i - 1], b = list[i];
        const own = a.rank === r && b.rank === r && !(a.vegas && a.price > 800);   // a Guppy's Las Vegas offers go up to $3,000 (2026-12-23), past where this scale for things to keep tops out
        if (b.price > a.price && !(b.rr.base >= a.rr.base && b.rr.lo >= a.rr.lo && b.rr.hi >= a.rr.hi && (!own || (b.rr.base > a.rr.base && b.rr.hi > a.rr.hi)))) bad.push(L[r].name + ': ' + a.id + ' $' + a.price + ' vs ' + b.id + ' $' + b.price); } }
    return bad; });
  check('dearerGivesMore', order.length === 0, order);
  const over = await p.evaluate(() => { const L = __bj.LEVELS, bad = []; __bj.S.gifted = 0; __bj.S.level = 0;
    for (let r = 0; r < L.length - 1; r++){ const gap = L[r + 1].at - L[r].at;
      for (const o of __bj.OFFERS.filter(o => !o.retired && o.kind !== 'credit')){ const v = o.kind === 'people' ? ({ candy: 5000, crew: 25000 })[o.id] : o.price, rr = __bj.rankRange(v, L[r].at);
        if (rr.hi > gap * 0.1 + 1 || rr.lo < gap * 0.01 - 1) bad.push(L[r].name + ' ' + o.id + ' ' + rr.lo + '-' + rr.hi); } }
    return bad; });
  check('neverOver10OrUnder1', over.length === 0, over);
  // things used up give half (Mike, 2026-12-12: "Make permanent items give a bigger boost than treats", then "Half, and yes,
  // tips and deals count"): a treat, a tip and a deal that runs out each count exactly half what a thing to keep at the same
  // price counts, at every roll; a thing to keep and a home you keep are unchanged
  const half = await p.evaluate(() => { const O = __bj.OFFERS, res = {}, S = __bj.S;
    const pick = { treat: O.find(o => o.kind === 'treat' && !o.retired && !o.tip), tip: O.find(o => o.tip), deal: O.find(o => o.kind === 'save' && !o.keep && !o.retired), home: O.find(o => o.kind === 'save' && o.keep && !o.retired), thing: O.find(o => o.kind === 'rank' && !o.retired && !o.excl && !o.tip) };
    for (const [k, o] of Object.entries(pick)){
      const keep = Object.assign({}, o, { kind: 'rank', keep: undefined, tip: undefined }), r = [];
      for (const u of [0, 0.3, 2 / 3, 0.9, 1]){ __bj.RANK_LUCK.roll = () => u;
        // bought for real: what it adds to your prestige, against the same price bought as a thing to keep
        const buy = x => { S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.people = {}; S.deals = {}; S.tipped = {}; S.bankroll = 1e9; S.presHigh = 0, S.playPres = 0; S.level = 0; S.gifted = 0; __bj.hideSheets(); __bj.fenceBuy(x); __bj.hideSheets();
          return Math.round(((S.usedPaid || 0) + (S.rankBonus || 0) + S.stash.reduce((a, y) => a + y.paid + (y.bonus || 0), 0)) * 100) / 100; };
        const rrU = __bj.rankRange(o.price, 0, o), rrK = __bj.rankRange(o.price, 0, keep);
        r.push({ u, got: buy(o), keepGot: buy(keep), roll: __bj.rollRank(rrU), keepRoll: __bj.rollRank(rrK), rr: rrU, rrK }); }
      res[k] = { id: o.id, price: o.price, r }; }
    return res; });
  for (const k of ['treat', 'tip', 'deal']) check('half_' + k, half[k].r.every(x => !x.rr.full ? Math.abs(x.rr.base - Math.max(half[k].price * 0.945, 10)) < 0.01   /* even per dollar at Guppy, 1% minimum (2026-12-26) */ : x.roll * 2 === x.keepRoll && x.rr.base * 2 === x.rrK.base && x.rr.lo * 2 === x.rrK.lo && x.rr.hi * 2 === x.rrK.hi && Math.abs(x.got * 2 - x.keepGot) <= 0.02), half[k]);
  for (const k of ['home', 'thing']) check('full_' + k, half[k].r.every(x => x.got === x.keepGot && x.roll === x.keepRoll && x.rr.hi === x.rrK.hi && !x.rr.full), half[k]);
  // a $73 treat at Guppy: 72 points, rolled half to double, so 36 to 144 (4.5 times, 2026-12-25; it was half of a thing to keep, and those are no longer sold)
  await reset(0, 2 / 3);
  const cards = await p.evaluate(() => { const O = __bj.OFFERS, t = O.find(o => o.id === 'v07');   // $73, as the dearest Guppy show was
    const read = o => __bj.rangeWords(__bj.rankRange(o.price, __bj.prestige(), o), false, __bj.prestige(), o.price);
    return { id: t.id, price: t.price, treat: read(t), keep: read(Object.assign({}, t, { kind: 'rank' })) }; });
  const nums = t => (t.match(/^([\d,]+)(?: to ([\d,]+))? prestige/) || []).slice(1).map(v => Math.floor(+v.replace(/,/g, '') / 10));   // points, as whole percents of Guppy's 1,000
  const [ta, tb] = nums(cards.treat), [ka, kb] = nums(cards.keep);
  check('cardTreatRange', ta === 4 && tb === 13, [cards, ta, tb, ka, kb]);
  // nothing over 10%, and nothing used up over 5%, at any rank, for any offer on sale
  const caps = await p.evaluate(() => { const L = __bj.LEVELS, bad = []; __bj.S.gifted = 0; __bj.S.level = 0;
    for (let r = 0; r < L.length - 1; r++){ const gap = L[r + 1].at - L[r].at;
      for (const o of __bj.OFFERS.filter(o => !o.retired && o.kind !== 'credit' && o.kind !== 'people')){
        const rr = __bj.rankRange(o.price, L[r].at, o), top = o.kind === 'treat' || o.tip || (o.kind === 'save' && !o.keep) ? 0.05 : 0.1, per = top === 0.05 ? 11.25 * [1, 1, 1, 1, 1, 1, 2.104, 5.264, 12.64][r] : 1.5;   // past Super Whale the rate per dollar grows with the gap, so the share of the way stays Whale's (2026-12-28)
        __bj.RANK_LUCK.roll = () => 1; const most = __bj.rollRank(rr);
        const cap = Math.max(gap * top, per * o.price * (o.deal ? 2 : o.flop ? 1.6 : 1), gap * __bj.LOT[r] * 2.5) + 1;   // used-up offers count up to $3.375 per dollar at Whale, doubled (2026-12-25)   // no cap since 2026-12-18: double 20 cents per dollar at most
        if (rr.hi > cap || most > cap) bad.push(L[r].name + ' ' + o.id + ' ' + rr.hi + ' of ' + gap); } }
    return bad; });
  check('usedUpNeverOver5_keepNeverOver10', caps.length === 0, caps);
  out.errors = errors; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/rr-page.html');
  process.exit(fails.length || errors.length ? 1 : 0);
})();
