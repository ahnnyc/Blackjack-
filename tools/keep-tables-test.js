// A table your prestige has opened stays open when the rank falls (Mike, 2026-12-04: "Once I make whale, I shouldn't be forced
// to move down because I'll have credit to borrow and stay there"). Checks: a Whale whose debt drops the rank to Guppy keeps
// the 1-deck seat (no "Moved down"); short of its minimum with credit left, asked to borrow or move down; with nothing to
// borrow, cut off to the table below; the Tables screen still shows the 1-deck open; a game that never reached Whale still
// has it locked. Usage: node tools/keep-tables-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, tableNo, tablesAfterHand, rankNo, tableOpen, sheetQueue, openTables: typeof openTables === 'function' ? openTables : null };\n";
fs.writeFileSync(dir + '/kt-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = ok ? 'PASS' : got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/kt-page.html'); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : '';
  const setup = (x) => p.evaluate(x => { const S = __bj.S; __bj.sheetQueue.length = 0; __bj.hideSheets();
    Object.assign(S.settings.rules, { motion:false, fence:false, stay:false, host:false }); __bj.applyMotion(); S.fenceLast = 1e9;
    S.presHigh = 0, S.playPres = 300000; S.level = 5; S.gifted = 5; S.openSeen = 4; S.table = 3; S.settings.decks = 1; S.bet = 0; S.shortAt = null; S.upTold = 3;
    S.shark = 0; S.sharkRescues = 0; S.sharkOffer = null; S.card = 0; S.line = null; S.stash = []; Object.assign(S, x); __bj.render(); __bj.sheetQueue.length = 0; __bj.hideSheets(); }, x);
  const after = async () => { await p.evaluate(() => __bj.tablesAfterHand()); await p.waitForTimeout(700); return { table: await p.evaluate(() => __bj.tableNo()), rank: await p.evaluate(() => __bj.rankNo()), sheet: await sheet() }; };

  // 1) a Whale who owes far more than the chips held: the rank is kept (2026-12-05), and so is the seat
  await setup({ bankroll: 50000, shark: 1000000, sharkRescues: 1 });
  let r = await after();
  check('rankKeptSeatKept', r.rank === 5 && r.table === 3 && !/Moved down/.test(r.sheet), r);

  // 2) short of the $2,500 minimum, with casino credit left: asked, not moved
  await setup({ bankroll: 1000, line: { id: 'card', name: 'a credit card', limit: 100000, rate: 0.05 }, shark: 600000, sharkRescues: 2, stash: [{ id: 'k1', oid: 'x1', item: 'a thing', art: '🎁', paid: 20000 }] });   // the card lends against your things (2026-12-12)
  r = await after();
  check('shortWithCreditAsked', r.table === 3 && /Short for this table/.test(r.sheet) && /Borrow to stay/.test(await p.innerText('#fenceBtns')), r);

  // 3) short with nothing left to borrow: cut off to the table below
  await setup({ bankroll: 1000, shark: 600000, sharkRescues: 2 });
  r = await after();
  check('shortNothingToBorrowMovedDown', r.table < 3 && /Cut off/.test(r.sheet), r);

  // 4) the Tables screen still shows the 1-deck open after the rank fell
  await setup({ bankroll: 50000, shark: 1000000, sharkRescues: 1 });
  await p.evaluate(() => { __bj.hideSheets(); __bj.render(); }); await p.click('#limits'); await p.waitForTimeout(500);
  r = await p.evaluate(() => { const rows = [...document.querySelectorAll('#tablesList .trow')]; return { n: rows.length, last: rows[3] && rows[3].innerText.replace(/\n/g, ' / '), locked: rows[3] && rows[3].classList.contains('locked'), note: document.getElementById('tablesNote').textContent }; });
  check('tablesScreenOpen', r.n === 5 && !r.locked && /stays open if your prestige falls/.test(r.note), r);

  // 5) a game that only reached Swordfish: the 1-deck is still locked
  await setup({ playPres: 12000, level: 3, gifted: 3, table: 2, bankroll: 50000 });
  r = await p.evaluate(() => ({ open3: __bj.tableOpen(3), open2: __bj.tableOpen(2) }));
  check('neverReachedStillLocked', !r.open3 && r.open2, r);

  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1));
  await b.close(); fs.unlinkSync(dir + '/kt-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
