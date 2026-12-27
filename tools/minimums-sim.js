// What the table minimums do to a new player and to the climb (Mike, 2026-12-19: "Raise the table minimums to force the player
// to bet higher"; measured before and after, rank pace not retuned). A model, not the game itself: it reads the tables, ranks,
// daily costs, play earnings, experiences and their rank boost straight from a game file, so it can be run on any version:
//   node tools/minimums-sim.js [game.html]        (PLAYERS=n, SEED=n)
// The player, "good": every move right; bets the larger of the rank's usual bet (LIFE level) and 1/40 of their chips, at least the
// table's minimum, at most its maximum; is moved up to the biggest open table their chips cover for 10 bets, as the game does, and
// down when they can't cover the minimum; buys every experience the game offers that costs at most a tenth of their chips (BUY_SHARE; offers come as the game paces them: none under
// 10 minimum bets, more often the richer you are; each priced at most half your chips, dearer ones more often); gets the players
// club card at $1,000 of bets and its $500 free play; pays the rank's room and meals each day; never borrows; starts over with
// $1,000 when they can't cover the smallest table. One hand is drawn from a fixed spread of results per table (6 decks -0.5%,
// 4 decks -0.45%, 2 decks -0.25%, 1 deck even). Not modelled: eye candy, the entourage, tips, rentals, comps from big bets.
// Also: how often a new player goes broke on day 1 (75 hands), betting the minimum or as above, and how many minimum bets $1,000 is.
const fs = require('fs');
const file = process.argv[2] || __dirname + '/game.html', src = fs.readFileSync(file, 'utf8');
const grab = name => { const i = src.indexOf('const ' + name + ' = '); if (i < 0) throw new Error('no ' + name); const s = src.indexOf('=', i) + 1;
  const open = src.slice(s).trimStart()[0], close = open === '[' ? '\n];' : open === '{' ? '\n};' : ';'; const e = src.indexOf(close, s); return src.slice(s, e + (close.length > 1 ? 2 : 0)); };
const num = name => { const m = src.match(new RegExp('const ' + name + ' = ([\\d.]+)')); return m ? Number(m[1]) : null; };
const arr = name => JSON.parse(src.match(new RegExp('const ' + name + ' = (\\[[^\\]]*\\])'))[1]);
const CIGAR_ART = '', CIGARBOX_ART = '', BED_ART = '', foodArt = () => '';
const TABLES = eval(grab('TABLES')), LEVELS = eval(grab('LEVELS')), LIFE = eval(grab('LIFE'));
const OFFERS = eval(grab('OFFERS')).filter(o => o.kind === 'treat' && !o.retired && !o.clubOnly && !o.coll && !o.excl);
const PLAY_HANDS = arr('PLAY_HANDS'), SPEND_RATE = arr('SPEND_RATE'), TABLE_RANK = arr('TABLE_RANK'), MEAL_COMP = arr('MEAL_COMP');
const USED_MIN = Number(src.match(/USED_MIN = ([\d.]+)/)[1]), DAY = num('DAY'), UP_BETS = num('UP_BETS');
const NORM = 0.85 * 1.43, GUY_GAP = 10, GUY_CHANCE = 1 / 4, OFFER_BROKE = 10, OFFER_RICH = 10, CARD_NEED = 1000, CARD_FREE = 500;
const BUY_SHARE = Number(process.env.BUY_SHARE || 0.1);   // the most of their chips this player spends on one experience
const EDGE = [-0.005, -0.0045, -0.0025, 0, 0];
const BASE = [[1.5, .045], [2, .058], [1, .3355], [0, .085], [-1, .4295], [-2, .047]];
const DIST = EDGE.map(e => { const ev = BASE.reduce((a, [v, p]) => a + v * p, 0), d = (e - ev) / 2; return BASE.map(([v, p]) => [v, v === 1 ? p + d : v === -1 ? p - d : p]); });
let seed = Number(process.env.SEED || 11); const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const draw = d => { let u = rnd(); for (const [v, p] of d){ u -= p; if (u <= 0) return v; } return d[d.length - 1][0]; };
const lineOf = p => LEVELS.reduce((a, l, i) => p >= l.at ? i : a, 0);
const playEarn = (w, r, won) => r + 1 >= LEVELS.length ? 0 : (LEVELS[r + 1].at - LEVELS[r].at) / PLAY_HANDS[r] * (w > LIFE[r].level ? Math.sqrt(w / LIFE[r].level) : w / LIFE[r].level) * (won ? 2 : 1) / NORM;
const roll = base => { const u = rnd(), f = u < 2 / 3 ? 0.5 + 0.5 * u * 1.5 : 1 + (u - 2 / 3) * 3; return base * f; };
const dayCost = r => { const L = LIFE[r]; const room = L.comped || L.roomComp ? 0 : (L.roomRate ? L.room * L.roomRate : L.room) * (1 - (L.comp || 0));
  return room + (L.comped ? 0 : L.meals.reduce((a, m) => a + m, 0) * (1 - MEAL_COMP[r])); };

