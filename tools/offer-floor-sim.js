// What the 1% minimum on shows and treats does to the climb (2026-12-26). A model that draws from the game's own offers: at each rank the
// player starts with that rank's usual chips, bets the larger of the rank's usual bet and 1/40 of their chips, plays 85% of rounds right,
// pays room and meals, buys every show or treat offered, never borrows and hires nobody, until the next rank or broke. Prints each rank
// with no minimum and with the game's, both from the same dice. Usage: node tools/offer-floor-sim.js   (PLAYERS=n for each rank)
const { chromium } = require('playwright');
const url = require('./page')('floorsim-page.html', { hook: 'window.__bj = { get S(){ return S; }, LEVELS, LIFE, TABLES, TABLE_RANK, PLAY_HANDS, OFFER_FLOOR, START, BILLS_FREE_UNDER, UP_BETS, availableOffers, drawOffer, rankRange, rollRank, rankNo };' });
const CHIPS = [3000, 2500, 6000, 15000, 60000, 600000], N = Number(process.env.PLAYERS || 1500);
const arm = async on => {
  const b = await chromium.launch(), p = await b.newPage(); await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(1200);
  const out = await p.evaluate(([on, N, CHIPS]) => {
    const G = __bj, S = G.S; if (!on) G.OFFER_FLOOR.share = 0;
    let seed; const rnd = Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const BASE = [[1.5, .045], [2, .058], [1, .3355], [0, .085], [-1, .4295], [-2, .047]], EDGE = [-0.005, -0.0045, -0.0025, 0, 0];
    const DIST = EDGE.map(e => { const d = (e - BASE.reduce((a, [v, q]) => a + v * q, 0)) / 2; return BASE.map(([v, q]) => [v, v === 1 ? q + d : v === -1 ? q - d : q]); });
    const draw = d => { let u = rnd(); for (const [v, q] of d){ u -= q; if (u <= 0) return v; } return -1; };
    return CHIPS.map((start, r) => { const L = G.LIFE[r], gap = G.LEVELS[r + 1].at - G.LEVELS[r].at, hands = []; let broke = 0, n = 0, share = 0, rep = 0;
      for (let k = 0; k < N; k++){ seed = 1000 * r + 7919 * k; let c = start, pts = G.LEVELS[r].at, t = 0, last = 0, run = 0; const seen = []; S.offerSeen = []; S.offerRound = 0;
        for (let h = 1; h <= 5000; h++){
          while (t > 0 && c < G.TABLES[t].min) t--;
          if (c < G.TABLES[0].min){ broke++; break; }
          for (let i = G.TABLES.length - 1; i > t; i--) if (r >= G.TABLE_RANK[i] && c >= (G.TABLES[i].up || G.UP_BETS * G.TABLES[i].min)){ t = i; break; }
          const T = G.TABLES[t], w = Math.min(c, T.open ? Infinity : T.max, Math.max(T.min, L.level, Math.floor(c / 40))), v = draw(DIST[t]);
          c = Math.max(0, c + v * w); run = v > 0 ? run + 1 : v < 0 ? 0 : run;
          if (rnd() < 0.85) pts += gap / G.PLAY_HANDS[r] * (w > L.level ? Math.sqrt(w / L.level) : w / L.level) * (v > 0 ? 2 : 1) / 1.2155;
          if (h - last >= 8 && v > 0 && run >= 2 && rnd() < 0.7 && pts < G.LEVELS[r + 1].at){
            Object.assign(S, { clubCard: { t: 1, fp: 0, up: 6 }, deals: {}, people: {}, tipped: {}, gifted: 0, presHigh: 0, playPres: pts, bankroll: c });
            const l = G.availableOffers().filter(x => x.o.kind === 'treat');
            if (l.length){ const o = G.drawOffer(l); last = h; run = 0; n++; share += o.price / c; c -= o.price; pts += G.rollRank(G.rankRange(o.price, pts, o)); if (seen.includes(o.id)) rep++; seen.push(o.id); } }
          if (h % 75 === 0 && !(r <= 1 && c < G.BILLS_FREE_UNDER)) c = Math.max(0, c - ((L.roomComp || L.comped ? 0 : L.room * (L.roomRate || 1)) + (L.comped ? 0 : L.meals.reduce((a, x) => a + x, 0) / 3)) * (1 - (L.comp || 0)));
          if (pts >= G.LEVELS[r + 1].at){ hands.push(h); break; } } }
      hands.sort((a, b) => a - b); const m = hands.reduce((a, x) => a + x, 0) / hands.length;
      return { rank: G.LEVELS[r].name, hands: Math.round(m), broke: 100 * broke / N, offer: 100 * share / n, repeat: 100 * rep / n, perRank: n / N }; });
  }, [on, N, CHIPS]);
  await b.close(); return out;
};
(async () => { const [a, z] = await Promise.all([arm(false), arm(true)]);
  a.forEach((x, i) => { const y = z[i], f = k => x[k].toFixed(1) + ' -> ' + y[k].toFixed(1); console.log(x.rank.padEnd(10), 'hands to the next rank', x.hands, '->', y.hands, '| broke first %', f('broke'), '| average offer %', f('offer'), '| seen before at this rank %', f('repeat'), '| offers', f('perRank')); });
  console.log('all six ranks, hands', a.reduce((s, x) => s + x.hands, 0), '->', z.reduce((s, x) => s + x.hands, 0));
})();
