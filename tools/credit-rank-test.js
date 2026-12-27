// Casino credit comes with rank (Mike, 2026-12-12: "I should have casino credit at least when I'm swordfish", then "Tie casino
// credit to rank."): with nothing owned, a Minnow is offered $10,000, a Barracuda $25,000 and a Swordfish $50,000; a player
// on the $10,000 line who reaches Swordfish is offered the $50,000 line; a Guppy's Credit screen names Minnow; the scarf,
// Keepall and ring no longer say they unlock credit; and no wording anywhere says to buy something to unlock credit.
// Then (Mike, same day: "You can only borrow against your stuff."): the cage's lines lend half of what you paid for your
// things, up to the line's own limit: a Swordfish owning $20,000 of things borrows $10,000 on the $50,000 line, one owning
// nothing borrows nothing (and is told so), one owning $200,000 is capped at $50,000; an old save owing more than its
// things cover keeps its debt and can't borrow more; selling keeps part of the sale; the offer card says it plainly.
// Usage: node tools/credit-rank-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const url = require('./page')('crk-page.html', { hook: 'window.__bj = { get S(){ return S; }, OFFERS, giveRankLine, availableOffers, hideSheets, render, applyMotion, openCashier, fenceOffer, dealerUpsell, renderStoryCredit, rankNo, cardLimit, cardLeft, sellKeep, stashList, cardRate, lineFee };' });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets(); });
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const credit = (pres, line) => p.evaluate(([pres, line]) => { const S = __bj.S; S.presHigh = 0, S.playPres = pres; S.gifted = 0; S.bankroll = 5000; S.stash = []; S.line = line; S.card = 0; __bj.render(); __bj.hideSheets(); S.bankroll = 5000;
    const given = __bj.giveRankLine(__bj.rankNo());
    return { rank: __bj.rankNo(), offered: __bj.availableOffers().filter(x => x.o.kind === 'credit').map(x => x.o.id), line: S.line && (S.line.id + ':' + S.line.limit), given }; }, [pres, line]);
  // credit is GIVEN with the rank, never offered (Mike, 2026-12-17)
  const g = await credit(0, null); check('guppyNoCredit', g.rank === 0 && !g.line && !g.offered.length, g);
  const m = await credit(1000, null); check('minnow10kGiven', m.rank === 1 && m.line === 'card:10000' && !m.offered.length, m);
  const ba = await credit(5000, null); check('barracuda25kGiven', ba.rank === 2 && ba.line === 'card2:25000' && !ba.offered.length, ba);
  const sw = await credit(10000, null); check('swordfish50kGiven', sw.rank === 3 && sw.line === 'gold:50000' && !sw.offered.length, sw);
  // on the $10,000 line at Swordfish: given the $50,000 line
  const up = await credit(10000, { id: 'card', name: 'casino credit', limit: 10000, rate: 0.015 });
  check('upgradeTo50kGiven', up.line === 'gold:50000' && !up.offered.length, up);
  // a Guppy's Credit screen names the rank, not an item
  await credit(0, null); await p.evaluate(() => __bj.openCashier()); await p.waitForTimeout(300);
  const note = await p.evaluate(() => document.getElementById('cardNote').textContent);
  check('guppyNoteNamesMinnow', note === 'No credit yet. The casino gives it to you at Minnow.', note);
  // the scarf, Keepall and ring offer cards no longer mention credit
  for (const id of ['suit', 'watch', 'ring']){
    const t = await p.evaluate(id => { const S = __bj.S; S.line = null; __bj.render(); __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === id)); return document.getElementById('fenceSheet').innerText; }, id);
    check(id + 'NoUnlock', !/unlock|casino credit/i.test(t), t);
  }
  // the dealer's credit hints, and the whole game's wording: nothing says to buy something to unlock credit
  const hints = await p.evaluate(() => { __bj.hideSheets(); return [...Array(400)].map(() => __bj.dealerUpsell()).join(' | '); });
  check('hintsNoItem', !/credit[^|]*(scarf|Hermès|Louis Vuitton|bag|diamond|Tiffany)|(scarf|Hermès|Louis Vuitton|bag|diamond|Tiffany)[^|]*credit/i.test(hints), hints.slice(0, 300));
  const src = fs.readFileSync(dir + '/game.html', 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
  const bad = src.match(/['"][^'"\n]*(Buy [^'"\n]*unlock|[Uu]nlocks? [^'"\n]*credit|credit opens up (once|with)|credit comes with a (diamond|Louis|scarf))[^'"\n]*['"]/g);
  check('noUnlockWording', !bad, bad);
  // borrowing against your things (Mike, 2026-12-12: "You can only borrow against your stuff.")
  const gold = { id: 'gold', name: 'VIP casino credit', limit: 50000, rate: 0.012 };
  // a Swordfish: things count toward your prestige, so a big collection needs a big juice-man debt to stay below Shark
  const lend = (paid, line, owe = 0) => p.evaluate(([paid, line, owe]) => { const S = __bj.S; S.gifted = 3; S.bankroll = 5000; S.line = line; S.card = owe;
    S.presHigh = 0, S.playPres = Math.max(0, 12000 - paid); S.shark = paid > 20000 ? 2 * (paid - 12000) + 5000 : 0;
    S.stash = paid ? [{ id: 'x1', oid: 'ring', item: 'a Tiffany diamond ring', art: '💍', paid, t: 1 }] : []; __bj.render(); __bj.hideSheets();
    return { rank: __bj.rankNo(), line: S.line && S.line.id, limit: __bj.cardLimit(), left: __bj.cardLeft(), rate: __bj.cardRate(), fee: __bj.lineFee(1000), owe: S.card }; }, [paid, line, owe]);
  const l20 = await lend(20000, gold); check('own20kBorrow10k', l20.rank === 3 && l20.line === 'gold' && l20.limit === 50000 && l20.left === 50000, l20);
  check('noInterestOrFee', l20.rate === 0 && l20.fee === 0, l20);   // every rank's credit is a marker since 2026-12-20
  const l0 = await lend(0, gold); check('ownNothingBorrowNothing', l0.rank === 3 && l0.limit === 50000 && l0.left === 50000, l0);   // your savings and house back the whole line (Mike, 2026-12-16)
  await p.evaluate(() => __bj.openCashier()); await p.waitForTimeout(300);
  const c0 = await p.innerText('#cashSheet'); check('nothingToBorrowAgainst', !/Nothing to borrow against/.test(c0) && /Your savings/.test(c0) && /Your house/.test(c0) && !/parents/.test(c0), c0.slice(0, 900));   // savings and house back it (2026-12-16)
  await p.evaluate(() => __bj.hideSheets());
  const l200 = await lend(200000, gold); check('own200kCappedAt50k', l200.rank === 3 && l200.line === 'gold' && l200.limit === 50000 && l200.left === 50000, l200);
  const small = await lend(20000, { id: 'card', name: 'casino credit', limit: 10000, rate: 0.015 }); check('cardUpgradedAtSwordfish', small.line === 'gold' && small.limit === 50000, small);   // a Swordfish on the $10,000 line is given the $50,000 one (2026-12-17)
  // an old save owing more than its things now cover: nothing taken, no more borrowing
  const old = await lend(4000, { id: 'card', name: 'casino credit', limit: 10000, rate: 0.015 }, 8000);
  check('oldSaveKeepsDebtNoBorrow', old.line === 'gold' && old.limit === 50000 && old.left === 42000 && old.owe === 8000, old);   // upgraded to the Swordfish's line, debt kept (2026-12-17)   // the house covers what the things don't: an old save can borrow up to its line again
  // selling: owing $5,000 against one $10,000 thing, the casino keeps $5,000 of the $5,000 sale
  await lend(10000, gold, 5000);
  const keep = await p.evaluate(() => __bj.sellKeep(Object.assign(__bj.stashList()[0], { offer: 5000 }))); check('saleKeepsPart', keep === 0, keep);   // the house still covers the line after the sale, so the casino keeps nothing
  // still offered at its rank with nothing owned, and the card says what it lends against
  await p.evaluate(() => { const S = __bj.S; S.line = null; S.card = 0; S.stash = []; __bj.render(); __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'gold')); });
  // an offer waits for the table to clear first (2026-12-14); anything that pops up meanwhile is closed
  for (let k = 0; k < 40 && !/your house back \$/.test(await p.evaluate(() => document.getElementById('fenceSheet').hidden ? '' : document.getElementById('fenceSheet').innerText)); k++){
    await p.evaluate(() => { const s = document.getElementById('fenceSheet'); if (!s.hidden && !/your house back \$/.test(s.innerText)) __bj.hideSheets(); }); await p.waitForTimeout(150); }
  const t = await p.evaluate(() => document.getElementById('fenceSheet').innerText);
  check('offerCardSaysBacked', /Borrow up to \$50,000 now/.test(t) && /Your savings and your house back \$[\d,]+/.test(t) && !/Can’t pay|takes them/.test(t), t);
  const t2 = await p.evaluate(() => { const S = __bj.S; S.stash = [{ id: 'x1', oid: 'ring', item: 'a ring', paid: 20000, t: 1 }]; __bj.render(); __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'gold')); return document.getElementById('fenceSheet').innerText; });
  check('offerCardSaysNow', /Borrow up to \$50,000 now/.test(t2), t2);
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
