// How often the dealer talks, how soon he repeats himself, and whether what he says is true (Mike, 2026-12-23: "it feels like the
// same comments are appearing", "How about he doesn't comment on ordinary hands?", "We don't want to re-use memorable lines too
// often. Using basic lines is okay"). Plays thousands of hands through the game's own remarks (talk-rate.js) and checks:
// about 20 remarks per 100 hands at Sometimes, roughly two in three of them very short; no longer line back within 1,000 hands and no
// very short one within 8 others, at every rank; Rarely and Sometimes silent on ordinary hands; each level talks more than the one before and
// Off never; small talk no more often than before; every line about a card, a total or good play true of the hand it is said on, checked
// here from the cards alone; a rank change or a game saved before this doesn't start a list over or break. Usage: node tools/talk-rate-test.js
const rate = require('./talk-rate');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
const W = ['','','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty','twenty-one','twenty-two','twenty-three','twenty-four','twenty-five','twenty-six','twenty-seven','twenty-eight','twenty-nine','thirty','thirty-one'];
const CARD = ['ace','two','three','four','five','six','seven','eight','nine','ten','jack','queen','king'];
const total = cs => { let t = 0, a = 0; cs.forEach(c => { t += Math.min(c + 1, 10); if (c === 0) a = 1; }); return a && t <= 11 ? t + 10 : t; };
const soft = cs => cs.includes(0) && total(cs) !== cs.reduce((a, c) => a + Math.min(c + 1, 10), 0);
const ORDINARY = ['win', 'lose', 'push', 'bust', 'dealerBust', 'evenOut', 'betUp', 'betDown', 'minGrind', 'insOpen', 'insurance'];
// what each fact means, worked out again from the cards; h is any hand of the round it could be about
const T = h => total(h.c), D = x => total(x.dealer), cmp = (h, x) => ['win', 'lose'].includes(h.r) && T(h) <= 21 && D(x) <= 21;
const MEANS = {
  upace: (h, x) => x.dealer[0] === 0, upten: (h, x) => x.dealer[0] >= 9, weak: (h, x) => x.dealer[0] >= 1 && x.dealer[0] <= 5, right: (h, x) => x.right,
  held: cmp, by1: (h, x) => cmp(h, x) && Math.abs(T(h) - D(x)) === 1, level: (h, x) => h.r === 'push' && T(h) === D(x),
  p17: h => T(h) === 17, p18: h => T(h) === 18, p19: h => T(h) === 19, p20: h => T(h) === 20, p21: h => T(h) === 21,
  d20: (h, x) => D(x) === 20, d21: (h, x) => D(x) === 21, d22: (h, x) => D(x) === 22, over: (h, x) => D(x) > 21, b22: h => T(h) === 22, far: h => T(h) >= 25,
  c5: h => h.c.length === 5, c6: h => h.c.length === 6, won: h => ['win', 'charlie', 'bj'].includes(h.r), lost: h => h.r === 'lose', tied: h => h.r === 'push',
  db: (h, x) => h.r === 'win' && D(x) > 21, stiff: (h, x) => h.r === 'win' && T(h) <= 16 && D(x) > 21, tenhit: h => h.c.length > 2 && h.c[h.c.length - 1] >= 9, small: h => { const c = h.c[h.c.length - 1]; return c >= 1 && c <= 5; },
  hit: h => h.c.length > 2, dcard: (h, x) => x.dealer.length > 2, dmany: (h, x) => x.dealer.length >= 4, dpat: (h, x) => x.dealer.length === 2, pdrew: h => h.c.length >= 4,
  bj: h => h.r === 'bj', dbj: (h, x) => x.dealer.length === 2 && D(x) === 21, bust: h => T(h) > 21, tenbj: h => h.c.includes(0) && h.c.includes(9), face: h => h.c.includes(0) && h.c.some(c => c > 9),
  split: (h, x) => x.hands.length > 1, both: (h, x) => x.hands.length === 2 && (x.hands.every(y => ['win', 'charlie'].includes(y.r)) || x.hands.every(y => ['lose', 'bust'].includes(y.r))),
  s12: h => total(h.c.slice(0, 2)) === 12, s15: h => total(h.c.slice(0, 2)) === 15, s16: (h, x) => { const t = total(h.c.slice(0, 2)); return x.key === 'surrenderWin' ? t <= 16 : t === 16; }, dstiff16: (h, x) => total(x.dealer.slice(0, 2)) === 16,
  pair: h => h.c.length === 2 && h.c[0] === h.c[1], paces: h => h.c[0] === 0 && h.c[1] === 0, peights: h => h.c[0] === 7 && h.c[1] === 7, youhard: h => !soft(h.c), youhits: h => !soft(h.c), hits: () => true, dbls: () => true, bj32: () => true, peek: () => true, again: () => true,
};
const FILL = { you: (h) => W[T(h)], me: (h, x) => W[D(x)], over: (h, x) => W[D(x)], cards: h => W[h.c.length], cardsme: (h, x) => W[x.dealer.length], card: (h, x) => CARD[x.dealer[x.dealer.length - 1]],
  hit: h => CARD[h.c[h.c.length - 1]], show: (h, x) => CARD[x.dealer[0]], face: h => CARD[Math.max(...h.c)], pair: h => CARD[h.c[0]].replace(/x$/, 'xe') + 's' };
