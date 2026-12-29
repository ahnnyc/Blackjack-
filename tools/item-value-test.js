// Play raises your prestige about one rank per two hours (Mike, 2026-12-12: "Two hours", which replaced "Four hours"; it was "Make rank gain by play
// minimal"), and things you own change value with a reason (Mike, 2026-12-12: "Also owned stuff may rise or lower in value. Player should get
// notification if something has gained or lost in value. A reason should be given.").
// Checks: betting alone takes 300 hands a rank at the usual bet; every kept thing has rise and fall
// reasons; values never fall below a quarter of what you paid and don't drift; what a thing sells for and what an open
// marker lends follow its worth; rank doesn't move when a value does; values move at the end of a day with no message
// (Mike, 2026-12-12: "We turn off the updates in item purchase values. Keep the values either going up or going down that the
// player can see when they go to their items list, but don't show updates in real time."); Your stuff shows the worth,
// Up ▲ / Down ▼ and the reason, at 16px or more with 4.5:1 contrast.
// Usage: node tools/item-value-test.js [shotsdir]
const fs = require('fs'), { chromium } = require('playwright'), shots = process.argv[2];
const src = fs.readFileSync(__dirname + '/game.html', 'utf8');
const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };

// 1. play alone (Mike, 2026-12-12: "Four hours" a rank for a player who never buys; this replaced "Make rank gain by play
// minimal", so the old checks that betting alone almost never reached Barracuda and PRESTIGE_PLAY <= 0.01 are gone). Each hand
// earns 1/300 of the gap ("Two hours", 2026-12-12; it was 1/600, "Four hours") to the next rank at the rank's usual bet (less below it), read from the game's own playEarn.
const grab = name => { const i = src.indexOf('const ' + name + ' = '); return src.slice(src.indexOf('=', i) + 1, src.indexOf('\n];', i) + 2); };
const LEVELS = eval(grab('LEVELS')), LIFE = eval(grab('LIFE'));
const PLAY_HANDS = JSON.parse(src.match(/const PLAY_HANDS = (\[[^\]]*\])/)[1]);   // hands per rank (2026-12-14: 1 hour to Minnow, then one hour more each rank)
// Since Mike's "Both, wrong moves earn nothing." (2026-12-12) a won round earns double and a round with a wrong move nothing,
// divided by PLAY_NORM so the game's assumed average player (PLAY_RIGHT_SHARE right, PLAY_WIN_SHARE won) still takes 300 hands.
const PE = src.slice(src.indexOf('const PLAY_RIGHT_SHARE'), src.indexOf(';\n', src.indexOf('const playEarn')) + 2);
const { playEarn, PLAY_NORM, RS, WS } = eval(PE + '({ playEarn, PLAY_NORM, RS: PLAY_RIGHT_SHARE, WS: PLAY_WIN_SHARE })');
const avgEarn = (bet, r) => RS * (WS * playEarn(bet, r, true, true) + (1 - WS) * playEarn(bet, r, false, true));
const handsTo = (r, bet) => { let p = LEVELS[r].at, n = 0; while (p < LEVELS[r + 1].at && n < 1e6){ p += avgEarn(bet, r); n++; } return n; };
{ const base = (LEVELS[2].at - LEVELS[1].at) / PLAY_HANDS[1], w = LIFE[1].level, near = (a, b) => Math.abs(a - b) < 1e-9 * b;
  check('normIs1.2155', Math.abs(PLAY_NORM - 1.2155) < 1e-9, PLAY_NORM);
  check('wonRightEarnsDouble', near(playEarn(w, 1, true, true), base * 2 / 1.2155), playEarn(w, 1, true, true));
  check('lostRightEarnsSingle', near(playEarn(w, 1, false, true), base / 1.2155), playEarn(w, 1, false, true));
  check('wrongMoveEarnsNothing', playEarn(w, 1, true, false) === 0 && playEarn(w, 1, false, false) === 0, 0); }
