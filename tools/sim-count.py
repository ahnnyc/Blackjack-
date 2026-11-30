# Card counting on top of sim-loop.py's 'now' game (Mike, 2026-11-30: "Run a simulation of a player using counting the bet").
# STRAT=flat: bets the rank's expected amount every hand (sim-loop's player).
# STRAT=suggest: bets exactly what the Count panel suggests: 1, 2, 4, 6 or 8 x the TABLE MINIMUM by true count.
# STRAT=spread: the rank's expected amount times the same 1-8 multiple (capped at the table maximum).
# Each table deals from its own shoe (same decks and shuffle point as the game: 20 cards or a quarter left); a round
# uses 4-7 cards. A hand's edge is the table's edge plus 0.5% per point of true count (the usual rule of thumb), so this
# models counting rather than playing every card.
# Three versions (VERSION=now|loop|real):
#  now:  the game as built: credit arrives with rank; the marker (Shark+) needs luxuries; every table pays 3:2;
#        credit 5% a day (marker 3-5%) + 5% withdrawal fee; juice man 4% a hand, rescues +2%/hand, 3 then cut off.
#  loop: as now, but every credit line needs that rank's purchase first (shirt, suit, watch, ring; luxuries from Shark).
#  real: the loop with real casino terms: 1- and 2-deck tables pay 6:5; casino markers charge no interest and no fee;
#        the players club / casino credit lines charge card-like interest (25% a year) plus a 5% cash fee;
#        the juice man charges a real loan shark's 20% a week (a game day = a day).
import random, os, sys
V = os.environ.get('VERSION', 'now'); PLAYERS = int(os.environ.get('PLAYERS', '300')); MAXD = int(os.environ.get('MAXD', '1500'))
H = 150
# per-hand outcomes in bets, basic strategy, 6 decks 3:2 (about -0.45%); blackjack is the +1.5 row
BASE = [(1.5, .045), (2, .058), (1, .3355), (0, .085), (-1, .4295), (-2, .047)]
def table_dist(edge, bj):
    # shift win/loss so the expected value equals edge, with blackjack paying bj
    rows = [(bj if v == 1.5 else v, p) for v, p in BASE]
    ev = sum(v * p for v, p in rows); d = (edge - ev) / 2   # move d from loss to win
    rows = [(v, p + d if v == 1 else p - d if v == -1 else p) for v, p in rows]
    return [v for v, _ in rows], [p for _, p in rows]
TABLES = [(0, 5, 250), (100, 25, 5000), (750, 500, 25000), (7500, 2500, 100000)]   # (hands to open, min, max)
EDGE_NOW = [-0.0050, -0.0045, -0.0025, 0.0000]          # 3:2 everywhere: fewer decks, better odds
EDGE_REAL = [-0.0050, -0.0045, -0.0160, -0.0140]        # 6:5 on 1 and 2 decks costs about 1.4%
ODDS_REAL = V in ('real', 'oddsonly')
DIST = [table_dist(e, 1.2 if (ODDS_REAL and i >= 2) else 1.5) for i, e in enumerate(EDGE_REAL if ODDS_REAL else EDGE_NOW)]
RANKS = [0, 1000, 5000, 10000, 25000, 250000, 5000000]; LEVEL = [5, 10, 25, 50, 250, 2500, 10000]
ROOM = [0, 22, 30, 0, 799, 1500, 0]; MEALS = [25, 25, 45, 95, 500, 1000, 0]; RIDE = [0, 3, 10, 36, 300, 800, 0]
GIFT = [0, 100, 500, 1000, 0, 0, 0]; COVER = 0.75; R = 0.25; DW = 0.5
LIMIT = [2000, 10000, 25000, 50000, 100000, 1000000, 10**12]; RATE = [.05, .05, .05, .04, .03, .03, .02]
GATE_ITEM = [150, 600, 2500, 8000]          # loop: the purchase each credit line needs (Guppy..Swordfish)
SHARK_LIM = [1000, 2500, 10000, 25000, 100000, 1000000, 5000000]
FEE = 0.05
RATEK = float(os.environ.get('RATEK', '1'))   # scales credit interest (cards and markers)
NEW_ITEMS = {4: [15000, 20000, 35000, 50000, 120000], 5: [1500000]} if V == 'items' else {}
def lvl(p):
    r = 0
    for i, a in enumerate(RANKS):
        if p >= a: r = i
    return r
