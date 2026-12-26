// Shows and treats as they are now (rewritten 2026-12-26: it still tested offers taken out since, and could not fail).
// Every one on sale has a name, a price, a line about it and a picture, and opens with all of them; a Guppy gets only the Las Vegas
// ones and everyone after that only the high life (2026-12-24); nothing taken off sale, nothing to keep and no treasure is ever
// offered (2026-12-16); No thanks costs nothing; buying takes the price once, counts toward the rank and leaves nothing to keep.
// Usage: node tools/treats-test.js [shotsdir]
const { chromium } = require('playwright'); const shots = process.argv[2];
const HOOK = 'window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, fenceOffer, OFFERS, availableOffers, stashList, rawPres, rankNo, LEVELS, money };';
const URL = require('./page')('treat-page.html', { hook: HOOK, cover: true });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(URL); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; __bj.hideSheets(); });

  // every show and treat on sale is complete, and there are plenty for a Guppy and for everyone after
  const sale = await p.evaluate(() => __bj.OFFERS.filter(o => o.kind === 'treat' && !o.retired).map(o => ({ id: o.id, vegas: !!o.vegas, ok: !!(o.name && o.blurb && o.art && o.price > 0) })));
  check('allComplete', sale.every(o => o.ok), sale.filter(o => !o.ok).map(o => o.id));
  check('plentyOnSale', sale.filter(o => o.vegas).length >= 20 && sale.filter(o => !o.vegas).length >= 20, [sale.filter(o => o.vegas).length, sale.filter(o => !o.vegas).length]);

  // who is offered what, at every rank, with a little and with a lot
  const seen = await p.evaluate(() => { const S = __bj.S, was = [S.bankroll, S.presHigh, S.playPres], rows = [];
    __bj.LEVELS.forEach((l, i) => { for (const bank of [3000, 100000, 6000000]){ S.presHigh = 0; S.playPres = l.at; S.bankroll = bank;
      rows.push({ want: i, rank: __bj.rankNo(), bank, offers: __bj.availableOffers().map(x => ({ id: x.o.id, treat: x.o.kind === 'treat', vegas: !!x.o.vegas, bad: !!(x.o.retired || x.o.coll || x.o.excl || x.o.clubOnly) })) }); } });
    [S.bankroll, S.presHigh, S.playPres] = was; return rows; });
  check('everyRankReached', seen.every(r => r.rank === r.want), seen.map(r => [r.want, r.rank]).filter(x => x[0] !== x[1]));
  check('nothingOffSaleOrToKeep', seen.every(r => r.offers.every(o => !o.bad)), seen.flatMap(r => r.offers.filter(o => o.bad).map(o => o.id)));
  const treats = r => r.offers.filter(o => o.treat);
  check('guppyGetsVegas', seen.filter(r => r.rank === 0).every(r => treats(r).length && treats(r).every(o => o.vegas)), seen.filter(r => r.rank === 0).map(r => treats(r).length));
  check('othersGetHighLife', seen.filter(r => r.rank > 0).every(r => treats(r).every(o => !o.vegas)) && seen.filter(r => r.rank === 1).every(r => treats(r).length), seen.filter(r => r.rank > 0).map(r => [r.rank, r.bank, treats(r).length]));

  // each one opens showing its name, its line, its picture, its price on the button and your cash
  const wrong = [];
  for (const { id } of sale){
    const bad = await p.evaluate(id => { const S = __bj.S, was = S.bankroll; S.bankroll = 6000000; __bj.hideSheets(); const o = __bj.OFFERS.find(x => x.id === id); __bj.fenceOffer(o);
      const t = document.getElementById('fenceSheet').textContent, h = document.getElementById('fenceH').textContent, btn = (document.querySelector('#fenceBtns button.take') || document.querySelector('#fenceBtns button') || {}).textContent || '', art = document.getElementById('fenceArt');
      const flat = x => x.replace(/<[^>]+>/g, '').replace(/^(a|an) /, '').toLowerCase(), no = [];
      if (document.getElementById('fenceSheet').hidden) no.push('not shown'); if (flat(h) !== flat(o.title || o.name)) no.push('name: ' + h);
      if (!t.includes(o.blurb)) no.push('line'); if (!btn.includes(__bj.money(o.price))) no.push('price: ' + btn); if (!art.textContent.trim() && !art.children.length) no.push('picture'); if (!t.includes('$6,000,000')) no.push('cash');
      __bj.hideSheets(); S.bankroll = was; return no; }, id);
    if (bad.length) wrong.push([id, ...bad]);
  }
  check('everyOneOpensRight', wrong.length === 0, wrong);

  // No thanks costs nothing; buying takes the price once, counts toward the rank, and leaves nothing to keep
  const st = () => p.evaluate(() => ({ bank: __bj.S.bankroll, spent: __bj.S.spent || 0, stash: __bj.stashList().length, pres: __bj.rawPres() }));
  const open = () => p.evaluate(() => { __bj.S.fenceLast = 1e9; __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'v01')); });
  const price = await p.evaluate(() => __bj.OFFERS.find(o => o.id === 'v01').price);
  const s0 = await st(); await open(); await p.waitForTimeout(700);
  if (shots) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/treat-offer.png' });
  await p.click('#fenceBtns button.pass'); await p.waitForTimeout(600); const s1 = await st();
  check('noThanksIsFree', s1.bank === s0.bank && s1.spent === s0.spent && s1.pres === s0.pres, [s0, s1]);
  await open(); await p.waitForTimeout(700); await p.click('#fenceBtns button.take'); await p.waitForTimeout(1500); const s2 = await st();
  check('bought', s2.bank === s1.bank - price && s2.spent === s1.spent + price && s2.stash === s1.stash && s2.pres > s1.pres, [price, s1, s2]);

  if (errs.length) fails.push('errors');
  console.log(JSON.stringify({ fails, errors: errs, ...out }, null, 1)); await b.close(); process.exit(fails.length ? 1 : 0);
})();