const pace = LEVELS.slice(0, -1).map((l, r) => handsTo(r, LIFE[r].level));
console.log('Hands per rank, never buying, at the usual bet: ' + pace.join(', ') + ' (' + pace.map(n => (n / 150).toFixed(1) + 'h').join(', ') + ' at 150 an hour)');
// 2026-12-16 (Mike: "tune this climbing so that it's the same pace with the collectibles game"): with no things to buy, play
// moves the rank faster, by what the collectibles used to add. Was [100, 300, 450, 600, 750, 900].
// The three levels past Super Whale (2026-12-28) take about 500, 600 and 700 hands at the table's minimum bet, twice the usual bet or more.
const WANT = [90, 275, 360, 425, 475, 600, 1120, 850, 1000];
{ const n = [[6, 50000], [7, 100000], [8, 250000]].map(([r, w]) => handsTo(r, w)); console.log('Hands past Super Whale at the minimum bet: ' + n.join(', ')); check('pastSuperWhalePace', n.every((x, i) => Math.abs(x - [501, 601, 707][i]) <= 2), n); }
check('playHandsQuickThenSlower', JSON.stringify(PLAY_HANDS) === JSON.stringify(WANT), PLAY_HANDS);
check('minnowIn90Hands', Math.abs(pace[0] - 90) <= 1, pace[0]);
check('eachRankAtItsPace', pace.every((n, i) => Math.abs(n - WANT[i]) <= 1), pace);
check('halfBetHalfPace', pace.every((n, r) => Math.abs(handsTo(r, LIFE[r].level / 2) - 2 * n) <= 2), LEVELS.slice(0, -1).map((l, r) => handsTo(r, LIFE[r].level / 2)));
// Bigger bets climb faster (Mike, 2026-12-27: "Yes, four times the bet climbs twice as fast"), with no upper limit.
check('fourTimesTheBetTwiceAsFast', LEVELS.slice(0, -1).every((l, r) => { const u = LIFE[r].level; return [1, 2, 10, 100].every(k => Math.abs(playEarn(u * k * 4, r, true, true) / playEarn(u * k, r, true, true) - 2) < 1e-9); }), 0);
check('everyBiggerBetEarnsMore', LEVELS.slice(0, -1).every((l, r) => { let last = 0; for (let w = 25; w <= 250000; w += 25){ const e = playEarn(w, r, true, true); if (e <= last) return false; last = e; } return true; }), 0);
console.log('Hands to Minnow at $25, $100, $250: ' + [25, 100, 250].map(w => handsTo(0, w)).join(', '));
check('topLevelEarnsNothing', playEarn(1e6, 9, true, true) === 0 && playEarn(1e6, 6, true, true) > 0, playEarn(1e6, 9, true, true));

