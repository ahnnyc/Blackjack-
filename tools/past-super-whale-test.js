// The levels past Super Whale (Mike, 2026-12-28: "after whale, let's add more levels - with each level the minimum bet
// rises"): Blue Whale, Leviathan and Moby Dick, each climbed into by playing real hands on the built game, each opening a
// table with a higher minimum. Usage: node tools/past-super-whale-test.js [folder for pictures] [one level: bluewhale, leviathan or mobydick]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2], only = process.argv[3];
const HOOK = 'window.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, get queue(){ return sheetQueue; }, TABLES, LEVELS, LIFE, LIFE_ART, MEAL_COMP, SHARK_LIMITS, SPEND_RATE, LOT, PLAY_HANDS, RANK_GETS, CARD_UP, FW, TABLE_RANK, prestige, rankNo, tableNo, minBet, maxBet, render, hideSheets, openTables, openStuff, openChoice, DEALER_LINES, dealerFill, moveTo, nextGoal, availableOffers, lbBest, bestMove: typeof bestMove === "function" ? bestMove : null };\n';
(async () => {
  const srv = http.createServer((q, s) => { const f = q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0];
    try { let b = fs.readFileSync(path.join(root, decodeURIComponent(f))); if (f === '/index.html') b = b.toString('utf8').replace('/* ---------- boot ---------- */', () => HOOK);
      s.writeHead(200, { 'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : 'application/octet-stream' }); s.end(b); } catch (e) { s.writeHead(404); s.end(); } });
  await new Promise(r => srv.listen(0, r));
  const base = 'http://localhost:' + srv.address().port + '/', fails = [], errs = [];
  const check = (n, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const b = await chromium.launch();
  const WANT = [['bluewhale', 7, 'Blue Whale', 100000, 50000], ['leviathan', 8, 'Leviathan', 250000, 100000], ['mobydick', 9, 'Moby Dick', 1000000, 250000]];
  for (const [near, rank, name, min, was] of WANT) for (const width of [390, 320]){
    if (only && near !== only) continue;
    if (width === 320 && near !== 'mobydick') continue;
    const ctx = await b.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(base + '?near=' + near); await p.waitForFunction(() => window.__bj && __bj.S); await p.waitForTimeout(2200);
    await p.evaluate(() => { document.querySelectorAll('#vw-opening, #lock, #vw-lock').forEach(e => e.remove()); });
    const tag = name + ' ' + width;
    if (rank === 7){
      const lens = await p.evaluate(() => { const g = __bj; return { levels: g.LEVELS.length, per: [g.LIFE, g.LIFE_ART, g.MEAL_COMP, g.SHARK_LIMITS, g.RANK_GETS, g.CARD_UP, g.FW].map(x => x.length), gap: [g.SPEND_RATE, g.LOT, g.PLAY_HANDS].map(x => x.length), mins: g.TABLES.map(t => t.min), ranks: g.TABLE_RANK.length }; });
      check('every list covers all ten levels', lens.levels === 10 && lens.per.every(n => n === 10) && lens.gap.every(n => n === 9) && lens.ranks === 8, lens);
      check('minimums rise', lens.mins.join() === '25,100,1000,5000,50000,100000,250000,1000000', lens.mins);
    }
    check(tag + ': starts one level below, at its table', await p.evaluate(([r, w]) => __bj.rankNo() === r - 1 && __bj.minBet() === w, [rank, was]), await p.evaluate(() => [__bj.rankNo(), __bj.minBet()]));
    if (shots) await p.screenshot({ path: `${shots}/${near}-${width}-before.png` });
    // play by tapping: bet the smallest chip, deal, stand or do the marked move, close messages, until the new level comes
    let up = false; const seen = [];
    for (const end = Date.now() + 40000; Date.now() < end && !up;){
      const s = await p.evaluate(rank => { const f = document.getElementById('fenceSheet');
        if (!f.hidden){ if (__bj.rankNo() === rank && /You are now/.test(f.innerText)) return 'up'; const x = [...f.querySelectorAll('#fenceBtns button')].pop(); if (x) x.click(); return f.innerText.slice(0, 60); }
        const o = [...document.querySelectorAll('.sheet')].find(s => !s.hidden); if (o){ __bj.hideSheets(); return o.id; }
        if (!__bj.S.round && !__bj.S.bet && !__bj.busy){ const c = document.querySelector('#chips .chip:not(:disabled)'); if (c){ c.click(); return 'bet'; } }
        const bs = [...document.querySelectorAll('#actions button')].filter(x => x.offsetParent && !x.disabled), by = q => bs.find(x => q.test(x.textContent.trim()));
        const x = by(/^(No thanks|Decline|No insurance|No$)/i) || bs.find(x => /\b(best|star|hint|sugg)/.test(x.className)) || by(/^Stand/i) || by(/^Deal/i); if (x) x.click(); return x ? x.textContent + ' ' + x.className : 'wait'; }, rank);
      if (s === 'up') up = true; else { if (s !== seen[seen.length - 1]) seen.push(s); await p.waitForTimeout(150); }
    }
    check(tag + ': reached by playing', up, { seen, st: await p.evaluate(() => [__bj.rankNo(), __bj.prestige(), __bj.S.bankroll]) }); if (!up){ await ctx.close(); continue; }
    if (shots){ await p.waitForTimeout(1800); await p.screenshot({ path: `${shots}/${near}-${width}-level.png` }); }
    const all = [];
    for (let n = 0; n < 60; n++){ const t = await p.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].find(s => !s.hidden); return s ? [s.id, s.innerText.replace(/\s+/g, ' ')] : null; });
      if (t){ all.push(t[1]); await p.locator('#' + t[0] + ' button:visible', { hasText: /^(?!Stay|See)/ }).last().click({ timeout: 1500 }).catch(() => {}); } else if (n > 12 && !(await p.evaluate(() => __bj.queue.length || __bj.busy))) break; await p.waitForTimeout(250); }
    const said = all.join(' | '); console.log('     messages: ' + said.slice(0, 700));
    check(tag + ': the message names the level and its table', new RegExp('You are now ' + (rank === 9 ? '' : 'a ') + name).test(said) && new RegExp(name + ' table').test(said) && !/\ba Moby Dick(?! table)/.test(said), said);
    // sit at the new table, if the hands before left enough chips it has moved there already
    await p.evaluate(([i, m]) => { const g = __bj; g.hideSheets(); g.S.bankroll = Math.max(g.S.bankroll, m * 12); if (g.tableNo() !== i) g.moveTo(i, true); g.S.bet = 0; g.render(); }, [rank - 2, min]); await p.waitForTimeout(900);
    const seat = await p.evaluate(() => ({ min: __bj.minBet(), max: __bj.maxBet() === Infinity, chips: [...document.querySelectorAll('#chips .chip:not(#clearChip)')].map(c => c.textContent.trim()), rank: __bj.rankNo(), felt: getComputedStyle(document.documentElement).getPropertyValue('--felt').trim(), wide: document.documentElement.scrollWidth > innerWidth,
      cut: ['rbN', 'rbTo', 'levelBtn', 'bankAmt'].filter(id => { const e = document.getElementById(id); return e && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || e.getBoundingClientRect().right > innerWidth); }), bar: document.getElementById('levelPct').innerText.replace(/\s+/g, ' '), lb: __bj.lbBest().r }));
    check(tag + ': sits at the new table, higher minimum, nothing cut off', seat.min === min && seat.max && !seat.wide && !seat.cut.length && seat.lb === 6, seat); console.log('     ' + JSON.stringify(seat));
    if (shots) await p.screenshot({ path: `${shots}/${near}-${width}-table.png` });
    // a real hand at the new minimum
    await p.locator('#chips .chip').first().click(); await p.waitForTimeout(700);
    check(tag + ': one tap bets the minimum', await p.evaluate(() => __bj.S.bet) === min, await p.evaluate(() => __bj.S.bet));
    await p.locator('#actions button', { hasText: /^Deal/ }).first().click(); await p.waitForTimeout(2600);
    if (shots) await p.screenshot({ path: `${shots}/${near}-${width}-hand.png` });
    const p0 = await p.evaluate(() => __bj.prestige());
    if (width === 390 && rank !== 8){ await p.evaluate(() => { __bj.hideSheets(); __bj.openTables(); }); await p.waitForTimeout(400); if (shots) await p.screenshot({ path: `${shots}/${near}-tables.png` });
      await p.evaluate(() => { __bj.hideSheets(); __bj.openStuff(); }); await p.waitForTimeout(400); if (shots) await p.screenshot({ path: `${shots}/${near}-story.png` }); await p.evaluate(() => __bj.hideSheets()); }
    // Moby Dick is a name: nothing says "a Moby Dick", the dealer's new-level lines and the rooms and meals lists included
    if (rank === 9){ const odd = await p.evaluate(() => { const g = __bj, bad = []; g.DEALER_LINES.rankUp.flat().concat(g.DEALER_LINES.rankDown.flat()).forEach(l => { const t = g.dealerFill(l, { rank: 'Moby Dick' }); if (/\ban? Moby/.test(t)) bad.push(t); });
      for (const what of ['room', 'meals']){ try { g.hideSheets(); g.openChoice(what); } catch (e) { bad.push(what + ': ' + e.message); } const t = [...document.querySelectorAll('.sheet')].filter(x => !x.hidden).map(x => x.innerText).join(' '); if (!t || /\ban? Moby/.test(t)) bad.push(what + ': ' + t.slice(0, 200)); } g.hideSheets(); return bad; });
      check(tag + ': never "a Moby Dick"', !odd.length, odd); }
    console.log('     ' + await p.evaluate(() => __bj.nextGoal())); await ctx.close();
  }
  check('no errors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL PASS'); await b.close(); srv.close(); process.exit(fails.length ? 1 : 0);
})();
