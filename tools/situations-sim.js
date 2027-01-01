// How long the climb takes with situations, against the offers they replaced (2027-01-01). The same model as offer-floor-sim.js: each
// rank starts with its usual chips, bets the larger of the rank's usual bet and 1/40 of the chips, plays 85% of rounds right, pays room
// and meals, and says yes to everything. OLD=1 buys the old shows and treats instead. Sets SIT_K in game.html.
// Usage: node tools/situations-sim.js   (PLAYERS=n for each rank; K=1,1,1,1,1 to try other SIT_K; SAYNO=1: turns everything down)
const { chromium } = require('playwright');
const url = require('./page')('sitsim-page.html', { hook: 'window.__bj = { get S(){ return S; }, LEVELS, LIFE, TABLES, TABLE_RANK, PLAY_HANDS, BILLS_FREE_UNDER, UP_BETS, availableOffers, drawOffer, rankRange, rollRank, SIT_K, SIT_WAIT, SIT_GAP, SIT_BILL, sitPts, sitBack, sitCost, drawSit };' });
const CHIPS = [3000, 2500, 6000, 15000, 60000, 600000], N = Number(process.env.PLAYERS || 1500), K = process.env.K ? process.env.K.split(',').map(Number) : null;
const arm = async how => {
  const b = await chromium.launch(), p = await b.newPage(); await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(1200);
  const out = await p.evaluate(([how, N, CHIPS, K]) => {
    const G = __bj, S = G.S; if (K) 'GMBSW'.split('').forEach((k, i) => G.SIT_K[k] = K[i]);
    let seed; const rnd = Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const BASE = [[1.5, .045], [2, .058], [1, .3355], [0, .085], [-1, .4295], [-2, .047]], EDGE = [-0.005, -0.0045, -0.0025, 0, 0];
    const DIST = EDGE.map(e => { const d = (e - BASE.reduce((a, [v, q]) => a + v * q, 0)) / 2; return BASE.map(([v, q]) => [v, v === 1 ? q + d : v === -1 ? q - d : q]); });
    const draw = d => { let u = rnd(); for (const [v, q] of d){ u -= q; if (u <= 0) return v; } return -1; };
    return CHIPS.map((start, r) => { const L = G.LIFE[r], gap = G.LEVELS[r + 1].at - G.LEVELS[r].at, hands = []; let broke = 0, n = 0, got = 0, down = 0, big = 0;
      for (let k = 0; k < N; k++){ seed = 1000 * r + 7919 * k; let c = start, pts = G.LEVELS[r].at, t = 0, last = 0, run = 0, wait = []; S.offerSeen = []; S.offerRound = 0; S.sitSeen = [];
        for (let h = 1; h <= 5000; h++){
          while (t > 0 && c < G.TABLES[t].min) t--;
          if (c < G.TABLES[0].min){ broke++; break; }
          for (let i = G.TABLES.length - 1; i > t; i--) if (r >= G.TABLE_RANK[i] && c >= (G.TABLES[i].up || G.UP_BETS * G.TABLES[i].min)){ t = i; break; }
          const T = G.TABLES[t], w = Math.min(c, T.open ? Infinity : T.max, Math.max(T.min, L.level, Math.floor(c / 40))), v = draw(DIST[Math.min(t, 4)]);
          c = Math.max(0, c + v * w); run = v > 0 ? run + 1 : v < 0 ? 0 : run;
          if (rnd() < 0.85) pts += gap / G.PLAY_HANDS[r] * (w > L.level ? Math.sqrt(w / L.level) : w / L.level) * (v > 0 ? 2 : 1) / 1.2155;
          const i = wait.findIndex(x => h >= x.due && -G.sitBack(x) <= c * G.SIT_BILL);
          if (i >= 0 && h - last >= G.SIT_GAP){ const x = wait.splice(i, 1)[0]; c += G.sitBack(x); const d = G.sitPts(x); pts = Math.max(G.LEVELS[r].at, pts + d); got += d / gap; if (d < 0) down++; big = Math.max(big, d / gap); }
          else if (how !== 'no' && h - last >= 8 && v > 0 && run >= 2 && rnd() < 0.7 && pts < G.LEVELS[r + 1].at){
            Object.assign(S, { clubCard: { t: 1, fp: 0, up: 6 }, deals: {}, people: {}, tipped: {}, gifted: 0, presHigh: 0, playPres: pts, rankBonus: 0, usedPaid: 0, bankroll: c });
            if (how === 'sit'){ const q = G.drawSit(), cost = G.sitCost(q); S.sitSeen = [q[0].replace(/[^a-z0-9]+/gi, '').toLowerCase()].concat(S.sitSeen); last = h; run = 0; n++; c -= cost;
              let u = rnd() * 100, e = q[4][q[4].length - 1]; for (const x of q[4]){ u -= x[0]; if (u < 0){ e = x; break; } }
              wait.push({ cost, b: e[1], p: e[2], r, due: h + G.SIT_WAIT[0] + Math.floor(rnd() * (G.SIT_WAIT[1] - G.SIT_WAIT[0] + 1)) }); }
            else { const l = G.availableOffers().filter(x => x.o.kind === 'treat');
              if (l.length){ const o = G.drawOffer(l), d = G.rollRank(G.rankRange(o.price, pts, o)); last = h; run = 0; n++; c -= o.price; pts += d; got += d / gap; big = Math.max(big, d / gap); } } }
          if (h % 75 === 0 && !(r <= 1 && c < G.BILLS_FREE_UNDER)) c = Math.max(0, c - ((L.roomComp || L.comped ? 0 : L.room * (L.roomRate || 1)) + (L.comped ? 0 : L.meals.reduce((a, x) => a + x, 0) / 3)) * (1 - (L.comp || 0)));
          if (pts >= G.LEVELS[r + 1].at){ hands.push(h); break; } } }
      hands.sort((a, b) => a - b); const m = hands.reduce((a, x) => a + x, 0) / hands.length;
      return [G.LEVELS[r].name.padEnd(10), 'hands', Math.round(m), 'broke%', (100 * broke / N).toFixed(1), 'offers', (n / N).toFixed(1), 'points each %', (100 * got / n).toFixed(2), 'biggest %', (100 * big).toFixed(0), 'drops', (down / N).toFixed(2)]; });
  }, [how, N, CHIPS, K]);
  await b.close(); console.log(how); out.forEach(x => console.log(x.join(' '))); console.log('hands in all', out.reduce((a, x) => a + x[2], 0));
};
(async () => { if (!process.env.SAYNO) await arm('old'); await arm(process.env.SAYNO ? 'no' : 'sit'); })();
