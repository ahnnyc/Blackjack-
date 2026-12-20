// Your savings, your house and your parents' house back the casino's credit (Mike, 2026-12-16: "he has a house worth $300,000
// and $5,000 in savings that he can get a marker against", "when he runs out of credit, give him the option to use his parents'
// house", "Keep the credit to what the player has and not the $1 million and unlimited", "Let the player continue to play").
// Checks: no collectibles or treasures are ever offered; a Whale's marker lends $305,000, not $1,000,000; the parents' house is
// offered once that is used up, and (since 2026-12-19) opens a $300,000 marker of its own; a bounced marker takes savings then the house and the game goes on; taking
// the parents' house ends it. Usage: node tools/house-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { moreFrom, get S(){ return S; }, giveRankLine, cardLeft, cardLimit, hideSheets, render, openCashier, availableOffers, markerCollect, needFolks, pledgeFolks, folksSheet, OFFERS, handsThisGame, pmRoom };\n";
fs.writeFileSync(dir + '/house-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;").replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts/, r => r.abort()); await p.goto('file://' + dir + '/house-page.html'); await p.waitForTimeout(500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  // no things to buy at any rank, with plenty of chips
  const things = await p.evaluate(() => { const S = __bj.S, out = new Set(); S.bankroll = 1e9; for (const at of [0, 1000, 5000, 10000, 25000, 250000, 5e6]){ S.playPres = at; S.level = S.gifted = [0, 1000, 5000, 10000, 25000, 250000, 5e6].indexOf(at);
    __bj.availableOffers().forEach(x => { if (x.o.coll || x.o.excl) out.add(x.o.id); }); } return [...out]; });
  ok(things.length === 0, 'no collectible or treasure offered at any rank (' + things.join(',') + ')');
  // Whale's marker: limited to savings + house
  const w = await p.evaluate(() => { const S = __bj.S; S.bankroll = 1000; S.line = null; S.card = 0; __bj.giveRankLine(5); return { id: S.line.id, lim: __bj.cardLimit() }; });
  ok(w.id === 'marker2' && w.lim === 305000, 'Whale marker lends $305,000 (' + JSON.stringify(w) + ')');
  const sw = await p.evaluate(() => { __bj.giveRankLine(6); return { id: __bj.S.line.id, lim: __bj.cardLimit() }; });
  ok(sw.id === 'openmarker' && sw.lim === 305000, 'open marker lends $305,000, not unlimited (' + JSON.stringify(sw) + ')');
  ok(!(await p.evaluate(() => __bj.needFolks())), 'parents’ house not offered while credit is left');
  await p.evaluate(() => { __bj.openCashier('cardH'); });
  await p.waitForTimeout(300);
  const credText = await p.evaluate(() => document.getElementById('cardSum').innerText + ' | ' + document.getElementById('cardNote').innerText);
  ok(/Your savings/.test(credText) && /Your house/.test(credText) && !/parents/.test(credText), 'credit screen lists savings and house: ' + credText.replace(/\n/g, ' ').slice(0, 200));
  if (shots) await p.screenshot({ path: shots + '/credit-screen.png' });
  // use it all up, out of chips: "Borrow more against your savings" (2026-12-20; see borrow-more-test.js for the whole run)
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.card = 305000; __bj.render(); });
  ok(!(await p.evaluate(() => __bj.moreFrom())), 'credit used up with chips left: nothing offered');
  await p.evaluate(() => { __bj.S.bankroll = 0; __bj.render(); __bj.openCashier('cardH'); }); await p.waitForTimeout(200);
  ok(await p.isVisible('#folksBtn') && (await p.innerText('#folksBtn')) === 'Borrow more against your savings', 'out of chips: the Credit screen shows "Borrow more against your savings"');
  if (shots) await p.screenshot({ path: shots + '/credit-borrow-more.png' });
  // a fresh game: bounced marker of $50,000, $1,000 in chips -> savings then $44,000 of the house; game goes on
  const c1 = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.folks = undefined; S.savings = undefined; S.home = undefined; S.bankroll = 1000; S.card = 50000; S.mStop = true; S.stash = [];
    __bj.markerCollect(3); return { dead: !!S.dead, card: S.card, savings: S.savings, home: S.home, chips: S.bankroll }; });
  ok(!c1.dead && c1.card === 0 && c1.savings === 0 && c1.home === 256000 && c1.chips === 0, 'bounced $50,000: chips, savings, then $44,000 of the house; still playing (' + JSON.stringify(c1) + ')');
  await p.waitForTimeout(600);
  const msg = await p.evaluate(() => document.getElementById('fenceSheet').innerText);
  ok(/Your savings/.test(msg) && /of your house/.test(msg), 'the message says what was taken: ' + msg.replace(/\n/g, ' ').slice(0, 220));
  if (shots) await p.screenshot({ path: shots + '/collected.png' });
  // lose the whole house: still playing
  const c2 = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.bankroll = 0; S.card = 400000; S.mStop = true; __bj.markerCollect(4); return { dead: !!S.dead, card: S.card, home: S.home }; });
  ok(!c2.dead && c2.home === 0 && c2.card === 144000, 'house gone, $144,000 still owed, game goes on (' + JSON.stringify(c2) + ')');
  // with the parents' house in the old way (a game from before 2026-12-19): taking it ends the game
  const c3 = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.folks = 300000; S.pmLine = undefined; S.bankroll = 0; S.card = 10000; S.mStop = true; __bj.markerCollect(5); return { dead: !!S.dead, folks: S.folks }; });
  ok(!c3.dead && c3.folks === 290000, 'with the parents’ house in: only the $10,000 owed comes off it, play on (' + JSON.stringify(c3) + ')');
  const c4 = await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.bankroll = 0; S.card = 400000; S.mStop = true; __bj.markerCollect(6); return { dead: !!S.dead, house: S.dead && S.dead.house }; });
  ok(c4.dead && c4.house, 'owing more than all of it: the parents’ house is used up and the game is over');
  await p.waitForFunction(() => !document.getElementById('deadSheet').hidden, null, { timeout: 15000 }).catch(() => {});
  const dead = await p.evaluate(() => document.getElementById('deadText') && document.getElementById('deadText').innerText);
  ok(/all used up/.test(dead || ''), 'game-over page: ' + (dead || '').slice(0, 200));
  if (shots) await p.screenshot({ path: shots + '/dead.png' });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
