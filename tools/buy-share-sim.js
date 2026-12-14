// Models a typical climb and says how much of each rank's progress comes from purchases and how much from play
// (Mike, 2026-12-11: "I want to make purchasing items and experiences as the main driver of advancing in rank").
// Reads the offers, ranks, daily costs and companions straight from tools/game.html (or the file given), so it can be run on
// any version: node tools/buy-share-sim.js [game.html] [--before]   (--before: offers up to all your chips, the old rule; NOBUY=1: never buys)
// The player: bets the larger of the rank's usual bet and 1/40 of their chips, at the best table that takes that bet; gets an
// offer about every 14 hands (the game's own timing and weighting); buys every offer the game shows that costs at most half
// their chips (a careful player under the old rule, which showed offers up to all their chips); hires eye candy and the
// entourage when shown and keeps them while they can pay; never borrows; starts over with $1,000 when they can't cover a bet.
// Simplified: one hand is drawn from a fixed spread of results per table (6 decks -0.5% ... 1 deck even), bills are the
// rank's room and meals (comps as the game gives them: room half price at Barracuda, free at Swordfish, 75% comped at Shark
// and Whale when rated, all free at Super Whale, and free below Barracuda while under $1,000), no selling, no rentals' savings.
const fs = require('fs');
const args = process.argv.slice(2), BEFORE = args.includes('--before');
const file = args.find(a => !a.startsWith('--')) || __dirname + '/game.html';
const src = fs.readFileSync(file, 'utf8');
const grab = name => { const i = src.indexOf('const ' + name + ' = '); const j = src.indexOf('\n};', i) > -1 && src[src.indexOf('=', i) + 2] === '{' ? src.indexOf('\n};', i) + 3 : src.indexOf('\n];', i) + 3; return src.slice(src.indexOf('=', i) + 1, j).replace(/;\s*$/, ''); };
const CIGAR_ART = '', CIGARBOX_ART = '';
const OFFERS = eval(grab('OFFERS')), LEVELS = eval(grab('LEVELS')), LIFE = eval(grab('LIFE'));
const PEOPLE = eval('(' + grab('PEOPLE') + ')');
const PLAY = Number((src.match(/const PRESTIGE_PLAY = ([\d.]+)/) || [0, 0.25])[1]);   // prestige per $1 bet, read from the game
// Since 2026-12-12 (Mike: "Four hours", then "Two hours" a rank for a player who never buys) the game earns per hand by rank (playEarn): read
// it when it's there, else fall back to the flat rate above.
const PLAY_HANDS = (m => m ? JSON.parse(m[1]) : [600, 600, 600, 600, 600, 600])(src.match(/const PLAY_HANDS = (\[[^\]]*\])/));   // hands per rank, since 2026-12-14
// Since Mike's "Both, wrong moves earn nothing." (2026-12-12) it also takes whether the round was won and played all right:
// this player gets every move right in the game's assumed share of rounds (PLAY_RIGHT_SHARE).
const PEI = src.indexOf('const PLAY_RIGHT_SHARE');
const PE = PEI > -1 ? eval(src.slice(PEI, src.indexOf(';\n', src.indexOf('const playEarn')) + 2) + '({ playEarn, RS: PLAY_RIGHT_SHARE })') : null;
const playEarn = PE ? PE.playEarn : (w => PLAY * w), RIGHT_SHARE = PE ? PE.RS : 1;
const NOBUY = !!process.env.NOBUY;   // NOBUY=1: a player who never buys
const RANK_SPAN = [0.001, 0.8], RANK_MID = [0.02, 0.05], DAY = 75;
const TABLES = [[5, 250, -0.005], [25, 5000, -0.0045], [500, 25000, -0.0025], [2500, 100000, 0], [25000, Infinity, 0]], TABLE_RANK = [0, 1, 3, 5, 6];
const BASE = [[1.5, .045], [2, .058], [1, .3355], [0, .085], [-1, .4295], [-2, .047]];
const EDGE = process.env.EDGE != null ? Number(process.env.EDGE) : null;   // EDGE=0: a player who counts cards well and breaks even
const DIST = TABLES.map(([, , e]) => { if (EDGE != null) e = EDGE; return e; }).map(e => { const ev = BASE.reduce((a, [v, p]) => a + v * p, 0), d = (e - ev) / 2; return BASE.map(([v, p]) => [v, v === 1 ? p + d : v === -1 ? p - d : p]); });
let seed = Number(process.env.SEED || 7); const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const draw = d => { let u = rnd(); for (const [v, p] of d){ u -= p; if (u <= 0) return v; } return d[d.length - 1][0]; };
const lvl = p => LEVELS.reduce((a, l, i) => p >= l.at ? i : a, 0);
const rankValue = (price, r) => { const nx = LEVELS[r + 1]; if (!nx) return price; const gap = nx.at - LEVELS[r].at;
  const place = Math.min(1, Math.max(0, Math.log(Math.max(price, 1e-9) / gap / RANK_SPAN[0]) / Math.log(RANK_SPAN[1] / RANK_SPAN[0])));
  return gap * (RANK_MID[0] + (RANK_MID[1] - RANK_MID[0]) * place); };
