// Plays real hands at three phone sizes; checks every result message (the big result banner over the table and the
// per-hand tags under split hands) stays on screen and is short: the banner on one or two lines, a hand's tag on one.
// The bets are $2,525 so the amounts are long. Since the tables rework the first table tops out at $250, so the player
// is seated at the 4-deck table (bets to $5,000) with $50,000; round 0 deals a pair of 8s so split tags are always seen.
// Usage: node tools/fit-msg-test.js
const { chromium } = require('playwright'); const fs = require('fs');
const testPage = require('./test-page');
const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, hideSheets, render, applyMotion, moveTo, get sheetQueue(){ return sheetQueue; } };\n";
const url = testPage('fit-msg-test-page.html', HOOK);
(async () => {
  const b = await chromium.launch(); const out = {}; const fails = []; const lines = [];
  const check = (name, ok, got) => { lines.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(name); };
  for (const [w, h] of [[390, 797], [375, 667], [320, 568]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(800);
    await p.click('#bankStart');
    await p.evaluate(() => { const S = __bj.S; Object.assign(S.settings.rules, { fence: false, stay: false, dealerTalk: false, talk: 0, motion: false }); __bj.applyMotion(); S.fenceLast = 1e9;
      S.bankroll = 50000; S.gifted = 1; __bj.moveTo(1, true); __bj.render(); });
    // Guy's offers, rank news and bills are not what this test is about: they are cleared before each deal
    const closeSheets = async () => { await p.evaluate(() => { __bj.sheetQueue.length = 0; }); for (let k = 0; k < 6 && await p.evaluate(() => !!document.querySelector('.sheet:not([hidden])')); k++) { await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(200); } };
    const seen = new Set(), bad = []; let shot = 0, splitSeen = 0;
    for (let round = 0; round < 12; round++) {
      await closeSheets();
      // stay at the 4-deck table with plenty of chips: a rank climb would otherwise move you to a table without these chips
      await p.evaluate(() => { const S = __bj.S; if (S.table !== 1) __bj.moveTo(1, true); S.bankroll = Math.max(S.bankroll, 50000); __bj.render(); });
      if (round === 0) await p.evaluate(() => { const S = __bj.S, arr = []; for (let d = 0; d < S.settings.decks; d++) for (let c = 0; c < 52; c++) arr.push(c);
        for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
        S.shoe = [7, 9, 7, 6].concat(arr); S.pos = 0; S.shoeDecks = S.settings.decks; __bj.render(); });   // you 8, dealer 10, you 8, dealer 7
      if (await p.evaluate(() => __bj.S.bet)) await p.click('#clearChip');
      for (const c of ['.chip.c1000', '.chip.c1000', '.chip.c500', '.chip.c25']) { await p.click('#actions ' + c + ':not([disabled])'); await p.waitForTimeout(80); }
      const bet = await p.evaluate(() => __bj.S.bet);
      if (bet !== 2525) check(`${w}x${h} round ${round}: bet placed`, false, bet);
      await p.click('#actions button:has-text("Deal")');
      for (let i = 0; i < 400; i++) {
        const st = await p.evaluate(() => ({ phase: __bj.R && __bj.R.phase, busy: __bj.busy }));
        if (st.phase === 'done' && !st.busy) break;
        const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
        if (st.busy || !labels.length) { await p.waitForTimeout(50); continue; }
        const pick = labels.includes('Split') ? 'Split' : labels.includes('Stand') ? 'Stand' : ['No insurance', 'No thanks'].find(l => labels.includes(l));
        if (!pick) { await p.waitForTimeout(50); continue; }
        await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
      }
      await p.waitForTimeout(300);
      const r = await p.evaluate(() => {
        const vw = innerWidth, out = [];
        const lineCount = el => { const rg = document.createRange(); rg.selectNodeContents(el); const tops = new Set(); for (const q of rg.getClientRects()) if (q.width > 0.5) tops.add(Math.round(q.top / 4)); return tops.size; };
        const chk = el => { const b = el.getBoundingClientRect(); return { text: el.textContent.trim(), off: b.left < -0.5 || b.right > vw + 0.5, lines: lineCount(el) }; };
        const ban = document.getElementById('banner'); if (!ban.hidden) out.push({ kind: 'banner', ...chk(ban) });
        document.querySelectorAll('.res').forEach(e => out.push({ kind: 'hand', ...chk(e) }));
        return out;
      });
      for (const m of r) {
        seen.add(m.kind + ': ' + m.text);
        if (m.off || m.lines < 1 || m.lines > (m.kind === 'banner' ? 2 : 1)) bad.push(m);
        if (m.kind === 'hand') splitSeen++;
      }
      if (r.some(m => m.kind === 'hand') && shot < 1) { shot++; await p.screenshot({ path: `${dir}/msg-split-${w}.png` }); }
      if (round === 0) await p.screenshot({ path: `${dir}/msg-${w}.png` });
    }
    const wider = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    out[w + 'x' + h] = { splitTagsSeen: splitSeen, messages: [...seen].slice(0, 25) };
    check(`${w}x${h}: every result message on screen and short`, bad.length === 0, bad);
    check(`${w}x${h}: a result banner was seen`, [...seen].some(s => s.startsWith('banner')), [...seen]);
    check(`${w}x${h}: split-hand tags were seen`, splitSeen > 0, splitSeen);
    check(`${w}x${h}: page no wider than the screen`, !wider, wider);
    check(`${w}x${h}: no page errors`, errs.length === 0, errs);
    await ctx.close();
  }
  console.log(JSON.stringify(out, null, 1));
  console.log(lines.join('\n'));
  console.log(fails.length ? 'FAIL: ' + fails.length + ' check(s) failed' : 'ALL PASS');
  if (fails.length) process.exitCode = 1;
  await b.close();
  try { fs.unlinkSync(dir + '/fit-msg-test-page.html'); } catch (e) {}
})();
