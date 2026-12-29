// Tables open by rank (Mike, 2026-12-03: "make rank open the bigger tables"): 4 decks at Minnow, 2 decks at Swordfish,
// 1 deck at Whale; drop below a table's rank and you're moved down after the hand. Starting over loses everything (a
// standing rule). You also need a table's minimum in chips to sit, and falling below it asks you to borrow or move down.
// The 6-deck table is $25 to $250 ($5 to $250 until 2026-12-19). Usage: node tools/buyin-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, get history(){ return history; }, hideSheets, render, applyMotion, openTables, moveTo, tableNo, tablesAfterHand, canSit, migrate, TABLES, newGame, maxBet, fenceOffer, OFFERS, brokeAfterHand, stashList };\nRANK_LUCK.roll = () => 2 / 3;   // the rank roll fixed at what offers gave before the range (2026-12-05); tools/rank-range-test.js tests the roll\n";
fs.writeFileSync(dir + '/bi-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/bi-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const rows = () => p.$$eval('#tablesList .trow', rs => rs.map(r => r.innerText.replace(/\n+/g, ' / ')));
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  // play one hand with a given bet (stand on everything), answering any pop-ups
  const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
  const playHand = async (bet) => {
    await p.evaluate(b => { __bj.hideSheets(); const S = __bj.S; S.bet = b; __bj.render(); }, bet);
    await p.click('#actions .betrow button:first-child');
    for (let i = 0; i < 300; i++) {
      const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (labels.some(isChip) || labels.includes('Borrow')) break;
      if (!labels.length) { await p.waitForTimeout(40); continue; }
      const pick = ['No insurance', 'No thanks'].find(l => labels.includes(l)) || (labels.includes('Stand') ? 'Stand' : labels[0]);
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
      if (await p.isVisible('#warnOk')) await p.click('#warnOk');
    }
    await p.waitForTimeout(500);
  };
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.fence = false; S.settings.rules.stay = false; __bj.hideSheets(); });
  // a new game: only the 6-deck table, $25 to $250
  check('start', (await p.evaluate(() => [0, 1, 2, 3].map(i => __bj.canSit(i)))).join() === 'true,false,false,false' && (await p.evaluate(() => __bj.maxBet())) === 250, await p.evaluate(() => [[0, 1, 2, 3].map(i => __bj.canSit(i)), __bj.maxBet()]));
  // every hand counts, whatever you bet; no bet is too big to count
  const h0 = await p.evaluate(() => __bj.history.length);
  await playHand(25); await p.evaluate(() => { __bj.S.bankroll = 1000; }); await playHand(250);
  check('everyHandCounts', (await p.evaluate(() => __bj.history.length)) === h0 + 2, [h0, await p.evaluate(() => __bj.history.length)]);
  await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; S.bankroll = 1000; S.bet = 100; __bj.render(); }); await p.waitForTimeout(200);
  check('noBetNote', !(await p.isVisible('#betNote')), '');
  await p.evaluate(() => { __bj.S.bet = 0; __bj.render(); });
  // the Tables screen shows progress
  const pad = n => p.evaluate(n => { const H = __bj.history, last = H[H.length - 1]; while (H.length < n) H.push({ ...last, t: Date.now() }); }, n);
  await pad(70); await p.evaluate(() => { __bj.S.bankroll = 1000; __bj.S.presHigh = 0, __bj.S.playPres = 600; __bj.openTables(); }); await p.waitForTimeout(300);
  const r1 = await rows();
  if (shots) await p.locator('#tablesSheet .panel').screenshot({ path: shots + '/bi-1-tables.png' });
  check('tablesScreen', /^6 decks \/ \$25 to \$250 \/ ✓ YOU’RE HERE$/i.test(r1[0]) && r1[1] === '4 decks / $100 to $5,000 / 🔒 Opens at Minnow. You’re a Guppy.' && /Opens at Swordfish\. You’re a Guppy\./.test(r1[2]) && /Opens at Whale\./.test(r1[3]), r1);
  check('progressBar', (await p.evaluate(() => document.querySelector('#tablesList .trow:nth-child(2) .prog').getAttribute('aria-valuenow'))) === '60', '');
  check('tablesNote', /Bigger tables open as your prestige climbs: the 4-deck at Minnow, the 2-deck at Swordfish, the 1-deck at Whale, and a table of its own at Super Whale and every level after\. Once open, a table stays open if your prestige falls\. Starting over starts everything from zero\./.test(await p.innerText('#tablesNote')), await p.innerText('#tablesNote'));
  // reaching Minnow opens the 4-deck table, with a message
  // the 4-deck table waits for $2,000 (2026-12-26; it was $1,000): $1,999 opens it without moving you, $2,000 moves you
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.bankroll = 1999; S.presHigh = 0; S.playPres = 1000; S.level = 1; S.gifted = 1; __bj.tablesAfterHand(); }); await p.waitForTimeout(800);
  const wait2 = await sheet();
  check('waitsFor2000', /^A new table is open \| .*You’ll be moved there when you have \$2,000, enough for 20 bets\.$/.test(wait2 || '') && (await p.evaluate(() => __bj.tableNo())) === 0, wait2);
  if (shots && wait2) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/bi-2-waits.png' });
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.openSeen = 1; });
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.bankroll = 2000; __bj.S.presHigh = 0, __bj.S.playPres = 1000; __bj.S.level = 1; __bj.S.gifted = 1; __bj.tablesAfterHand(); }); await p.waitForTimeout(800);
  const opened = await sheet();
  if (shots && opened) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/bi-2-opened.png' });
  // with chips for it, you're moved straight there (Mike, 2026-12-02: "Always push to the biggest tables")
  check('openedMessage', /^Moved up \| You’re a Minnow now, so the 4-deck table is open\. You have \$[\d,]+, enough for 20 bets at the 4-deck table, so you’re there now: bets \$100 to \$5,000\./.test(opened || '') && (await p.evaluate(() => __bj.tableNo())) === 1, opened);
  await p.evaluate(() => { __bj.hideSheets(); __bj.openTables(); }); await p.waitForTimeout(300);
  if (shots) await p.locator('#tablesSheet .panel').screenshot({ path: shots + '/bi-3-tables-open.png' });
  check('moveRow', /Move to this table/.test((await rows())[0]) && /YOU’RE HERE/i.test((await rows())[1]), await rows());
  // the 1-deck table: opened at Whale, then losing below $5,000 asks, or moves you down to the best table you can afford
  await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; S.presHigh = 0, S.playPres = 250000; S.level = 5; S.gifted = 5; S.openSeen = 4; S.bankroll = 5000; __bj.moveTo(3); __bj.render(); });
  check('sitOneDeck', (await p.evaluate(() => __bj.tableNo())) === 3, '');
  // short with credit left: asked, not moved (Mike, 2026-12-02; the rest is tools/stay-table-test.js)
  await p.evaluate(() => { const S = __bj.S; S.bankroll = 2000; S.shortAt = null; S.line = { id:'marker2', name:'a bigger casino marker', limit:1e6, rate:0 }; S.card = 0; __bj.tablesAfterHand(); }); await p.waitForTimeout(1200);
  const ask = await sheet();
  check('shortAsks', (await p.evaluate(() => __bj.tableNo())) === 3 && /^Short for this table \| The 1-deck table’s minimum bet is \$5,000\. You have \$2,000/.test(ask || ''), [await p.evaluate(() => __bj.tableNo()), ask]);
  // nothing left to borrow (he always lends since 2026-12-11, so: owing him all he'll lend): cut off as before
  await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; S.shortAt = null; S.shark = 1e7; Object.assign(S, { savings: 0, home: 0, folks: 0, folksLost: true }); __bj.tablesAfterHand(); }); await p.waitForTimeout(1200);
  const cut = await sheet();
  check('cutOff', (await p.evaluate(() => __bj.tableNo())) === 2 && /^Cut off \| The 1-deck table’s minimum bet is \$5,000, and you have less than that, with no one left to lend you enough to stay\. You’re now at the 2-deck table/.test(cut || ''), [await p.evaluate(() => __bj.tableNo()), cut]);
  await p.evaluate(() => { __bj.S.shark = 0; });
  await p.evaluate(() => __bj.hideSheets());
  // out of chips: the message says what leaving town would cost (your prestige and the table it climbs toward first)
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.bankroll = 2; __bj.S.bet = 0; __bj.stashList().push({ id:'t1', oid:'watch', item:'a gold watch', art:'⌚', paid:2500, t:Date.now(), game:__bj.S.session, hand:0 }); __bj.brokeAfterHand(); }); await p.waitForTimeout(900);
  const broke = await sheet();
  check('brokeShowsLoss', /Leave town and you lose: \/ • Your prestige: Whale, on your way to Super Whale, which opens the Super Whale table\. \/ • The 4-deck, 2-deck and 1-deck tables you’ve opened\. \/ • Your stuff: a gold watch\.$/.test(broke || ''), broke);
  await p.evaluate(() => { __bj.hideSheets(); __bj.stashList().length = 0; __bj.S.bankroll = 5000; });
  // starting over loses everything, opened tables included
  await p.evaluate(() => { __bj.newGame(false); }); await p.waitForTimeout(400);
  check('startOverLosesTables', (await p.evaluate(() => [__bj.tableNo(), __bj.canSit(1), __bj.canSit(2), __bj.canSit(3), __bj.S.spent])).join() === '0,false,false,false,0', await p.evaluate(() => [__bj.tableNo(), __bj.canSit(1), __bj.canSit(2), __bj.canSit(3), __bj.S.spent]));
  // part way: a Minnow is told the next table and the rank that opens it
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.presHigh = 0, __bj.S.playPres = 1500; __bj.S.bankroll = 2; __bj.S.bet = 0; __bj.brokeAfterHand(); }); await p.waitForTimeout(900);
  const broke2 = await sheet();
  check('brokeShowsProgress', /Leave town and you lose: \/ • Your prestige: Minnow, on your way to Swordfish, which opens the 2-deck table\. \/ • The 4-deck table you’ve opened\.$/.test(broke2 || ''), broke2);
  if (shots && broke2) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/bi-7-broke.png' });
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.presHigh = 0, __bj.S.playPres = 500; __bj.S.bankroll = 1000; });
  // buying things raises your prestige: a purchase moves you 1% to 10% of the way (Mike, 2026-12-10), so a Guppy just short of
  // Minnow is made one by it, and its offer says it opens the 4-deck table
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.presHigh = 0, __bj.S.playPres = 995; __bj.S.bankroll = 1000; __bj.S.settings.rules.fence = true; __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'suit')); }); await p.waitForTimeout(900);
  const suit = await sheet() + ' ' + await p.innerText('#fenceBtns');   // the price is on the button (2026-12-23)
  check('offerHidesRank', /\$506/.test(suit || '') && /A lot of prestige/.test(suit || '') && !/\d prestige|toward|Makes you|Minnow|\d ?%/.test(suit || ''), suit);   // never how much it adds to your prestige (2026-12-22), only a lot or few (2026-12-26)
  if (shots && suit) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/bi-4-suit.png' });
  await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(500);
  await p.evaluate(() => { __bj.hideSheets(); __bj.openTables(); }); await p.waitForTimeout(300);
  const r4 = await rows();   // $494 left is under the $2,000 that moves you to the 4-deck table (since 2026-12-26), so it opens without moving you
  if (shots) await p.locator('#tablesSheet .panel').screenshot({ path: shots + '/bi-5-bought.png' });
  check('boughtOpens', /(YOU’RE HERE|Move to this table)/i.test(r4[1]) && !/Opens at/.test(r4[1]), r4);
  await p.evaluate(() => __bj.hideSheets());
  // a game saved before this keeps the table it was at; the tables are 6, 4, 2 and 1 deck
  await p.evaluate(() => { const S = __bj.S; S.table = 2; S.settings.decks = 8; __bj.migrate(); });
  check('oldSave', (await p.evaluate(() => [__bj.S.settings.decks, __bj.TABLES.map(t => t.d).join('')])).join() === '2,64211111', await p.evaluate(() => [__bj.S.settings.decks, __bj.TABLES.map(t => t.d).join('')]));
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/bi-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
