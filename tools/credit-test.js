// The casino's credit from Shark up (Mike, 2026-12-08: "why don't we apply the same rules for borrowing to the shark
// status as well?", then "Yes, cap the Shark at $100,000"): every marker is backed by your things, half of what you paid
// for them, capped at $100,000 for a Shark and $1,000,000 for a Whale. Condos and chefs no longer set it, and no marker
// replaces credit it would lower. Also the day's interest and the juice man's messages. Usage: node tools/credit-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, giveRankLine, cardLeft, hideSheets, render, applyMotion, openCashier, availableOffers, creditWatch, fenceOffer, OFFERS, cardLimit, cardRate, fenceSellOffer, handsThisGame, stayAfterHand, debtsAfterHand, get history(){ return history; } };\nRANK_LUCK.roll = () => 2 / 3;   // the rank roll fixed at what offers gave before the range (2026-12-05); tools/rank-range-test.js tests the roll\n";
fs.writeFileSync(dir + '/cr-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;").replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/cr-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  const shot = async n => { if (shots && await p.isVisible('#fenceSheet')) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/cr-' + n + '.png' }); };
  const offerIds = () => p.evaluate(() => __bj.availableOffers().map(x => x.o.id));
  await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.fence = true; S.presHigh = 0, S.playPres = 70000; S.bankroll = 30000; S.line = { id:'gold', name:'a gold card', limit:50000, rate:0.04 }; S.card = 0; S.deals = {}; S.stash = []; __bj.hideSheets(); __bj.render(); __bj.hideSheets(); });
  const things = paid => p.evaluate(paid => { const S = __bj.S; S.stash = paid.map((v, i) => ({ id: 'k' + i, oid: 'x' + i, item: 'thing ' + i, art: '🎁', paid: v })); __bj.render(); }, paid);
  // 1. a Shark holding the $50,000 gold card and owning $60,000 of things: since 2026-12-12 the gold card lends only
  // against your things too ($30,000 here), so the marker lends at least as much, with no interest, and replaces it
  await things([60000]);
  check('goldBacked', (await p.evaluate(() => __bj.cardLimit())) === 50000,   /* your things back $30,000, the house the rest (2026-12-16) */ await p.evaluate(() => __bj.cardLimit()));
  const kept = await p.evaluate(() => { const t = __bj.giveRankLine(4); return { t, line: __bj.S.line.id, limit: __bj.cardLimit() }; });
  check('noDowngrade', kept.t !== '' && kept.line === 'marker' && kept.limit === 100000 && /your parents’ house, which covers \$70,000 of it/.test(kept.t), kept);
  check('noMarkerOfferWhenSmaller', !(await offerIds()).includes('marker'), await offerIds());
  // 2. owning more: the marker is offered, and it says how it works
  await p.evaluate(() => { __bj.S.line = { id:'gold', name:'a gold card', limit:50000, rate:0.04 }; });
  await things([150000]);
  check('markerOffered', (await offerIds()).includes('marker'), await offerIds());
  await p.evaluate(() => { __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'marker')); }); await p.waitForTimeout(900);
  const mk = await sheet(); await shot('2-marker');
  check('markerSaysWhy', /^Casino marker \| ◆ \/ .* \/ CREDIT LINE \/ \$100,000 \/ INTEREST \/ None \/ WHAT YOU GET \/ No cash fee either \/ Due by the end of the next day, taken from your chips \/ Your parents’ house backs \$25,000 of it\. If you can’t pay, the casino takes it, and the game is over/.test(mk || '') && !/luxur|condo|chef/i.test(mk || ''), mk);
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(500);
  await p.evaluate(() => __bj.hideSheets());
  check('sharkHalf', (await p.evaluate(() => [__bj.S.line.id, __bj.cardLimit(), __bj.cardRate()])).join() === 'marker,100000,0', await p.evaluate(() => [__bj.S.line.id, __bj.cardLimit(), __bj.cardRate()]));
  // 3. capped at $100,000 however much you own
  await things([150000, 3000000]);
  check('sharkCapped', (await p.evaluate(() => __bj.cardLimit())) === 100000, await p.evaluate(() => __bj.cardLimit()));
  // 4. a condo no longer promises credit, and losing one says nothing about it
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'condorent'))); await p.waitForTimeout(900);
  const lease = await sheet(); await shot('1-lease');
  check('leaseNoCredit', /^Rent a Veer Towers condo/.test(lease || '') && !/credit|big player/i.test(lease || ''), lease);
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(500); await p.evaluate(() => __bj.hideSheets());
  const before = await p.evaluate(() => __bj.cardLimit());
  await p.evaluate(() => { const S = __bj.S; S.deals.condorent = __bj.handsThisGame(); __bj.creditWatch(); }); await p.waitForTimeout(900);
  const cut = await sheet();
  check('noLuxuryMessage', !/The casino noticed|Your credit went up/.test(cut || '') && (await p.evaluate(() => __bj.cardLimit())) === before, cut);
  await p.evaluate(() => __bj.hideSheets());
  // 5. the credit screen says what sets it
  await p.evaluate(() => { __bj.openCashier('cardH'); }); await p.waitForTimeout(400);
  const note = await p.innerText('#cardNote');
  check('screenSays', /^You can borrow up to \$100,000: half of what your things are worth, and your parents’ house backs the rest\. No interest, no fee\. Due at the end of tomorrow \(75 hands a day\)\. The casino takes it from your chips\./.test(note) && !/luxur/i.test(note), note);
  await p.evaluate(() => __bj.hideSheets());
  // 6. the Whale's marker at rank-up: same rule, bigger cap
  const whale = await p.evaluate(() => { const t = __bj.giveRankLine(5); return { t, line: __bj.S.line.id, limit: __bj.cardLimit() }; });
  check('whaleRankUp', whale.line === 'marker2' && whale.limit === 1000000 && /<b>\$1,000,000<\/b> to borrow, with no interest, due at the end of the next day\. It’s backed by your things\./.test(whale.t), whale);
  await p.evaluate(() => __bj.hideSheets());
  // the day's interest gets its own message
  await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S, H = __bj.history; S.line = { id:'gold', name:'a gold card', limit:50000, rate:0.04 }; S.card = 10000; S.settings.rules.stay = false;
    const last = H[H.length - 1] || { s: S.session, t: Date.now() }; while (H.filter(r => r.s === S.session).length < 75) H.push({ ...last, s: S.session, t: Date.now() }); S.staySeen = 74; __bj.stayAfterHand(); });
  await p.waitForTimeout(1200);
  const intr = (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  if (shots && intr) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/cr-9-interest.png' });
  check('interestMessage', /^End of day 1 \| Interest on your gold card: \$400 \(4% of the \$10,000 you owe\), added to what you owe\. You now owe \$10,400\.$/.test(intr || ''), intr);
  await p.evaluate(() => __bj.hideSheets());
  // the juice man's cut gets its own message
  await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; S.shark = 10000; S.bankroll = 50000; S.sharkNext = __bj.handsThisGame(); S.debtSeen = -1; __bj.debtsAfterHand(); });
  await p.waitForTimeout(1200);
  const vig = (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  if (shots && vig) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/cr-10-vig.png' });
  check('juiceManMessage', /^The juice man \| He took his \$[\d,]+ interest from your chips\.$/.test(vig || ''), vig);
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.shark = 0; });
  // 7. ordinary cards keep their own limit and interest
  await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; S.line = { id:'gold', name:'a gold card', limit:50000, rate:0.04 }; S.card = 0; });
  check('cardsUnaffected', (await p.evaluate(() => [__bj.cardLimit(), __bj.cardRate()])).join() === '50000,0.04', '');
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/cr-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