const an = w => (/^[ae]/.test(w) ? 'an ' : 'a ') + w; FILL.acard = (h, x) => an(FILL.card(h, x)); FILL.ahit = (h, x) => an(FILL.hit(h, x)); FILL.ashow = (h, x) => an(FILL.show(h, x)); FILL.aface = (h, x) => an(FILL.face(h, x));
// what each moment itself claims
const won = h => ['win', 'charlie', 'bj'].includes(h.r), lost = h => ['lose', 'bust'].includes(h.r), any = f => x => x.hands.some(f);
const MOMENT = { bj: any(h => h.r === 'bj'), dblWin: any(h => h.d && h.r === 'win'), dblLose: any(h => h.d && lost(h)), badBeat: x => x.net < 0 && x.dealer.length > 2 && D(x) <= 21 && any(h => h.r === 'lose' && T(h) >= 18)(x),
  dealerComeback: x => x.net < 0 && x.dealer.length >= 4 && D(x) <= 21, playerComeback: x => x.net > 0 && any(h => won(h) && h.c.length >= 4)(x), both21: x => x.hands[0].r === 'push' && T(x.hands[0]) === 21 && D(x) === 21,
  dealerBustBig: x => x.net > 0 && D(x) > 21 && (x.dealer[0] === 0 || x.dealer[0] >= 9), dealerBust: x => x.net > 0 && D(x) > 21, dealerBJ: x => x.net < 0 && x.dealer.length === 2 && D(x) === 21,
  bigWin: x => x.net > 0, win: x => x.net > 0, bigSwingWin: x => x.net > 0, recordWin: x => x.net > 0, winStreak: x => x.net > 0, bigLose: x => x.net < 0, lose: x => x.net < 0, bigSwingLose: x => x.net < 0, loseStreak: x => x.net < 0,
  bust: x => x.hands.every(h => T(h) > 21), push: x => x.net === 0 && x.hands[0].r === 'push', surrender: any(h => h.r === 'sur'), surrenderWin: any(h => h.r === 'sur'), charlie: any(h => h.c.length >= 5 && T(h) <= 21) };
