// A small crowd cheers when you win a long shot and says "aww" when you lose to one (0.15 or less), when a blackjack wins,
// when a round wins three times your usual bet or more (a big loss alone gets nothing), or when
// your four or more cards win, lose or bust (Mike, 2026-12-27; five before), or the dealer draws five or more to beat you, whatever you had.
// Also (2026-12-29) when your double got a poor card (17 or less) and the dealer drew out of a hard 12 to 16 to beat it.
// Plays real hands from a set shoe: each of those makes its one sound, just after the bell or the thump; everything likelier makes
// none; both recordings load, last 2 seconds at most and stay well under the bell and the thump; with Sounds off nothing plays.
// Usage: node tools/crowd-test.js
const { chromium } = require('playwright');
const url = require('./page')('crowd-page.html', { hook: 'window.__bj = { get S(){ return S; }, get R(){ return R; }, set R(v){ R = v; }, Sound, render, hideSheets, crowdMood, dealerEnds };', rules: { fence: false, warn: false, dealerTalk: false }, autoClose: true });
// cards: 0 ace, 1 to 8 are 2 to 9, 9 ten. Dealt you, dealer (face up), you, dealer; then as drawn
const PLAYS = [
  ['12, 15, 18 beats a 10', [9, 9, 1, 6, 2, 2], 'HHS', 'cheer'], ['12 to 17 in four hits beats a 10', [9, 9, 1, 5, 0, 0, 1, 0, 9], 'HHHHS', 'cheer'], ['14, 16, 18 beats a 10', [9, 9, 3, 6, 1, 1], 'HHS', 'cheer'],
  ['five cards win', [1, 9, 2, 6, 3, 4, 5], 'HHHS', 'cheer'], ['five cards still beaten', [1, 9, 2, 9, 3, 4, 3], 'HHHS', 'aww'], ['five cards bust', [1, 9, 2, 6, 3, 4, 9], 'HHH', 'aww'], ['five cards push', [1, 9, 2, 9, 3, 4, 5], 'HHHS', ''], ['four cards beaten', [1, 9, 2, 9, 3, 8], 'HHS', 'aww'], ['four cards win', [1, 9, 2, 6, 3, 8], 'HHS', 'cheer'], ['four cards bust', [1, 9, 2, 6, 8, 9], 'HH', 'aww'], ['four cards push', [1, 9, 2, 7, 3, 8], 'HHS', ''], ['three cards beaten', [1, 9, 6, 9, 8], 'HS', ''], ['18 loses to four cards', [9, 3, 7, 1, 4, 9], 'S', ''], ['17 loses to five cards', [9, 1, 6, 2, 3, 3, 5], 'S', 'aww'], ['13 loses to five cards', [9, 1, 2, 2, 3, 3, 5], 'S', 'aww'], ['17 beats five cards bust', [9, 1, 6, 2, 3, 3, 9], 'S', ''],
  ['20 loses to a 9', [9, 8, 9, 1, 9], 'S', 'aww'], ['20 loses to a 10', [9, 9, 9, 5, 4], 'S', 'aww'], ['20 loses to a dealer blackjack', [9, 9, 9, 0], '', ''],
  ['hit 16 and win', [9, 9, 5, 6, 3], 'HS', ''], ['13 wins as a dealer 10 busts', [9, 9, 2, 5, 9], 'S', ''], ['hit 16 and bust', [9, 9, 5, 6, 9], 'H', ''], ['18 loses to five cards', [9, 1, 7, 2, 3, 3, 5], 'S', 'aww'],
  ['plain win', [9, 9, 8, 7], 'S', ''], ['plain loss', [9, 9, 6, 8], 'S', ''], ['20 pushes', [9, 9, 9, 9], 'S', ''], ['blackjack', [0, 6, 9, 9], '', 'cheer'], ['blackjack pushes', [0, 9, 9, 0], '', ''],
  ['20 loses to a 4', [9, 3, 9, 9, 6], 'S', 'aww'], ['four times the usual bet wins', [9, 9, 8, 7], 'S', 'cheer', 100], ['four times the usual bet loses', [9, 9, 6, 8], 'S', '', 100],
  ['twice the usual bet wins', [9, 9, 8, 7], 'S', '', 50], ['a double wins twice the usual bet', [5, 5, 4, 9, 9, 9], 'D', ''], ['a double on twice the usual bet wins', [5, 5, 4, 9, 9, 9], 'D', 'cheer', 50],
  ['a double on 13 loses to a dealer 16 that draws 21', [5, 5, 4, 9, 1, 4], 'D', 'aww'], ['a double on 17 loses to a dealer 16 that draws 21', [5, 5, 4, 9, 5, 4], 'D', 'aww'], ['a double on 13 loses to a dealer who passes through 13', [5, 5, 4, 3, 1, 2, 6], 'D', 'aww'],
  ['a double on 18 loses the same way', [5, 5, 4, 9, 6, 4], 'D', ''], ['a double on 13 loses to a dealt 19', [5, 9, 4, 8, 1], 'D', ''], ['a double on 13 loses to a dealer 11 that draws a ten', [5, 5, 4, 4, 1, 9], 'D', ''],
  ['a double on 13 wins as the dealer busts', [5, 5, 4, 9, 1, 9], 'D', ''], ['a double on 17 pushes', [5, 5, 4, 9, 5, 0], 'D', ''], ['13 without a double loses to a dealer 16 that draws 21', [9, 5, 2, 9, 4], 'S', ''],
];
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), fails = [], errs = [];
  const open = async () => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
    await p.route(/fonts/, r => r.abort()); p.on('pageerror', e => errs.push(e.message)); await p.goto(url); await p.waitForTimeout(1200);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.evaluate(() => { window.__soundLog = []; }); return p; };
  const one = async ([name, cards, acts, want, bet = 25], off) => {
    const p = await open();
    await p.evaluate(([cards, off, bet]) => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { sound: !off, dealerTalk: false, warn: false, warnHit: false, warnStand: false }); /* the dealer's advice would ask for a second tap */ __bj.Sound.level(); S.round = null; S.table = 0; S.settings.decks = 6; S.shoeDecks = 6; S.shoe = Array(50).fill(7).concat(cards, Array(262 - cards.length).fill(7)); S.pos = 50; S.bankroll = 5000; S.bet = bet; S.recent = Array(9).fill(25); __bj.render(); }, [cards, off, bet]);
    await p.waitForTimeout(300); await p.click('#actions .btn.primary');
    for (const a of acts){ await p.click(`#actions button:not([disabled]):text-is("${{ H: 'Hit', S: 'Stand', D: 'Double' }[a]}")`, { timeout: 15000 }); }
    await p.waitForFunction(() => __bj.R && __bj.R.phase === 'done' && !__bj.R.blank, null, { timeout: 12000 }).catch(async () => { fails.push(name + ' stuck'); console.log(name, await p.evaluate(() => JSON.stringify([__bj.R && __bj.R.phase, __bj.R && __bj.R.hands.map(h => h.cards.map(x => x.c)), [...document.querySelectorAll('button')].filter(x => x.offsetParent).map(x => x.textContent.slice(0, 20))]))); }); await p.waitForTimeout(700);
    const r = await p.evaluate(() => ({ n: { ...__bj.Sound.count }, log: __soundLog, out: __bj.R.hands.map(h => h.r + ' ' + h.cards.map(x => x.c)).join() + ' v ' + __bj.R.dealer.map(x => x.c) })); await p.context().close();
    const got = ['cheer', 'aww'].filter(k => r.n[k]).join(), log = r.log.filter(x => x.name === 'cheer' || x.name === 'aww');
    let bad = got !== want ? `wanted ${want || 'nothing'}, got ${got || 'nothing'}` : (r.n[want] || 1) !== 1 ? 'more than once' : log.length !== (want && !off ? 1 : 0) ? 'heard ' + log.length : '';
    if (!bad && want && !off){ const first = r.log.filter(x => (want === 'cheer' ? ['win', 'bj'] : ['lose']).includes(x.name))[0], gap = first && Math.round(log[0].at - first.at); if (!(gap > 100 && gap < 400)) bad = 'gap after the bell or thump ' + gap + 'ms'; }
    if (bad) fails.push(name); console.log((bad ? 'FAIL ' : 'PASS ') + name + (off ? ', sounds off' : '') + ' (' + r.out + ')' + (bad ? ': ' + bad : '')); };
  const q = PLAYS.map(x => [x, false]).concat([[PLAYS[1], true]]);
  await Promise.all([1, 2, 3, 4].map(async () => { while (q.length){ const [x, off] = q.shift(); await one(x, off); } }));
  const p = await open(); await p.keyboard.press('Shift'); await p.waitForTimeout(800);
  // the recordings, and split hands: one won and one lost gets neither
  const r = await p.evaluate(async () => { const B = __bj.Sound.buffers, level = {};
    for (const k of ['cheer', 'aww', 'win', 'lose', 'deal']){ const c = new OfflineAudioContext(1, 44100 * 2.4, 44100); __bj.Sound.sound(c, c.destination, k, 0.05); const d = (await c.startRendering()).getChannelData(0); let pk = 0, best = 0;
      for (const x of d) pk = Math.max(pk, Math.abs(x)); for (let i = 0; i + 8820 < d.length; i += 2205){ let e = 0; for (let j = 0; j < 8820; j++) e += d[i + j] ** 2; best = Math.max(best, e / 8820); } level[k] = [+pk.toFixed(2), +(10 * Math.log10(best)).toFixed(1)]; }
    const c = x => x.map(v => ({ c: v })); __bj.R = { hands: [{ cards: c([7, 9, 1]) }, { cards: c([7, 5, 9]) }], dealer: c([9, 8]) };
    return { secs: ['cheer', 'aww'].map(k => B[k] && B[k][0] && +B[k][0].duration.toFixed(2)), level, split: __bj.crowdMood(), ends: Object.fromEntries([0, 5, 9].map(u => [u, __bj.dealerEnds(u)])) }; });
  console.log(JSON.stringify(r)); if (!r.secs.every(x => x > 1 && x <= 2)) fails.push('length'); if (r.split) fails.push('split'); if (!['cheer', 'aww'].every(k => r.level[k][0] > 0.05 && r.level[k][0] <= 1)) fails.push('level');
  if (!(r.level.cheer[1] < r.level.win[1] - 8 && r.level.aww[1] < r.level.lose[1] - 8)) fails.push('too loud next to the bell or the thump');
  const e = r.ends; if (!(Math.abs(e[9][21] - .037) < .003 && Math.abs(e[9][22] - .23) < .004 && Math.abs(e[5][22] - .439) < .004 && Math.abs(e[0][22] - .201) < .004)) fails.push('dealer odds');
  // moving up (Mike, 2026-12-27: "I moved up to swordfish, and I have to bet more, and now it's cheering for every hand that I win"):
  // ten $100 bets, then plain wins at $5,000 on the 2-deck table: only the first, which really is a jump, gets a cheer
  { const q = await open(), got = [];
    await q.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { sound: true, stay: false }); S.table = 2; S.settings.decks = 2; S.bankroll = 40000; S.recent = Array(10).fill(100); S.lastBet = 100; S.presHigh = 3; S.playPres = 1e6; __bj.render(); __bj.hideSheets(); });
    for (let i = 0; i < 4; i++){ await require('./page').waitBuy(q);
      await q.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.table = 2; S.settings.decks = 2; S.shoeDecks = 2; S.shoe = Array(20).fill(7).concat([9, 9, 8, 7], Array(80).fill(7)); S.pos = 20; S.round = null; S.fenceLast = 1e9; S.bankroll = 40000; S.bet = 5000; __bj.Sound.count.cheer = 0; __bj.render(); });
      await q.waitForTimeout(300); await q.click('#actions .btn.primary'); await q.click('#actions button:not([disabled]):text-is("Stand")', { timeout: 15000 });
      await q.waitForFunction(() => __bj.R && __bj.R.phase === 'done' && !__bj.R.blank, null, { timeout: 12000 }); await q.waitForTimeout(3500);
      got.push(await q.evaluate(() => (__bj.Sound.count.cheer || 0) + ':' + __bj.S.lastBet)); }
    const ok = got.join() === '1:5000,0:5000,0:5000,0:5000'; console.log((ok ? 'PASS' : 'FAIL') + ' moving up: ' + got.join()); if (!ok) fails.push('moving up'); }
  if (errs.length) fails.push('errors ' + errs[0]);
  await b.close(); require('fs').unlinkSync(__dirname + '/crowd-page.html');
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); process.exit(fails.length ? 1 : 0);
})();