function game(maxHands, bet0){   // one game from $1,000; returns { hands, broke, reached: [hand at which each rank was reached] }
  let cash = 1000, fp = 0, bets = 0, card = false, pres = 0, top = 0, table = 0, last = -99, reached = [0];
  for (let n = 1; n <= maxHands; n++){
    const r = n <= DAY ? 0 : Math.max(top, lineOf(pres)); if (r > top){ top = r; } if (reached[r] == null) for (let k = 1; k <= r; k++) if (reached[k] == null) reached[k] = n;
    const chips = cash + fp;
    // table: the biggest open one covered for UP_BETS bets; down when the minimum isn't covered
    let best = 0; for (let i = TABLES.length - 1; i > 0; i--) if (top >= TABLE_RANK[i] && chips >= UP_BETS * TABLES[i].min){ best = i; break; }
    if (best > table) table = best;
    while (table > 0 && chips < TABLES[table].min) table--;
    const t = TABLES[table]; if (chips < t.min) return { hands: n - 1, broke: true, reached };
    let w = bet0 ? t.min : Math.max(t.min, LIFE[r].level, Math.floor(chips / 40)); w = Math.min(w, t.open ? Infinity : t.max, chips);
    const v = draw(DIST[table]), mult = v === 2 || v === -2 ? 2 : 1, out = v * w;   // a double or split risks twice the bet
    if (chips < w * mult) { /* can't double: treat as a plain hand */ }
    if (out < 0){ const fromFp = Math.min(fp, -out); fp -= fromFp; cash += out + fromFp; } else cash += out;
    bets += w * mult; if (!card && bets >= CARD_NEED){ card = true; fp += CARD_FREE; }
    pres += playEarn(w, r, v > 0);
    if (n % DAY === 0) cash -= dayCost(r);
    if (cash < 0){ fp = Math.max(0, fp + cash); cash = 0; }
    // offers: experiences, paced by chips, bought when shown
    if (!bet0 && card && cash >= OFFER_BROKE * t.min && TABLES.some((x, i) => top < TABLE_RANK[i])){
      const lo = OFFER_BROKE * t.min, hi = OFFER_RICH * (t.max || t.min), x = hi > lo ? Math.min(1, Math.log(cash / lo) / Math.log(hi / lo)) : 1;
      if (n - last >= Math.round(GUY_GAP - 6 * x) && rnd() < GUY_CHANCE + (0.5 - GUY_CHANCE) * x){
        const list = OFFERS.filter(o => o.price <= cash * 0.5).map(o => ({ o, w: 3 * Math.sqrt(o.price / Math.max(1, cash * 0.5)) }));
        if (list.length){ last = n; let pick = rnd() * list.reduce((a, y) => a + y.w, 0), o = list[0].o; for (const y of list){ pick -= y.w; if (pick <= 0){ o = y.o; break; } }
          const ru = lineOf(pres); if (o.price > cash * BUY_SHARE) continue;   // shown, but more than a careful player spends
          cash -= o.price;
          if (LEVELS[ru + 1]){ const gap = LEVELS[ru + 1].at - LEVELS[ru].at, min = gap * USED_MIN, base = Math.max(o.price * SPEND_RATE[ru], min); pres += Math.max(base * 0.5, roll(base)); } }
      }
    }
  }
  return { hands: maxHands, broke: false, reached };
}
const P = Number(process.env.PLAYERS || 400), CAP = 30000;
const firstHand = LEVELS.map(() => []);
for (let i = 0; i < P; i++){   // a player keeps starting over until CAP hands
  let used = 0; const got = LEVELS.map(() => null); got[0] = 0;
  while (used < CAP){ const g = game(CAP - used, false); g.reached.forEach((h, k) => { if (h != null && got[k] == null) got[k] = used + h; }); used += Math.max(1, g.hands); if (!g.broke) break; }
  got.forEach((h, k) => firstHand[k].push(h));
}
const med = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
console.log('Game: ' + file.replace(/.*\/(tools|orig)\//, '$1/') + '  tables: ' + TABLES.map(t => '$' + t.min.toLocaleString('en-US')).join(', ') + '; LIFE level ' + LIFE.map(L => L.level).join('/'));
console.log('A new player starts with ' + (1000 / TABLES[0].min) + ' minimum bets ($1,000 at the $' + TABLES[0].min + ' table).');
for (const [lab, b0] of [['betting the minimum', true], ['betting as the good player', false]]){
  let broke = 0; const N = 100000; for (let i = 0; i < N; i++) if (game(DAY, b0).broke) broke++;
  console.log('Broke on day 1 (75 hands), ' + lab + ': ' + (100 * broke / N).toFixed(2) + '% of ' + N.toLocaleString('en-US') + ' new players');
}
console.log('Good player, ' + P + ' players, counting restarts, up to ' + CAP.toLocaleString('en-US') + ' hands each:');
LEVELS.forEach((l, k) => { if (!k) return; const a = firstHand[k]; const got = a.filter(x => x != null).length;
  console.log('  ' + l.name.padEnd(12) + 'reached by ' + String(Math.round(100 * got / P)).padStart(3) + '%  median hands to reach it ' + (med(a) == null ? '-' : med(a).toLocaleString('en-US')) + (med(a) ? ' (' + (med(a) / 150).toFixed(1) + ' hours at 150 an hour)' : '')); });
