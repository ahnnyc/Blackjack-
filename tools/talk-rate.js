// How often the dealer talks, and how soon he repeats himself (Mike, 2026-12-23: "it feels like the same comments are
// appearing but I'm playing hundreds of hands"). Deals hands from the game's own shoe, plays the game's own best move
// (with a wrong one now and then), and lets the game's own code choose every remark; only the pictures and waits are left out.
// Used by talk-rate-test.js. By hand: node tools/talk-rate.js [hands per rank] [game file] [talk level]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = `window.__num = numWord; window.__sim = (rank, hands, level, seed, flat) => {
  let s = seed >>> 0; const dice = Math.random; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const basics = typeof dealerBasic === 'function', oldSay = dealerSay, oldPick = dealerPick, oldBasic = basics && dealerBasic, log = []; let key = '', short = false, n = 0;
  dealerSay = t => { log.push({ hand: n, key, t, short, phase: R.phase, net: R.net || 0, right: !!R.made && !R.wrong,
    hands: R.hands.map(h => ({ c: h.cards.map(x => x.c % 13), r: h.r, d: h.doubled })), dealer: R.dealer.map(x => x.c % 13), hole: R.hole, spoke: R.spoke, bet: S.lastBet }); key = ''; short = false; };
  dealerPick = (k, v) => { const t = oldPick(k, v); if (t){ key = k; short = false; } return t; };
  if (basics) dealerBasic = (k, v) => { const t = oldBasic(k, v); if (t){ key = k; short = true; } return t; };
  const kept = history.length; for (let i = 0; i < 30; i++) history.push({ s: S.session, h: [], d: [], n: 0, w: 0, b: 0 });   // past the first-hand greeting
  try {
    S.presHigh = 0; S.playPres = [0, 1000, 5000, 10000, 25000, 250000, 5000000][rank]; S.level = rank; S.gifted = rank; S.round = null; S.shoe = null;
    S.table = [0, 0, 1, 1, 2, 3, 4][rank]; S.settings.decks = TABLES[S.table].d; S.settings.rules.talk = level; S.settings.rules.dealerTalk = true;
    S.talk = { streak: 0, quiet: 0, minRun: 0, restarted: true }; S.recent = [];
    const base = minBet() * 2;
    for (n = 1; n <= hands; n++){
      const x = flat ? 1 : Math.random(), bet = x < 0.08 ? base * 2 : x < 0.11 ? base * 4 : x < 0.16 ? base / 2 : base, prev = S.lastBet;
      S.bankroll = base * 400; S.lastBet = bet;
      R = { hands: [newHand(bet)], dealer: [], hole: true, active: 0, phase: 'deal', ins: 0, insRet: 0 };
      if (needShuffle()){ newShoe(); R.spoke = true; }
      if (n > 1){ S.recent.push(bet); if (S.recent.length > 10) S.recent.shift(); }
      dealerAtDeal(bet, prev, S.bankroll);
      const h0 = R.hands[0]; h0.cards.push(draw()); R.dealer.push(draw()); h0.cards.push(draw()); R.dealer.push(draw());
      if (rk(h0.cards[0].c) === 0 && rk(h0.cards[1].c) === 0){ R.moveSaid = false; dealerNow('aces', 1, true); }
      if (rk(R.dealer[0].c) === 0 && !R.spoke && Math.random() < (typeof TALK === 'object' ? TALK.ordinary[talkLevel()] : 0.5 * TALK_MULT[talkLevel()])){ dealerSay(dealerPick('insOpen')); R.spoke = true; }
      if (dealerBJ()) h0.r = isBJ(h0) ? 'push' : 'lose'; else if (isBJ(h0)) h0.r = 'bj';
      else {
        R.phase = 'player';
        for (let i = 0; i < R.hands.length; i++){ const h = R.hands[i]; R.active = i; if (h.cards.length === 1) h.cards.push(draw());
          while (!h.done && val(h.cards).t < 21 && !(h.splitAces && h.cards.length === 2 && !canSplit(h))){
            const best = bestMove(h); let k = best || 'stand'; if (Math.random() < 0.04) k = k === 'stand' ? 'hit' : 'stand';
            noteMove(best, k, h); dealerMove(k, best, h);
            if (k === 'stand') break;
            if (k === 'surrender'){ h.surr = 'late'; break; }
            if (k === 'split'){ const mv = h.cards.pop(), nh = newHand(h.bet); nh.cards = [mv]; nh.fromSplit = h.fromSplit = true; nh.splitAces = h.splitAces = rk(mv.c) === 0; R.hands.splice(i + 1, 0, nh); h.cards.push(draw()); continue; }
            if (k === 'double'){ h.bet *= 2; h.doubled = true; h.cards.push(draw()); break; }
            h.cards.push(draw());
          } }
        while (dealerDraws()) R.dealer.push(draw());
      }
      R.hole = false; R.hands.forEach(h => { h.r = outcomeOf(h); h.ret = payout(h); });
      R.net = R.hands.reduce((a, h) => a + h.ret - h.bet, 0); R.phase = 'done'; S.hands = (S.hands || 0) + 1;
      dealerAfterHand();
    }
  } finally { Math.random = dice; dealerSay = oldSay; dealerPick = oldPick; if (basics) dealerBasic = oldBasic; history.length = kept; R = null; S.round = null; }
  return log;
}; window.__lists = () => ({ lines: DEALER_LINES, needs: DEALER_NEEDS, basic: TALK_BASIC, set: TALK });
window.__upsell = (rank, n) => { S.talk = null; S.presHigh = 0; S.playPres = [0, 1000, 5000, 10000, 25000, 250000, 5000000][rank]; S.level = rank; const o = [], h = S.hands; for (let i = 0; i < n; i++){ S.hands = (h || 0) + i; const t = dealerUpsell(); if (t) o.push([i, t]); } S.hands = h; return o; };
window.__pick = (k, v) => dealerPick(k, v);
window.__talk = t => { if (t){ S.talk = t; S.level = 0; S.playPres = 0; S.presHigh = 0; } return JSON.parse(JSON.stringify(S.talk)); };\n`;
let pages = 0;
module.exports = async (file = dir + '/game.html') => {
  const page = dir + '/tr-page' + process.pid + '-' + (++pages) + '.html';
  fs.writeFileSync(page, '<!doctype html><html><head><meta charset=utf8></head><body>' + fs.readFileSync(file, 'utf8').replace('/* ---------- boot ---------- */', () => HOOK + '/* ---------- boot ---------- */') + '</body></html>');
  const b = await chromium.launch(), p = await b.newPage(), errors = []; p.on('pageerror', e => errors.push(String(e)));
  await p.route(/fonts\./, r => r.abort());
  await p.goto('file://' + page); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  return { p, errors, sim: (rank, hands, level = 2, seed = 7, flat = false) => p.evaluate(a => __sim(...a), [rank, hands, level, seed, flat]), close: async () => { await b.close(); fs.unlinkSync(page); } };
};
// remarks per 100 hands, by moment, and how soon the same line comes back: very short ones and longer ones apart
const back = (log, hands) => { const last = {}, gaps = []; let first = 0;
  log.forEach(x => { if (last[x.t]){ gaps.push(x.hand - last[x.t]); if (!first) first = x.hand; } last[x.t] = x.hand; });
  gaps.sort((a, b) => a - b); return { per100: Math.round(1000 * log.length / hands) / 10, different: Object.keys(last).length, firstRepeatAtHand: first || 'none', repeats: gaps.length,
    closest: gaps[0] || 'none', soonest5pc: gaps[Math.floor(gaps.length * 0.05)] || 'none', middle: gaps[gaps.length >> 1] || 'none' }; };
module.exports.sum = (log, hands) => { const by = {}; log.forEach(x => { by[x.key || 'offer'] = (by[x.key || 'offer'] || 0) + 1; });
  return { all: back(log, hands), short: back(log.filter(x => x.short), hands), long: back(log.filter(x => !x.short), hands),
    moments: Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, Math.round(1000 * n / hands) / 10])) }; };
if (require.main === module) (async () => {
  const hands = +process.argv[2] || 1000, t = await module.exports(process.argv[3] || undefined), level = process.argv[4] == null ? 2 : +process.argv[4];
  for (let r = 0; r < 7; r++) console.log('rank ' + r, JSON.stringify(module.exports.sum(await t.sim(r, hands, level, 100 + r), hands)));
  console.log('errors', t.errors); await t.close();
})();
