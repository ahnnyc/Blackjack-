// How forgiving the beginning is (Mike, 2026-12-25: "the game should be easier and more forgiving at the beginning"): of the players
// who reach each rank, how many go broke before the next one. A model, not the game: ranks, tables, points and daily costs are read from
// tools/game.html. The player makes the right move 85% of the time, bets the larger of the rank's usual bet and 1/40 of their
// chips, never borrows, and (second run) buys an offer about every 15 hands at 2% to 10% of their chips. One hand is drawn from a
// fixed spread of results per table. Usage: node tools/start-sim.js   (PLAYERS=n)
const fs = require('fs'), src = fs.readFileSync(__dirname + '/game.html', 'utf8');
const block = (name, end) => { const i = src.indexOf('const ' + name + ' = '); return src.slice(src.indexOf('=', i) + 1, src.indexOf(end, i) + end.length); };
const TABLES = eval(block('TABLES', '\n];')), LIFE = eval(block('LIFE', '\n];')), LEVELS = eval(block('LEVELS', '\n];'));
const list = n => eval(block(n, '];').replace(/;$/, '')), num = n => Number(src.match(new RegExp('const ' + n + ' = ([\\d.]+)'))[1]);
const PLAY_HANDS = list('PLAY_HANDS'), TABLE_RANK = list('TABLE_RANK'), BOOST = num('OFFER_BOOST'), SPEND = eval(src.match(/SPEND_RATE = (\[[^\]]*\])/)[1]).map(x => x * BOOST);
const START = num('START'), FREE_UNDER = num('BILLS_FREE_UNDER'), UP = num('UP_BETS'), DAY = 75;
const EDGE = [-0.005, -0.0045, -0.0025, 0, 0], BASE = [[1.5, .045], [2, .058], [1, .3355], [0, .085], [-1, .4295], [-2, .047]];
const DIST = EDGE.map(e => { const d = (e - BASE.reduce((a, [v, p]) => a + v * p, 0)) / 2; return BASE.map(([v, p]) => [v, v === 1 ? p + d : v === -1 ? p - d : p]); });
let seed; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const draw = d => { let u = rnd(); for (const [v, p] of d){ u -= p; if (u <= 0) return v; } return -1; };
function run(start, up1, buys, N){
  seed = 12345; const reached = Array(7).fill(0), broke = Array(7).fill(0), hands = [], day1 = { n: 0 };
  for (let k = 0; k < N; k++){
    let c = start, pts = 0, r = 0, t = 0, bets = 0, card = false, last = 0; reached[0]++;
    for (let h = 1; h <= 20000; h++){
      const L = LIFE[r], T = TABLES[t], w = Math.min(c, T.open ? Infinity : T.max, Math.max(T.min, L.level, Math.floor(c / 40)));
      const v = draw(DIST[t]); c = Math.max(0, c + v * w); bets += w * (Math.abs(v) === 2 ? 2 : 1);
      if (!card && bets >= 1000){ card = true; c += 500; }   // the players club card's free play
      const gap = LEVELS[r + 1].at - LEVELS[r].at;
      if (rnd() < 0.85) pts += gap / PLAY_HANDS[r] * (w > L.level ? Math.sqrt(w / L.level) : w / L.level) * (v > 0 ? 2 : 1) / 1.2155;
      if (buys && card && h - last >= 8 && v > 0 && rnd() < 0.3){ const price = c * (0.02 + 0.08 * rnd()); last = h; c -= price; pts += price * SPEND[r]; }
      if (h % DAY === 0 && !(r <= 1 && c < FREE_UNDER)) c = Math.max(0, c - ((L.roomComp || L.comped ? 0 : L.room * (L.roomRate || 1)) + (L.comped ? 0 : L.meals.reduce((a, b) => a + b, 0) / 3)) * (1 - (L.comp || 0)));
      while (r < 6 && pts >= LEVELS[r + 1].at){ r++; reached[r]++; if (r === 1) hands.push(h); }
      if (r === 6) break;
      while (t > 0 && c < TABLES[t].min) t--;
      if (c < TABLES[0].min){ broke[r]++; if (h <= DAY) day1.n++; break; }
      for (let i = TABLES.length - 1; i > t; i--) if (r >= TABLE_RANK[i] && c >= (i === 1 ? up1 : UP * TABLES[i].min)){ t = i; break; }
    }
  }
  return { rows: reached.slice(0, 6).map((n, i) => n ? Math.round(100 * broke[i] / n) + '%' : '-'), n: reached, minnow: hands.sort((a, b) => a - b)[hands.length >> 1], day1: (100 * day1.n / N).toFixed(1) + '%' };
}
const N = Number(process.env.PLAYERS || 20000), now = TABLES[1].up || UP * TABLES[1].min;
for (const buys of [false, true]){
  console.log((buys ? 'Buys offers' : 'Never buys') + ' (' + N + ' players): broke before the next rank');
  for (const [lab, s, u] of [['$1,000 start, up at $1,000 (before)', 1000, 1000], ['$' + START + ' start, up at $1,000', START, 1000], ['$1,000 start, up at $' + now, 1000, now], ['$' + START + ' start, up at $' + now + ' (the game)', START, now]]){
    const x = run(s, u, buys, N); console.log('  ' + lab.padEnd(44) + LEVELS.slice(0, 5).map((l, i) => l.name + ' ' + x.rows[i]).join('  ') + '  | reached Minnow ' + x.n[1] + ', Barracuda ' + x.n[2] + ', Swordfish ' + x.n[3] + ' | broke day 1 ' + x.day1 + ' | Minnow at hand ' + x.minnow); }
}