const roll = base => { const u = rnd(), f = u < 2 / 3 ? 0.5 + 0.5 * u * 1.5 : 1 + (u - 2 / 3) * 3; return base * f; };
const PLAYERS = Number(process.env.PLAYERS || 400), MAXH = Number(process.env.MAXH || 200000);
const share = BEFORE ? 1 : 0.5;
// STEADY=1: no luck and no bills: the player's chips stay at a typical amount for the rank (below) and they bet the rank's usual
// bet, so the answer shows only how offers and play compare, not who goes broke.
const STEADY = !!process.env.STEADY, STEADY_CHIPS = [1000, 2500, 6000, 15000, 60000, 600000, 6000000];
// per rank: prestige from play, from purchases (things, treats, tips, rentals, companions), number of purchases
const tot = LEVELS.map(() => ({ play: 0, buy: 0, n: 0, keep: 0, hands: 0, reached: 0 }));
for (let pl = 0; pl < PLAYERS; pl++){
  let h = 0;
  attempt: while (h < MAXH){
    tot[0].reached++; let chips = 1000, play = 0, buys = 0, owned = new Set(), tipped = new Set(), deals = {}, people = {}, fenceLast = 0, gifted = 0;
    for (;;){
      const pres = play + buys, r = lvl(pres);
      if (r === 6){ tot[6].reached++; break attempt; }
      while (gifted < r){ gifted++; tot[gifted].reached++; chips += LIFE[gifted].gift || 0; }
      if (STEADY) chips = STEADY_CHIPS[r];
      const L = LIFE[r], want = STEADY ? L.level : Math.max(L.level, Math.floor(chips / 40));
      const open = TABLES.map((t, i) => r >= TABLE_RANK[i] && chips >= t[0]);
      let ti = -1; TABLES.forEach((t, i) => { if (open[i] && t[0] <= want) ti = i; });
      if (ti < 0) break;   // can't cover a bet: start over
      const bet = Math.min(want, TABLES[ti][1]);
      if (chips < bet) break;
      const out = draw(DIST[ti]); chips += out * bet; const pe = playEarn(bet, r, out > 0, rnd() < RIGHT_SHARE); play += pe; tot[r].play += pe; tot[r].hands++; h++;
      if (h >= MAXH) break attempt;
      // offers: no sooner than 10 hands after the last, then a 1 in 4 chance each hand
      if (!NOBUY && h - fenceLast >= 10 && rnd() < 0.25){
        const cap = chips * share, top = !LEVELS[r + 1];
        const list = OFFERS.filter(o => {
          if (o.rank > r || o.retired || o.kind === 'credit') return false;
          if (top && (o.kind === 'people' || o.tip)) return false;
          if (o.kind === 'people') return !people[o.id] && PEOPLE[o.id].fee <= cap;
          if (o.kind === 'save' && !o.keep) return o.rank === r && !(deals[o.id] > h) && o.price <= cap;
          if (o.kind === 'save' || o.kind === 'rank') return !owned.has(o.id) && !tipped.has(o.id) && !o.excl && o.price <= cap;
          if (o.kind === 'treat') return o.rank >= r - 1 && o.price <= cap && TABLE_RANK.some(x => x > r);
          return false;
        }).map(o => ({ o, w: o.rank === r ? 3 : 1 }));
        if (list.length){
          fenceLast = h;
          let pick = rnd() * list.reduce((a, x) => a + x.w, 0), o = list[0].o;
          for (const x of list){ pick -= x.w; if (pick <= 0){ o = x.o; break; } }
          const price = o.kind === 'people' ? 0 : o.price;
          if (price <= chips * 0.5){   // a careful player never spends more than half their chips on one thing
            const v = roll(rankValue(o.kind === 'people' ? PEOPLE[o.id].prestige : price, r));
            chips -= price; buys += v; tot[r].buy += v; tot[r].n++;
            if (o.kind === 'people') people[o.id] = true;
            else if (o.kind === 'save' && !o.keep) deals[o.id] = h + o.days * DAY;
            else if (o.tip) tipped.add(o.id);
            else if (o.kind === 'rank' || o.keep){ owned.add(o.id); tot[r].keep++; }
          }
        }
      }
      if (h % DAY === 0 && !STEADY){   // end of day: bills, then the companions' fees (each day of company counts half an offer at its fee)
        const room = L.comped || L.roomComp ? 0 : L.room * (L.roomRate || 1), meals = L.comped ? 0 : L.meals.reduce((a, b) => a + b, 0);
        let bill = room + meals; if (L.comp) bill *= 1 - L.comp; if (r <= 1 && chips < 1000) bill = 0;
        chips -= bill;
        for (const k of Object.keys(people)){
          if (chips < PEOPLE[k].fee){ delete people[k]; continue; }
          const v = roll(rankValue(PEOPLE[k].fee, lvl(play + buys))) * 0.5; chips -= PEOPLE[k].fee; buys += v; tot[lvl(play + buys - v)].buy += v;
        }
        if (chips <= 0) break;
      }
    }
  }
}
if (STEADY) console.log('Steady chips by rank: ' + STEADY_CHIPS.slice(0, 6).map((c, i) => LEVELS[i].name + ' $' + c.toLocaleString('en-US')).join(', '));
const pc = (a, b) => b > 0 ? Math.round(100 * a / b) + '%' : '-';
console.log((NOBUY ? 'NEVER BUYS' : BEFORE ? 'BEFORE (offers up to all your chips; old list)' : 'AFTER (offers up to half your chips)') + ' — ' + PLAYERS + ' players, ' + file.split('/').pop());
let P = 0, B = 0;
LEVELS.slice(0, 6).forEach((l, i) => { const t = tot[i]; P += t.play; B += t.buy;
  console.log(l.name.padEnd(10), 'purchases ' + pc(t.buy, t.buy + t.play).padStart(4), '| play ' + pc(t.play, t.buy + t.play).padStart(4), '| things kept per stay ' + (t.keep / Math.max(1, t.reached)).toFixed(1), '| purchases per stay ' + (t.n / Math.max(1, t.reached)).toFixed(1), '| times reached', t.reached, '| hands per stay', Math.round(t.hands / Math.max(1, t.reached)), '| hours per stay at 150 an hour', (t.hands / Math.max(1, t.reached) / 150).toFixed(1)); });
console.log('All ranks: purchases ' + pc(B, B + P) + ', play ' + pc(P, B + P) + '; reached Super Whale: ' + tot[6].reached + ' of ' + PLAYERS);
