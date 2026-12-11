// Plays many hands (insurance, splits, doubles, surrender, dealer turns, out of chips) and records where
// the bottom rail and every button sit each time. Everything must stay put: the rail (#ctl) in one place and one size
// throughout, every button, by its label, always in the same spot, and Deal/Rebet level with Hit and Stand.
// Changed 2026-12-11 for the current layout: the old test also wanted the rows inside #actions and the money in one place,
// but since 2026-12-09 (README: "When your money won't fit beside the chips, it moves above Deal", Mike chose "2") the
// chips' row exists only while betting and the money may sit above Deal while betting and below Hit/Stand in a hand, by
// design. What that decision promises instead is checked: Deal at exactly the height of Hit and Stand, the rail unmoved.
// Surrender is taken one hand in four (always taking it, as the old test did, meant the dealer almost never played).
// Guy's offers are switched off (as the old test did), the dealer's chat too (it only slows the run), and bills, rank news and the like are cleared before each deal,
// since a pop-up is not the rail. From round 14 the bankroll is cut to $300 (if above it) and every bet is the table maximum, so the
// chips run out at the end and the out-of-chips buttons are measured too. Usage: node tools/steady-test.js
const { chromium } = require('playwright'); const fs = require('fs');
const testPage = require('./test-page');
const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, hideSheets, render, maxBet, get sheetQueue(){ return sheetQueue; } };\n";
const url = testPage('steady-test-page.html', HOOK);
const ROUNDS = 20, CUT = 14;   // 30 and 24 in the old test; with the cards' motion on, a hand takes about nine seconds
(async () => {
  const b = await chromium.launch(); const out = {}; const fails = []; const lines = [];
  const check = (name, ok, got) => { lines.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(got, null, 1))); if (!ok) fails.push(name); };
  for (const [w, h] of [[390, 797], [320, 568]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(800);
    await p.click('#bankStart');
    await p.evaluate(() => { Object.assign(__bj.S.settings.rules, { fence: false, dealerTalk: false, talk: 0 }); __bj.S.fenceLast = 1e9; __bj.render(); });
    const closeSheets = async () => { await p.evaluate(() => { __bj.sheetQueue.length = 0; }); for (let k = 0; k < 6 && await p.evaluate(() => !!document.querySelector('.sheet:not([hidden])')); k++) { await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(200); } };
    const rail = new Map(), ctlBox = new Set(), slots = {}, phasesSeen = new Set(); let shots = 0;
    const snap = async tag => {
      const m = await p.evaluate(() => {
        const r = e => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)].join(','); };
        const ctl = document.getElementById('ctl'), rows = [...document.querySelectorAll('#actions > *')];
        return { ctl: r(ctl), rows: rows.map(r).join(' | '), bank: r(document.getElementById('bank')),
          buttons: [...document.querySelectorAll('#actions button')].map(x => [x.textContent.replace(/\$[\d,.KM]+/, '$'), r(x)]) };
      });
      const key = m.ctl + ' rows ' + m.rows + ' bank ' + m.bank; (rail.get(key) || rail.set(key, new Set()).get(key)).add(tag); ctlBox.add(m.ctl);
      for (const [l, pos] of m.buttons) (slots[l] = slots[l] || new Set()).add(pos);
      phasesSeen.add(tag);
    };
    let outOfChips = false;
    for (let round = 0; round < ROUNDS; round++) {
      await closeSheets();
      if (process.env.STEADY_LOG) console.error(w, 'round', round, await p.evaluate(() => [__bj.S.bankroll, __bj.R && __bj.R.phase]));
      await snap('betting');
      const bank = await p.evaluate(() => __bj.S.bankroll);
      if (bank < 5) { await p.waitForTimeout(600); await closeSheets(); await snap('out of chips'); outOfChips = true; await p.screenshot({ path: `${dir}/steady-out-${w}.png` }); break; }
      if (round === CUT) await p.evaluate(() => { __bj.S.bankroll = Math.min(__bj.S.bankroll, 300); __bj.render(); });
      if (round >= CUT) {   // bet the table maximum (or all that's left), so we run out of chips at the end
        for (const c of ['100', '25', '5']) for (let k = 0; k < 8; k++) { const el = await p.$(`#actions .chip:not([disabled]):text-is("${c}")`); if (!el) break; await el.click(); await p.waitForTimeout(60); }
      } else {   // $100 a hand, or what's left if that's less
        for (const c of ['100', '25', '5']) { const el = await p.$(`#actions .chip:not([disabled]):text-is("${c}")`); if (el) { await el.click(); break; } }
        await p.waitForTimeout(200);
      }
      await snap('bet placed');
      await p.click('#actions button:has-text("Deal")');
      for (let i = 0; i < 400; i++) {
        await snap(await p.evaluate(() => document.querySelector('#actions button:not([disabled])') ? 'live' : 'waiting'));
        const st = await p.evaluate(() => ({ phase: __bj.R && __bj.R.phase, busy: __bj.busy }));
        if (st.phase === 'done' && !st.busy) break;
        const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
        if (st.busy || !labels.length) { await p.waitForTimeout(80); continue; }
        if (labels.some(l => /^Insure|Even money/.test(l))) { await snap('insurance'); if (!shots++) await p.screenshot({ path: `${dir}/steady-ins-${w}.png` }); }
        const pick = labels.includes('Split') ? 'Split' : labels.includes('Surrender') && round % 4 === 1 ? 'Surrender' : labels.includes('Double') && round % 3 === 0 ? 'Double' : labels.includes('Stand') ? 'Stand' : ['No insurance', 'No thanks'].find(l => labels.includes(l));
        if (!pick) { await p.waitForTimeout(80); continue; }
        if (pick === 'Stand' && round === 2) await p.screenshot({ path: `${dir}/steady-play-${w}.png` });
        await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
      }
      await p.waitForTimeout(400); await snap('after hand');
      if (round === 1) await p.screenshot({ path: `${dir}/steady-bet-${w}.png` });
      await p.waitForTimeout(1200);
    }
    if (!outOfChips) {   // the cards ran our way and $300 lasted: take the rest away so the out-of-chips buttons are still measured
      await p.evaluate(() => { __bj.S.bankroll = 0; __bj.render(); }); await p.waitForTimeout(600); await closeSheets();
      await snap('out of chips'); outOfChips = await p.evaluate(() => __bj.S.bankroll < 5); await p.screenshot({ path: `${dir}/steady-out-${w}.png` });
    }
    const moving = Object.fromEntries(Object.entries(slots).filter(([, v]) => v.size > 1).map(([k, v]) => [k, [...v]]));
    const railStates = [...rail].map(([k, v]) => k + '  (' + [...v].join(', ') + ')');
    out[w + 'x' + h] = { railLayouts: railStates, buttonsThatMoved: moving, buttonsSeen: Object.keys(slots), phases: [...phasesSeen] };
    const ys = l => [...(slots[l] || [])].map(x => x.split(',')[1]);
    const dealY = new Set([...ys('Deal'), ...ys('Deal $'), ...ys('Rebet $')]), hsY = new Set([...ys('Hit'), ...ys('Stand')]);
    check(`${w}x${h}: the chips ran out (out-of-chips buttons measured)`, outOfChips, outOfChips);
    check(`${w}x${h}: the bottom rail stayed put`, ctlBox.size === 1, [...ctlBox]);
    check(`${w}x${h}: Deal/Rebet always level with Hit and Stand`, dealY.size === 1 && hsY.size === 1 && [...dealY][0] === [...hsY][0], { dealTop: [...dealY], hitStandTop: [...hsY] });
    check(`${w}x${h}: no button moved`, Object.keys(moving).length === 0, moving);
    check(`${w}x${h}: no page errors`, errs.length === 0, errs);
    await ctx.close();
  }
  console.log(JSON.stringify(out, null, 1));
  console.log(lines.join('\n'));
  console.log(fails.length ? 'FAIL: ' + fails.length + ' check(s) failed' : 'ALL PASS');
  if (fails.length) process.exitCode = 1;
  await b.close();
  try { fs.unlinkSync(dir + '/steady-test-page.html'); } catch (e) {}
})();
