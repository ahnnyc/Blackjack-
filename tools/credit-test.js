// Luxury keeps the casino's credit open: a Shark's marker is offered only with a luxury rental or a home or chef
// owned; a Whale's bigger marker the same way. Giving them up cuts the marker's limit in
// half (it never charges interest: no rate goes up), with a message that says why; getting one back reopens it. Selling the last one
// warns first, and a rental that runs out is offered again. Usage: node tools/credit-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, openCashier, availableOffers, creditWatch, fenceOffer, OFFERS, cardLimit, cardRate, fenceSellOffer, handsThisGame, stayAfterHand, debtsAfterHand, get history(){ return history; } };\nRANK_LUCK.roll = () => 2 / 3;   // the rank roll fixed at what offers gave before the range (2026-12-05); tools/rank-range-test.js tests the roll\n";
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
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.fence = true; S.playPres = 70000; S.bankroll = 30000; S.line = { id:'gold', name:'a gold card', limit:50000, rate:0.04 }; S.card = 0; S.deals = {}; S.stash = []; __bj.hideSheets(); __bj.render(); __bj.hideSheets(); });
  // 1. a Shark with no luxury gets no marker offer
  check('noMarkerWithout', !(await offerIds()).includes('marker'), await offerIds());
  // 2. the lease offer says what it does for credit
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'condorent'))); await p.waitForTimeout(900);
  const lease = await sheet(); await shot('1-lease');
  check('leaseSaysCredit', /^Rent a Veer Towers condo for a month \| (?:[^/|]+ \/ )?(?:From Veer Towers at CityCenter\. \/ )?Price: \$3,100 for 30 days\. \/ Your cash: \$[\d,]+\. \/(?: (?:Each day you wait|The price goes up|It was )[^/]+ \/)? • Impresses the casino: gets you (\d+% (to \d+% )?|a little )closer to [A-Za-z ]+, where you can get [^/]+\. \/ • A condo tells the casino you’re a big player, so it may offer you more credit, with no interest\. \/ • Covers your room for 30 days: \$6,000 of bills for \$3,100, saving \$2,900\.( \/ • (Counts as [\d,]+ hands|Opens the )[^/]*)?$/.test(lease || ''), lease);
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(400);
  check('markerOffered', (await offerIds()).includes('marker'), await offerIds());
  await p.evaluate(() => { __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'marker')); }); await p.waitForTimeout(900);
  const mk = await sheet(); await shot('2-marker');
  check('markerSaysWhy', /^Casino marker \| The casino has been watching how you live: a condo at Veer Towers\. It’s offering you credit\. \/ • \$50,000 credit line with no interest and no fee\. \/ • What you borrow is due at the end of the next day \(75 hands a day\), when the casino cashes it from your chips\. \/ • More luxuries raise it\. With a condo and a chef: \$100,000\. \/ • Debt slows your climb to the next rank\./.test(mk || ''), mk);
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(500);
  await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; S.card = 40000; __bj.creditWatch(); });
  check('oneLuxury', (await p.evaluate(() => [__bj.cardLimit(), __bj.cardRate()])).join() === '50000,0', await p.evaluate(() => [__bj.cardLimit(), __bj.cardRate()]));
  // 3. the lease runs out: the casino freezes the marker and says why, then offers the lease again
  await p.evaluate(() => { const S = __bj.S; S.deals.condorent = __bj.handsThisGame(); __bj.creditWatch(); }); await p.waitForTimeout(900);
  const cut = await sheet(); await shot('3-cut');
  check('cutMessage', /^The casino noticed \| Your condo at Veer Towers is gone\. To the casino, that looks like you’re running out of money\./.test(cut || '') && /Your marker drops to \$25,000\. You owe more than that, so no new borrowing until you pay it down\./.test(cut || '') && !/Interest|%/.test(cut || ''), cut);
  check('noLuxury', (await p.evaluate(() => [__bj.cardLimit(), __bj.cardRate()])).join() === '25000,0', await p.evaluate(() => [__bj.cardLimit(), __bj.cardRate()]));
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(900);
  const again = await sheet(); await shot('4-renew');
  check('renewOffered', /^Rent a Veer Towers condo for a month/.test(again || '') && /The casino will raise your credit\./.test(again || ''), again);
  await p.evaluate(() => __bj.hideSheets());
  await p.evaluate(() => { __bj.openCashier('cardH'); document.getElementById('cardStmt').open = true; }); await p.waitForTimeout(400);
  const note = await p.innerText('#cardNote');
  if (shots) { await p.evaluate(() => { const pn = document.querySelector('#cashSheet .panel'); pn.scrollTop = 380; }); await p.waitForTimeout(200); await p.locator('#cashSheet .panel').screenshot({ path: shots + '/cr-5-expenses.png' }); }
  const led = await p.$$eval('#cardLedger .er', rs => rs.map(r => r.innerText.replace(/\n+/g, ' ')));
  check('expensesSaysFrozen', /^Set by your luxuries \(none now\)\. With a condo and a chef: \$100,000\. No interest and no fee\./.test(note) && led[0] === 'Credit limit $25,000' && !led.some(x => /^Interest|fee/i.test(x)) && led.some(x => /^Due after hand [1-9][\d,]*$/.test(x)), [note, led]);
  check('cantBorrowOverLimit', await p.evaluate(() => document.getElementById('cardBorrow').disabled), '');
  await p.evaluate(() => __bj.hideSheets());
  // 4. lease again: the casino reopens it
  await p.evaluate(() => { const S = __bj.S; S.deals.condorent = __bj.handsThisGame() + 4500; __bj.creditWatch(); }); await p.waitForTimeout(900);
  const back = await sheet(); await shot('7-back');
  check('reopened', /^Your credit went up \| The casino sees a condo at Veer Towers\. Your marker is now \$50,000\. With a condo and a chef, it’s \$100,000\.$/.test(back || '') && (await p.evaluate(() => __bj.cardRate())) === 0, back);
  await p.evaluate(() => __bj.hideSheets());
  // 5. a Whale with the bigger marker: since 2026-12-08 it is backed by your things (half what you paid, up to $1,000,000),
  // not your luxuries, so selling the penthouse lowers it to what's left ($0) and no luxury message follows
  await p.evaluate(() => { const S = __bj.S; S.playPres = 300000; S.deals = {}; S.stash = [{ id:'l1', oid:'penthouse', item:'a penthouse', art:'🌆', paid:3000000 }]; S.line = { id:'marker2', name:'a bigger casino marker', limit:1000000, rate:0.03 }; S.card = 0; S.luxN = 1; S.luxSeen = ['a penthouse']; __bj.render(); __bj.hideSheets(); __bj.fenceSellOffer(S.stash[0]); }); await p.waitForTimeout(900);
  const sell = await sheet(); await shot('6-sell');
  check('sellWarns', /The casino will notice\. Selling it lowers your marker to \$0\./.test(sell || '') && (await p.evaluate(() => __bj.cardLimit())) === 1000000, sell);
  await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(1200);
  const sold = await sheet(); await shot('8-sold');
  check('sellFreezes', !/The casino noticed/.test(sold || '') && (await p.evaluate(() => __bj.cardLimit())) === 0, sold);
  await p.evaluate(() => __bj.hideSheets());
  // 6. an old game holding a marker with nothing: the message explains the rule instead of naming something lost
  await p.evaluate(() => { const S = __bj.S; S.playPres = 40000; S.stash = []; S.deals = {}; S.line = { id:'marker', name:'a casino marker', limit:100000, rate:0.03 }; delete S.luxN; delete S.luxSeen; __bj.render(); __bj.hideSheets(); __bj.creditWatch(); }); await p.waitForTimeout(900);
  const old = await sheet();
  check('oldSave', /^The casino noticed \| The casino gives its best credit to players who live the part, and you have no luxuries\./.test(old || ''), old);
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
  // 7. ordinary cards and the open marker never freeze
  await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; S.line = { id:'gold', name:'a gold card', limit:50000, rate:0.04 }; S.card = 0; });
  check('cardsUnaffected', (await p.evaluate(() => [__bj.cardLimit(), __bj.cardRate()])).join() === '50000,0.04', '');
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/cr-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