def rent_price(item, rank):
    if rank <= 4: return {'room': 15000, 'ride': 6000, 'meals': 9000}[item]
    daily = {'room': ROOM, 'ride': RIDE, 'meals': MEALS}[item][rank]
    return round(daily * 30 * 0.65, -2)
STRAT = os.environ.get('STRAT', 'flat')
DECKS = [6, 4, 2, 1]
HILO = [(-1 if (c % 13 == 0 or c % 13 >= 9) else (1 if 1 <= c % 13 <= 5 else 0)) for c in range(52)]
CARDS_PER_ROUND = ([4] * 10) + ([5] * 45) + ([6] * 30) + ([7] * 15)
_dist_cache = {}
def dist_for(ti, tc):
    k = (ti, max(-10, min(10, round(tc * 2) / 2)))
    if k not in _dist_cache: _dist_cache[k] = table_dist(EDGE_NOW[ti] + 0.005 * k[1], 1.5)
    return _dist_cache[k]
def units_for(tc): return 8 if tc >= 5 else 6 if tc >= 4 else 4 if tc >= 3 else 2 if tc >= 2 else 1
class Shoe:
    def __init__(self, rnd, d): self.rnd, self.d = rnd, d; self.new()
    def new(self):
        self.cards = [c for _ in range(self.d) for c in range(52)]; self.rnd.shuffle(self.cards); self.pos = 0; self.rc = 0
    def tc(self):
        left = len(self.cards) - self.pos
        if left < max(20, len(self.cards) * 0.25): self.new(); left = len(self.cards)
        return round(self.rc / max(left / 52, 0.5), 1)
    def play_round(self):
        k = self.rnd.choice(CARDS_PER_ROUND)
        for c in self.cards[self.pos:self.pos + k]: self.rc += HILO[c]
        self.pos += k
