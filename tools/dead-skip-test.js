// When the juice man ends the game, a tap already on its way (Deal, Rebet) must not start a new game before the
// game-over card shows (Mike, 2026-12-05: "It skips the final card and goes right to the beginning after the game
// reset"). The card took about 1.7 seconds to appear, and meanwhile a Start over button sat where Deal and Rebet are.
// Usage: node tools/dead-skip-test.js   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, sharkSeize, handsThisGame };\n";
fs.writeFileSync(dir + '/ds-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/ds-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const rounds = [];
  for (const motion of [true, false]){
    for (const wait of [50, 300, 900, 1500]){
      await p.evaluate(m => { const S = __bj.S; S.settings.rules.motion = m; __bj.applyMotion(); S.fenceLast = 1e9; S.dead = null; S.bankroll = 0; S.bet = 0; S.shark = 50000; S.sharkRescues = 2; __bj.hideSheets(); __bj.render(); }, motion);
      const at = await p.evaluate(() => { const r = [...document.querySelectorAll('#actions button')].find(x => x.classList.contains('primary')) || document.querySelector('#actions button'); const q = r.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; });
      await p.evaluate(() => { __bj.sharkSeize(10000, __bj.handsThisGame()); });
      await p.waitForTimeout(wait); await p.touchscreen.tap(at.x, at.y); await p.waitForTimeout(2600);
      const r = { motion, wait, dead: !!(await p.evaluate(() => __bj.S.dead)), card: await p.isVisible('#deadSheet') };
      rounds.push(r);
      if (!r.dead) await p.evaluate(() => { __bj.S.dead = null; });   // reset for the next round
    }
  }
  check('cardAlwaysShows', rounds.every(r => r.dead && r.card), rounds);
  // the card's own button still starts over, once it has been up a moment
  await p.waitForTimeout(900); await p.click('#deadStart'); await p.waitForTimeout(600);
  check('startOverWorks', !(await p.evaluate(() => __bj.S.dead)) && !(await p.isVisible('#deadSheet')), await p.evaluate(() => __bj.S.dead));
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/ds-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