// 2. in the game
const url = require('./page')('iv-page.html', { hook: 'VALUE_MOVE.on = true; window.__bj = { get S(){ return S; }, get history(){ return history; }, OFFERS, VALUE_NEWS, VALUE_MOVE, VALUE_LUCK, moveValues, worthOf, sellFor, keepsValue, collateral, prestige, rankNo, rankPct, render, hideSheets, openStuff, stayAfterHand, fenceSellOffer, fenceSell, isTip, applyMotion, handsThisGame, DAY };', rules: { warn: false, fence: false } });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' ')));
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets(); });

  const missing = await p.evaluate(() => __bj.OFFERS.filter(o => !__bj.isTip(o) && (o.kind === 'rank' || (o.kind === 'save' && o.keep)))
    .filter(o => { const n = __bj.VALUE_NEWS[o.id]; return !n || !(n.up && n.up.length >= 2) || !(n.down && n.down.length >= 2); }).map(o => o.id));
  check('everyKeptThingHasReasons', !missing.length, missing);
  const extra = await p.evaluate(() => Object.keys(__bj.VALUE_NEWS).filter(k => !__bj.OFFERS.some(o => o.id === k)));
  check('noReasonsForUnknownThings', !extra.length, extra);
  const notKept = await p.evaluate(() => __bj.OFFERS.filter(o => o.tip || o.kind === 'treat' || (o.kind === 'save' && !o.keep)).filter(o => __bj.keepsValue({ oid: o.id, paid: o.price || 1 })).map(o => o.id));
  check('treatsTipsDealsDontMove', !notKept.length, notKept);

  // a collection, mid-game: does the worth stay above a quarter of what was paid, and not drift, over 400 days?
  const walk = await p.evaluate(() => {
    const S = __bj.S, kept = __bj.OFFERS.filter(o => __bj.keepsValue({ oid: o.id, paid: o.price }));
    S.stash = kept.map((o, i) => ({ id: 'v' + i, oid: o.id, item: o.name, art: o.art, paid: o.price, t: Date.now(), game: S.session }));
    const p0 = __bj.prestige(), r0 = __bj.rankNo(), pc0 = __bj.rankPct();
    let below = 0, moves = 0, big = 0, days = 0, rankMoved = 0, noReason = 0; const logs = [];
    for (let d = 0; d < 400; d++){
      const m = __bj.moveValues(); moves += m.length; if (m.length) days++;
      m.forEach(x => { const r = Math.abs(Math.log(x.to / x.from)); if (r > Math.log(1.2) + 1e-9) big++; if (!x.why) noReason++; });
      if (__bj.prestige() !== p0 || __bj.rankNo() !== r0 || __bj.rankPct() !== pc0) rankMoved++;
      S.stash.forEach(x => { if (__bj.worthOf(x) < x.paid * 0.25 - 0.01) below++; });
      logs.push(...S.stash.map(x => Math.log(__bj.worthOf(x) / x.paid)));
    }
    const per = moves / (400 * S.stash.length), mean = S.stash.reduce((a, x) => a + Math.log(__bj.worthOf(x) / x.paid), 0) / S.stash.length;
    const median = logs.slice().sort((a, b) => a - b)[Math.floor(logs.length / 2)];
    return { n: S.stash.length, per, big: big / Math.max(1, moves), below, rankMoved, noReason, mean, median };
  });
  console.log('Over 400 days with ' + walk.n + ' things: each moves on ' + (walk.per * 100).toFixed(1) + '% of days; ' + (walk.big * 100).toFixed(0) + '% of moves are over 20%; median worth ' + (Math.exp(walk.median) * 100).toFixed(0) + '% of price');
  check('mostDaysNothing', walk.per > 0.05 && walk.per < 0.25, walk.per);
  check('rarelyBig', walk.big < 0.25, walk.big);
  check('floorQuarter', walk.below === 0, walk.below);
  check('noDrift', Math.abs(walk.median) < Math.log(1.25), Math.exp(walk.median));
  check('rankUnmoved', walk.rankMoved === 0, walk.rankMoved);
  check('everyMoveHasReason', walk.noReason === 0, walk.noReason);

  // the floor holds even when every move is down
  const floor = await p.evaluate(() => { const S = __bj.S, keep = __bj.VALUE_LUCK.roll; let i = 0; __bj.VALUE_LUCK.roll = () => [0, 0.5, 0.99, 0.9, 0][i++ % 5];
    for (let d = 0; d < 200; d++) __bj.moveValues(); __bj.VALUE_LUCK.roll = keep; return S.stash.filter(x => __bj.worthOf(x) < x.paid * 0.25 - 0.001 || __bj.worthOf(x) - x.paid * 0.25 > 1).length; });
  check('allDownStopsAtQuarter', floor === 0, floor);

  // selling follows the worth
  const sell = await p.evaluate(() => { const S = __bj.S, x = S.stash.find(y => y.oid === 'ring'); x.value = 12000; x.why = 'Diamond prices rose after a big mine closed';
    const a = __bj.sellFor(x); x.value = 3000; const c = __bj.sellFor(x); __bj.fenceSellOffer(x); const sheet = document.getElementById('fenceSheet').innerText; __bj.hideSheets(); return { a, c, sheet }; });
  check('sellsForHalfWorth', sell.a === 6000 && sell.c === 1500, sell);
  check('sellCardSaysWorth', /Sell for \$1,500/.test(sell.sheet) && /worth \$3,000 now \(Down ▼ 64% on what you paid\)/.test(sell.sheet), sell.sheet);
  const sold = await p.evaluate(() => { const S = __bj.S, x = S.stash.find(y => y.oid === 'ring'), b0 = S.bankroll, c0 = S.cash.length; __bj.fenceSell(x); return { got: S.bankroll - b0, gone: !S.stash.includes(x), cash: S.cash.slice(c0) }; });
  check('saleGivesHalfWorth', sold.cash.some(c => c.k === 'sell' && c.a === 1500) && sold.gone, sold);

  // an open marker lends half the worth
  const lend = await p.evaluate(() => { const S = __bj.S; S.stash = [{ id: 'c1', oid: 'cstrat', item: 'a 1957 Fender Stratocaster', paid: 69850, t: Date.now() }];
    const a = __bj.collateral(); S.stash[0].value = 100000; const c = __bj.collateral(); return { a, c }; });
  check('markerFollowsWorth', lend.a === 34925 && lend.c === 50000, lend);

  // the end of a day moves values silently, and Your stuff shows them, on a phone
  await p.evaluate(() => { const S = __bj.S, O = id => __bj.OFFERS.find(o => o.id === id);
    S.stash = ['ring', 'suit', 'bpoker'].map((id, i) => ({ id: 'm' + i, oid: id, item: O(id).name, art: O(id).art, paid: O(id).price, t: Date.now() - i * 1000, game: S.session, hand: 12 + i }));
    S.bankroll = 20000; __bj.render(); });
  // reach the end of a day the real way: 75 hands this game, then the after-hand check
  const msg = await p.evaluate(async () => {
    const S = __bj.S, h = __bj.history; while (__bj.handsThisGame() < __bj.DAY) h.push({ s: S.session, t: Date.now(), w: 25, n: 0, b: S.bankroll, h: [], d: [] });
    S.staySeen = __bj.DAY - 1; let i = 0; const keep = __bj.VALUE_LUCK.roll;
    // ring up 15%, scarf down 10%, poker set doesn't move
    const seq = [0, 0.5, (0.15 - 0.05) / 0.15, 0.2, 0,   0, 0.5, (0.1 - 0.05) / 0.15, 0.8, 0,   0.9];
    __bj.VALUE_LUCK.roll = () => seq[i++] ?? 0.99;
    __bj.stayAfterHand(); __bj.VALUE_LUCK.roll = keep;
    // watch every message that comes up between hands, answering each, for anything about value
    const seen = [], sh = document.getElementById('fenceSheet');
    for (let k = 0; k < 10; k++){ await new Promise(r => setTimeout(r, 700));
      if (!sh.hidden){ seen.push(document.getElementById('fenceH').textContent + ' | ' + document.getElementById('fenceText').innerText.replace(/\s+/g, ' ')); __bj.hideSheets(); } }
    const w = id => __bj.worthOf(S.stash.find(x => x.oid === id));
    return { seen, ring: w('ring'), suit: w('suit'), poker: w('bpoker') };
  });
  // other end-of-day messages (the room, a new prestige level) still come; none may be about value
  console.log('Messages after the day ended: ' + (msg.seen.length ? msg.seen.join(' || ') : 'none'));
  check('valuesMoveAtDayEnd', msg.ring === 9486 && msg.suit === 460 && msg.poker === 2500, msg);
  check('noValueMessage', !msg.seen.some(t => /in value|changed value|Up ▲|Down ▼|now worth/i.test(t)), msg.seen);
  check('noValueRowsOnPage', await p.evaluate(() => !document.querySelector('.vrow')), 0);
  const look = async oid => { await p.evaluate(id => __bj.openStuff(__bj.S.stash.find(x => x.oid === id), true), oid); await p.waitForTimeout(500);
    return p.evaluate(() => {
      const lum = c => { const m = c.match(/[\d.]+/g).map(Number).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
      const bgOf = el => { for (let e = el; e; e = e.parentElement){ const c = getComputedStyle(e).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c) && !/,\s*0\.\d+\)$/.test(c)) return c; } return 'rgb(0,0,0)'; };
      const card = document.getElementById('stuffCard');
      const els = [...card.querySelectorAll('*')].filter(e => /Worth|Up ▲|Down ▼/.test(e.textContent) && ![...e.children].some(c => /Worth/.test(c.textContent)) || e.nextElementSibling && /Worth/.test(e.textContent));
      const why = [...card.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.length > 20 && !/Worth|Paid|Sell/.test(e.textContent));
      const all = els.concat(why);
      return { text: card.innerText.replace(/\s+/g, ' '), sell: document.getElementById('stuffSell').textContent,
        small: all.filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.textContent + ' ' + getComputedStyle(e).fontSize),
        contrast: Math.min(...all.map(e => { const a = lum(getComputedStyle(e).color), b2 = lum(bgOf(e)); return (Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05); })) }; }); };
  const card = await look('ring');
  console.log('Your stuff: ' + card.text + ' | ' + card.sell);
  check('stuffShowsWorthUp', /Paid \$8,249 Worth \$9,486 · Up ▲ 15%/.test(card.text) && /Diamond prices rose after a big mine closed/.test(card.text), card.text);
  check('stuffSellsAtWorth', card.sell === 'Sell for $4,743', card.sell);
  check('stuffText16px', !card.small.length, card.small);
  check('stuffContrast', card.contrast >= 4.5, card.contrast);
  if (shots){ const el = await p.$('#stuffGt'); if (el) await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await p.screenshot({ path: shots + '/your-stuff.png' }); }
  const down = await look('suit');
  console.log('Your stuff: ' + down.text);
  check('stuffShowsWorthDown', /Paid \$506 Worth \$460 · Down ▼ 9%/.test(down.text) && /A big estate sale put dozens of vintage scarves on the market/.test(down.text), down.text);
  await p.evaluate(() => __bj.hideSheets());
  // an old save's thing with no worth yet: worth what was paid, no Up/Down
  const old = await p.evaluate(() => { const x = __bj.S.stash.find(y => y.oid === 'bpoker'); return { w: __bj.worthOf(x), v: x.value }; });
  check('oldSaveWorthPaid', old.w === 2500 && old.v === undefined, old);
  check('noErrors', !errs.length, errs);
  await b.close();
  if (!process.env.KEEP) try { fs.unlinkSync(__dirname + '/iv-page.html'); } catch (e) {}
  console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