def attempt(rnd, cap):
    shoes = {}
    chips = 1000.0; play = 0.0; things = 0.0; h = 0; card = 0.0; shark = 0.0; peak = 0; gifted = 0; daybet = 0.0
    until = {'room': -1, 'ride': -1, 'meals': -1}; limo = False; marker = 0; bought = set(); rescues = 0; nextcut = 0
    while h < cap * H:
        debt = card + shark
        pres = play + max(0, things - debt) - DW * max(0, debt - things); rank = lvl(pres)
        while gifted < rank: gifted += 1; chips += GIFT[gifted]
        peak = max(peak, rank); L = LEVEL[rank]; day = h // H
        # loop: buy this rank's item before credit is offered (keep 40 bets in hand)
        if V in ('loop', 'real', 'oddsonly', 'items'):
            for r in range(min(rank, 3) + 1):
                if r not in bought and chips >= GATE_ITEM[r] + 40 * L: chips -= GATE_ITEM[r]; things += GATE_ITEM[r]; bought.add(r)
        for rr, prices in NEW_ITEMS.items():
            if rank >= rr:
                for i, pr in enumerate(prices):
                    key = (rr, i)
                    if key not in bought and chips >= pr + 40 * L: chips -= pr; things += pr; bought.add(key)
        if rank >= 5 and not limo and chips >= 400000 + 40 * L: chips -= 400000; things += 400000; limo = True
        if 4 <= rank < 6:
            for it in ('ride', 'meals', 'room'):
                if it == 'ride' and limo: continue
                if until[it] <= day:
                    pr = rent_price(it, rank)
                    if chips >= pr + 40 * L: chips -= pr; until[it] = day + 30
        have = {'room': until['room'] > day, 'ride': until['ride'] > day or limo, 'meals': until['meals'] > day}
        n = sum(have.values())
        # credit available
        if peak < 4:
            if V in ('loop', 'real', 'oddsonly', 'items'):
                ok = [r for r in range(peak + 1) if r in bought]
                cl = max(ok) if ok else -1
            else: cl = peak
            lim = LIMIT[cl] if cl >= 0 else 0; rate = RATE[cl] if cl >= 0 else 0
            if V == 'real': rate = 0.25 / 365
            fee = FEE
        elif peak < 6:
            tier = 5 if peak >= 5 else 4
            if n >= 1: marker = max(marker, tier)
            if marker == 0:
                base = 3 if (V == 'now' or 3 in bought) else max([r for r in bought if isinstance(r, int)] or [-1])
                lim = LIMIT[base] if base >= 0 else 0; rate = RATE[base] if base >= 0 else 0; fee = FEE
                if V == 'real': rate = 0.25 / 365
            else:
                full = LIMIT[marker]; lim, rate = {0: (full * .25, .05), 1: (full * .5, .04), 2: (full * .75, .035), 3: (full, .03)}[n]
                fee = FEE
                if V == 'real': rate = 0.0; fee = 0.0
        else:
            lim = LIMIT[6]; rate = 0.0 if V == 'real' else RATE[6]; fee = 0.0 if V == 'real' else FEE
        # pick the best table you can sit at
        tot = h
        # sit where your rank's bet fits (the climb needs the volume); among those, the best odds
        can = [i for i, (need, mn, mx) in enumerate(TABLES) if tot >= need and mn <= L and chips >= mn]
        fit = [i for i in can if TABLES[i][2] >= L] or can or [0]
        ti = max(fit, key=lambda i: (EDGE_OF[i], TABLES[i][2]))
        mn, mx = TABLES[ti][1], TABLES[ti][2]
        shoe = shoes.get(ti) or shoes.setdefault(ti, Shoe(rnd, DECKS[ti])); tc = shoe.tc(); u = units_for(tc)
        base = max(mn, min(L, mx))
        bet = base if STRAT == 'flat' else max(mn, min(mx, u * mn)) if STRAT == 'suggest' else max(mn, min(mx, u * base))
        if chips < bet:
            room = lim - card
            take = min(room / (1 + fee), bet * 40)
            if take >= bet: card += take * (1 + fee); chips += take
            else:
                sl = (0 if rescues >= 3 else SHARK_LIM[rank]) - shark
                take = min(sl, bet * 40)
                if take < bet: return 'broke', h / H, peak
                if shark == 0: nextcut = h + 5
                shark += take; chips += take
        vals, wts = dist_for(ti, tc); shoe.play_round()
        chips += rnd.choices(vals, wts)[0] * bet; play += R * bet; h += 1; daybet += bet
        # the juice man's cut every 5 hands
        if shark > 0 and h >= nextcut:
            per5 = (0.20 * 5 / (7 * H)) if V == 'real' else (0.20 + 0.10 * rescues)
            cut = shark * per5
            if chips >= cut: chips -= cut
            elif rescues < 3: shark += cut; rescues += 1
            else: return 'broke', h / H, peak
            nextcut = h + 5
        if h % H == 0:
            rated = daybet / H >= L
            cost = (0 if have['room'] else ROOM[rank]) + (0 if have['meals'] else MEALS[rank]) + (0 if have['ride'] else RIDE[rank])
            chips -= cost * (1 - COVER if (rated and rank >= 4) else 1); daybet = 0
            card *= 1 + rate * RATEK
            # pay the juice man first, then the card, keeping 80 bets
            for who in ('shark', 'card'):
                spare = chips - bet * 80
                if spare > 0:
                    if who == 'shark' and shark > 0: p = min(shark, spare); shark -= p; chips -= p
                    if who == 'card' and card > 0: p = min(card, spare); card -= p; chips -= p
            if chips < 0: return 'broke', h / H, peak
        if lvl(play + max(0, things - card - shark) - DW * max(0, card + shark - things)) == 6: return 'super', h / H, 6
    return 'slow', cap, peak
EDGE_OF = EDGE_REAL if ODDS_REAL else EDGE_NOW
names = ['Guppy', 'Minnow', 'Barracuda', 'Swordfish', 'Shark', 'Whale', 'Super Whale']
rnd = random.Random(int(os.environ.get("SEED", "11"))); totals = []; ok = 0; att = 0; ends = {}
for _ in range(PLAYERS):
    tot = 0
    while tot < MAXD:
        k, t, pk = attempt(rnd, MAXD - tot); tot += t; att += 1
        if k == 'super': ok += 1; break
        ends[names[pk]] = ends.get(names[pk], 0) + 1
    totals.append(min(tot, MAXD))
s = sorted(totals); q = lambda p: round(s[int(p * (len(s) - 1))])
never = sum(1 for x in totals if x >= MAXD)
hrs = lambda d: round(d * H * 6.2 / 3600)
print(f"{STRAT:7}: starts that reach Super Whale {100*ok/att:3.0f}%  | game days median {q(.5)} (~{hrs(q(.5))} h of play; fast tenth {q(.1)}, slow tenth {q(.9)}) | never within {MAXD} days {100*never/PLAYERS:.0f}% | failed starts ended at {ends}")