(async () => {
  const ranks = [0, 1, 2, 3, 4, 5, 6], pages = await Promise.all([0, 1, 2].map(() => rate())), t = pages[0], { lines, needs, basic, set } = await t.p.evaluate(() => __lists());
  // every rank at Sometimes, 3,000 hands each, as a player who changes bets now and then
  const N = 3000, logs = await Promise.all(pages.map(async (g, i) => { const o = []; for (const r of ranks.filter(r => r % 3 === i)) o.push([r, await g.sim(r, N, 2, 400 + r)]); return o; })).then(x => x.flat().sort((a, b) => a[0] - b[0]));
  const sums = logs.map(([r, l]) => ({ rank: r, ...rate.sum(l, N) }));
  check('aboutTwentyPer100', sums.every(s => s.all.per100 >= 16 && s.all.per100 <= 25), sums.map(s => s.all.per100));
  check('twoInThreeShort', sums.every(s => { const x = s.short.per100 / s.all.per100; return x >= 0.55 && x <= 0.75; }), sums.map(s => Math.round(100 * s.short.per100 / s.all.per100) + '%'));
  check('noLongLineBackWithin1000', sums.every(s => s.long.closest === 'none' || s.long.closest > 1000), sums.map(s => s.long.closest));
  check('shortOnesSpaced', logs.every(([, l]) => { const s = l.filter(x => x.short).map(x => x.t); return s.every((x, i) => !s.slice(Math.max(0, i - set.basicGap), i).includes(x)); }), sums.map(s => s.short.closest));
  check('silentOnOrdinaryHands', logs.every(([, l]) => !l.some(x => ORDINARY.includes(x.key))), [...new Set(logs.flatMap(([, l]) => l.map(x => x.key)).filter(k => ORDINARY.includes(k)))]);
  // the levels, flat bets and changing ones; small talk measured on the game before this change: 0.21 to 0.39 per 100 at Rarely and Sometimes, 2.2 and up above
  const level = await Promise.all([0, 1, 2, 3, 4].map(async l => { const g = pages[l % 3], a = await g.sim(3, 4000, l, 70 + l), b = await g.sim(3, 4000, l, 80 + l, true), all = a.concat(b);
    return { per100: all.length / 80, small: all.filter(x => ['vegas', 'life', 'lifeBelow', ''].includes(x.key)).length / 80, ordinary: all.some(x => ORDINARY.includes(x.key)), hands: new Set(a.map(x => x.hand)).size, log: a }; }));
  check('eachLevelTalksMore', level[0].per100 === 0 && level.every((x, i) => !i || x.per100 > level[i - 1].per100 * 1.2), level.map(x => +x.per100.toFixed(1)));
  check('ordinaryOnlyFromOften', !level[1].ordinary && !level[2].ordinary && level[3].ordinary && level[4].ordinary, level.map(x => x.ordinary));
  check('everyHandSpeaks', level[4].hands >= 3780, level[4].hands);   // the rest are the shuffles, which have their own call, and surrenders, which get no word (2026-12-27)
  check('smallTalkNoMoreThanBefore', level.every((x, i) => x.small <= [0, 0.25, 0.25, 2, 2][i]), level.map(x => +x.small.toFixed(2)));
  // is it true? every remark of these games, and of two more at Every hand
  const said = [...logs.flatMap(([, l]) => l), ...level[4].log, ...await pages[1].sim(0, 5000, 4, 91), ...await pages[2].sim(6, 5000, 4, 92)], wrong = [], seen = new Set(), missing = new Set(Object.values(needs).flat().filter(f => !MEANS[f]));
  const shaped = {}; for (const k in lines) if (lines[k].length === 1) shaped[k] = lines[k][0].map(l => ({ l, names: (l.match(/\{\w+\}/g) || []).map(b => b.slice(1, -1)), re: new RegExp('^' + l.split(/\{\w+\}/).map(s => s.replace(/shoe\b/g, '§').replace(/[^\w\s§]/g, c => '\\' + c).replace(/§/g, '(?:shoe|deck|cards)')).join('(.+?)') + '$', 'i') }));
  const PLAY = ['split', 'splitTens', 'timid', 'reckless', 'insurance', 'insWin', 'surrender', 'surrenderWin', 'rightRun'];   // never said (Mike, 2026-12-27: "after they play, don't comment")
  const lineTag = (x, f) => !x.short && !!shaped[x.key] && shaped[x.key].some(s => s.re.test(x.t)) && shaped[x.key].filter(s => s.re.test(x.t)).every(s => (needs[x.key + '|' + s.l] || []).includes(f));
  const right = new Set(lines.simpleRight[0].map(x => x.toLowerCase()));
  for (const x of said){
    if (PLAY.includes(x.key) || lineTag(x, 'right')) wrong.push('a word on your play: ' + x.t);
    if (x.phase === 'done' && MOMENT[x.key] && !MOMENT[x.key](x)) wrong.push(x.key + ' at the wrong moment: ' + x.t);
    if (x.short){ if (right.has(x.t.toLowerCase())) wrong.push('praise for your play: ' + x.t); continue; }
    if (!shaped[x.key] || !x.hands.length) continue;
    const m = shaped[x.key].filter(s => s.re.test(x.t)); if (!m.length){ if (!['checksPlay', 'colorPlay', 'insOpen'].includes(x.key)) wrong.push('not a line of ' + x.key + ': ' + x.t); continue; }
    const ok = m.some(s => { const f = needs[x.key + '|' + s.l] || [], v = x.t.match(s.re).slice(1); f.forEach(y => seen.add(y));
      return x.hands.some(h => f.every(y => (y === 'right' && x.phase !== 'done') || MEANS[y](h, x)) && s.names.every((n, i) => !FILL[n] || FILL[n](h, x) === v[i].toLowerCase())); });
    if (!ok) wrong.push(x.key + ': ' + x.t + ' ' + JSON.stringify([x.hands, x.dealer]));
  }
  // 44 of the 52 kinds of fact can still come up now that nothing is said about your play (2026-12-27); the bar was 36 of 52
  check('everyLineTrue', !wrong.length && !missing.size && seen.size > 30, { remarks: said.length, factsMet: seen.size, unknownFacts: [...missing], wrong: wrong.slice(0, 8) });
  // every total a hand can end on is said in words: 30, a ten on 20, came out as "30" (2026-12-29)
  const words = await t.p.evaluate(() => Array.from({ length: 29 }, (_, i) => __num(i + 2))); check('totalsInWords', words.every((w, i) => w === W[i + 2]), words.filter((w, i) => w !== W[i + 2]));
  // a shop suggestion waits 1,000 hands too, even at a rank with only one, asked for on every one of 2,500 hands
  const ups = await t.p.evaluate(rs => rs.map(r => __upsell(r, 2500)), ranks), soon = ups.flatMap((l, r) => { const last = {}; return l.filter(([i, x]) => { const b = last[x] != null && i - last[x] <= 1000; last[x] = i; return b; }).map(x => [r, ...x]); });
  check('suggestionsSpaced', ups.every(l => l.length) && !soon.length, soon.slice(0, 5));
  // no remark in two moments' lists, or it could come back early (the bet's own size, up or down, aside)
  const homes = {}; for (const k in shaped) if (!/^(simple|buy|betDown)/.test(k)) lines[k][0].forEach(l => (homes[l] = homes[l] || []).push(k));
  check('noLineInTwoLists', !Object.values(homes).some(k => k.length > 1), Object.entries(homes).filter(x => x[1].length > 1));
  // one list for every rank where the remark is about a hand, a move or a bet, and each has short ones to match
  const perRank = Object.keys(basic).concat('insWin', 'charlie', 'rightRun', 'surrenderWin', 'counting').filter(k => lines[k].length !== 1);
  check('oneListForAllRanks', !perRank.length, perRank);
  // nobody else in the room, no mean words, no pet names, never he or she, nothing said twice in a list
  const hand = Object.keys(shaped).filter(k => !['shuffle', 'checksPlay', 'colorPlay', 'change', 'insOpen'].includes(k)).flatMap(k => lines[k][0].map(l => [k, l]));
  const room = hand.filter(([, l]) => /\b(rail|cocktail|tourists?|couple behind|next table|player (next to|beside|at)|beside you|clap\w*|applau\w*|cheer\w*|floor (manager|supervisor)|shift manager|whole (room|table|pit)|crowd)\b/i.test(l));
  check('bystandersRare', room.length <= hand.length * 0.01, room.length + ' of ' + hand.length);
  const every = Object.entries(lines).flatMap(([k, rs]) => rs.flatMap(r => r.map(l => [k, l]))), bad = every.filter(([k, l]) => !/^look/.test(k) && /\bnoted\b|\b(he|she|him|her|his|hers|boss|champ|genius|baby|vig|dumb\w*|idiot|loser|coward)\b/i.test(l));
  check('neverMeanNorHeShe', !bad.length, bad.slice(0, 8));
  const twice = Object.entries(lines).filter(([k, rs]) => rs.some(r => new Set(r).size !== r.length)).map(x => x[0]); check('noLineTwiceInAList', !twice.length, twice);
  // a game saved before this change loads, and a new prestige level carries on where the list was
  const old = await t.p.evaluate(() => { __talk({ streak: 2, quiet: 1, minRun: 0, maxWin: 50, bag: { bigWin0: [1, 2], win3: [] }, last: { bigWin0: 4 } }); const x = __pick('bigWin', {}); return { x, m: __talk() }; });
  check('oldSaveLoads', !!old.x && !old.m.bag && !old.m.last && old.m.maxWin === 50 && old.m.streak === 2 && old.m.said.bigWin.length === 3, old);
  const torn = await t.p.evaluate(() => { __talk({ streak: 0, quiet: 0, minRun: 0, said: { bigWin: 5, win: null }, lately: 'x', shorts: {} }); return [__pick('bigWin', {}), __pick('win', {})]; });
  check('damagedSaveLoads', torn.every(Boolean), torn);
  const errors = pages.flatMap(g => g.errors); await Promise.all(pages.map(g => g.close()));
  console.log(JSON.stringify({ ...out, errors, fails }, null, 1)); process.exit(fails.length || errors.length ? 1 : 0);
})();
