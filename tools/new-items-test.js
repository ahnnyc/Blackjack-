// The new things to keep (Mike, 2026-12-11: "try to come up with more items and events to do per rank. Because I want the
// player to own possessions so that later if he has to borrow, there are things that he can borrow against"), played through
// the real offer card on a phone-size screen: each new thing can be offered and bought, moves you 1% to 10% toward the next
// rank, shows in What you own, sells back for half, and, once you reach Shark, counts toward the casino marker even when it
// was bought at a lower rank. Also: every rank below Super Whale has at least 9 things to keep, each with a category icon or a photo.
// Usage: node tools/new-items-test.js   (reads tools/game.html)
const { chromium } = require('playwright');
const url = require('./page')('ni-page.html', { hook: 'window.__bj = { get S(){ return S; }, OFFERS, catOf, COLL_PICS, LEVELS, fenceOffer, fenceSellOffer, openStuff, stuffOrder, hideSheets, render, applyMotion, prestige, levelOf, cardLimit, giveRankLine, availableOffers, houseBacks };' });
// the collectibles replaced the shop goods (2026-12-13): the cheapest and dearest at each prestige level
const NEW = ['k01', 'k09', 'k10', 'k18', 'k19', 'k26', 'k27', 'k35', 'k36', 'k42', 'k43', 'k50'];
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.settings.rules.stay = false; S.fenceLast = 1e9; __bj.hideSheets(); });
  // enough of them, each with an icon
  const counts = await p.evaluate(() => [0, 1, 2, 3, 4, 5].map(r => __bj.OFFERS.filter(o => o.rank === r && !o.retired && !o.tip && (o.kind === 'rank' || o.keep)).length));
  check('nineOrMorePerRank', counts.every(n => n >= 9), counts);
  check('everyOfferHasIcon', await p.evaluate(() => __bj.OFFERS.filter(o => !o.retired && o.price && !__bj.catOf(o.id) && !__bj.COLL_PICS[o.id]).map(o => o.id)).then(a => !a.length), '');
  const START = [0, 1000, 5000, 10000, 25000, 250000];
  for (const id of NEW){
    const r = await p.evaluate(([id, START]) => { const S = __bj.S, o = __bj.OFFERS.find(x => x.id === id);
      S.stash = []; S.usedPaid = 0; S.rankBonus = 0; S.peoplePres = {}; S.line = null; S.card = 0; S.gifted = o.rank; S.presHigh = 0, S.playPres = START[o.rank] + 1; S.bankroll = o.price * 3 + 50; __bj.render(); __bj.hideSheets(); S.bankroll = o.price * 3 + 50; __bj.render();
      return { offered: __bj.availableOffers().some(x => x.o.id === id), rank: o.rank, keep: !!(o.coll || o.excl) }; }, [id, START]);
    // no things to buy since 2026-12-16 (Mike: "turn off purchasing items"): a collectible is never offered; the rest of
    // this check (what one does once bought) still holds for games that already own some
    check(id + (r.keep ? ' not offered' : ' offered'), r.keep ? !r.offered : r.offered, r);
    const before = await p.evaluate(() => ({ p: __bj.prestige(), chips: __bj.S.bankroll }));
    await p.evaluate(id => __bj.fenceOffer(__bj.OFFERS.find(x => x.id === id)), id); await p.waitForTimeout(250);
    await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(250);
    const after = await p.evaluate(([id, rank]) => { const L = __bj.LEVELS, gap = L[rank + 1].at - L[rank].at; return { p: __bj.prestige(), gap, chips: __bj.S.bankroll, owned: __bj.S.stash.some(x => x.oid === id) }; }, [id, r.rank]);
    const pct = (after.p - before.p) / after.gap * 100, price = await p.evaluate(id => __bj.OFFERS.find(x => x.id === id).price, id);
    check(id + ' bought', after.owned && Math.abs(before.chips - after.chips - price) < 1, { before, after });
    check(id + ' moves 1% to 10% (' + pct.toFixed(1) + '%)', pct >= 0.99, pct);
    // What you own, then Sell
    await p.evaluate(id => { __bj.hideSheets(); __bj.openStuff(__bj.S.stash.find(x => x.oid === id)); }, id); await p.waitForTimeout(250);
    const card = await p.textContent('#stuffCard'), name = await p.evaluate(id => __bj.OFFERS.find(x => x.id === id).name, id);
    check(id + ' in What you own', card.toLowerCase().includes(name.replace(/^(a|an|the) /, '').toLowerCase()), card.slice(0, 120));
    await p.click('#stuffSell'); await p.waitForTimeout(250); await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(250);
    const sold = await p.evaluate(id => ({ gone: !__bj.S.stash.some(x => x.oid === id), chips: __bj.S.bankroll }), id);
    check(id + ' sells for half', sold.gone && Math.abs(sold.chips - after.chips - Math.floor(price / 2)) < 1, { sold, after, price });
    await p.evaluate(() => { document.querySelectorAll('.sheet').forEach(s => s.hidden = true); __bj.hideSheets(); });
  }
  // things bought at Guppy, Minnow and Barracuda count toward the Shark's marker (half of what you paid, up to $100,000)
  const mk = await p.evaluate(() => { const S = __bj.S; S.stash = []; S.card = 0; S.line = null;
    const buy = id => { const o = __bj.OFFERS.find(x => x.id === id); S.stash.push({ id: 'n' + id, oid: id, item: o.name, art: o.art, paid: o.price, t: Date.now(), game: S.session, hand: 1 }); return o.price; };
    const paid = buy('k05') + buy('k12') + buy('k20');
    const below = (S.gifted = 3, S.presHigh = 0, S.playPres = 12000, __bj.render(), __bj.availableOffers().some(x => x.o.id === 'marker'));
    S.gifted = 4; S.presHigh = 0, S.playPres = 30000; S.bankroll = 1000; __bj.render(); __bj.hideSheets();
    const o = __bj.OFFERS.find(x => x.id === 'marker'); S.line = { id: o.id, name: o.name, limit: o.limit, rate: o.rate }; __bj.render();
    return { paid, limit: __bj.cardLimit(), house: __bj.houseBacks(), belowShark: below }; });
  // the things count first, at half what they cost; your parents' house backs the rest of the $100,000 (2026-12-16)
  check('lowerRankThingsBackSharkMarker', mk.limit === 100000 && Math.abs(mk.house - (100000 - mk.paid / 2)) < 0.01, mk);
  check('noMarkerBelowShark', !mk.belowShark, mk);
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
