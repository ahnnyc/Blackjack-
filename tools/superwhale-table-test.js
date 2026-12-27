// The Super Whale table (Mike, 2026-12-06: "super whale is 5k to 250k"; 2026-12-07: no maximum, minimum $25,000; 2026-12-19: minimum $50,000): a fifth table, single-deck, bets $5,000 to
// $250,000 (no maximum since 2026-12-07), open only at Super Whale, in its own colours, with a $250K chip. Usage: node tools/superwhale-table-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, TABLES, tableOpen, canSit, moveTo, maxBet, minBet, openTables, tableNo, deckTable, rankNo, nextGoal };\n";
fs.writeFileSync(dir + '/sw-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/sw-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const t = await p.evaluate(() => __bj.TABLES.map(x => [x.d, x.min, x.max, x.chips.join('/'), __bj.deckTable(x)]));
  check('tables', t.length === 5 && JSON.stringify(t[4]) === JSON.stringify([1, 50000, 250000, '50000/100000/250000/1000000', 'Super Whale table']) && t[3][4] === '1-deck table', t);
  // no maximum bet at the Super Whale table (Mike, 2026-12-07: "Don't cap limits at super whale", "Just table")
  check('noMax', await p.evaluate(() => __bj.TABLES[4].open === true && __bj.TABLES.slice(0, 4).every(x => !x.open)), true);
  const at = r => p.evaluate(r => { const S = __bj.S; __bj.hideSheets(); S.gifted = r; S.level = r; S.bankroll = 2e6; S.card = 0; S.shark = 0; __bj.render(); return { open: __bj.tableOpen(4), sit: __bj.canSit(4), whale: __bj.tableOpen(3) }; }, r);
  const w = await at(5), sw = await at(6);
  check('onlySuperWhale', !w.open && w.whale && sw.open && sw.sit, { whale: w, superWhale: sw });
  // the tables screen names it and its limits
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.gifted = 5; __bj.S.level = 5; __bj.render(); __bj.openTables(); }); await p.waitForTimeout(300);
  const locked = await p.innerText('#tablesList');
  check('listedLocked', /Super Whale\s+\$50,000/.test(locked) && /Single deck, like the Whale table, with bigger bets\./.test(locked) && /\$50,000 and up, no maximum/.test(locked) && /Opens at Super Whale/.test(locked), locked.replace(/\n+/g, ' / '));
  if (shots) await p.locator('#tablesSheet .panel').screenshot({ path: shots + '/sw-tables.png' });
  check('nextGoal', /opens the Super Whale table/.test(await p.evaluate(() => __bj.nextGoal())), await p.evaluate(() => __bj.nextGoal()));
  // sitting there: limits, chips and its own colours
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.gifted = 6; S.level = 6; S.bankroll = 2e6; __bj.moveTo(4, true); __bj.hideSheets(); __bj.render(); }); await p.waitForTimeout(700);
  const seat = await p.evaluate(() => ({ no: __bj.tableNo(), min: __bj.minBet(), max: __bj.maxBet(), cls: document.documentElement.className, chips: [...document.querySelectorAll('#chips .chip')].map(c => c.textContent.trim()), limits: document.getElementById('limitsV').textContent,
    felt: getComputedStyle(document.documentElement).getPropertyValue('--felt').trim() }));
  check('seated', seat.no === 4 && seat.min === 50000 && seat.max === Infinity && /\bt3\b/.test(seat.cls) && /\bt4\b/.test(seat.cls) && seat.felt === '#4b2380' && seat.chips.join() === '50K,100K,250K,1M' && seat.limits === 'No max', seat);
  await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(200);
  if (shots) await p.screenshot({ path: shots + '/sw-seat.png' });
  // no maximum any more: a bet goes past the old $250,000 cap, and the sign says No max (it read $50K+ until 2026-12-27, $25K+ until 2026-12-19)
  await p.evaluate(() => { __bj.S.bankroll = 1e7; __bj.S.bet = 250000; __bj.render(); }); await p.click('#chips .chip >> text=50K').catch(() => {}); await p.waitForTimeout(200);
  check('pastOldCap', await p.evaluate(() => __bj.S.bet) === 300000, await p.evaluate(() => __bj.S.bet));
  // the $1 million chip (Mike, 2026-12-07: "Add a $1 million chip"): one tap bets $1,000,000 and the bet shows a 1M chip
  await p.evaluate(() => { __bj.S.bankroll = 1e7; __bj.S.bet = 0; __bj.render(); }); await p.click('#chips .chip >> text=1M').catch(() => {}); await p.click('#chips .chip >> text=250K').catch(() => {}); await p.waitForTimeout(1200);   // the circle shows chips once they land (2026-12-20)
  const mil = await p.evaluate(() => ({ bet: __bj.S.bet, spot: [...document.querySelectorAll('#spot .stack i')].map(i => i.textContent) }));
  check('millionChip', mil.bet === 1250000 && mil.spot[0] === '1M' && mil.spot.includes('250K'), mil);
  if (shots){ await p.waitForTimeout(1500); await p.screenshot({ path: shots + '/sw-million.png' }); }
  // a Whale save sitting at the old top table still loads there
  await p.evaluate(() => { const S = __bj.S; S.gifted = 5; S.level = 5; __bj.moveTo(3, true); __bj.hideSheets(); __bj.render(); });
  check('whaleSeat', await p.evaluate(() => __bj.tableNo() === 3 && __bj.maxBet() === 100000 && !document.documentElement.classList.contains('t4')), true);
  check('noErrors', !errs.length, errs);
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL PASS');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
