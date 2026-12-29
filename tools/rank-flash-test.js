// The rank share flashes when it goes up (Mike, 2026-12-12: "Can you create a little flash for the ranking percentage every
// time it goes up so the player notices it"): the number and the bar's filled part brighten and glow once, gone in under a
// second; not on the first draw, not when the share stays or drops, and still shown with Reduce Motion and Animations off.
// Usage: node tools/rank-flash-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, rankPct, rankRise, prestige };\n";
fs.writeFileSync(dir + '/rft-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;").replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const rm of ['no-preference', 'reduce']) for (const motion of [true, false]){
    const tag = rm + (motion ? '' : ' animationsOff');
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: rm });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + dir + '/rft-page.html'); await p.waitForTimeout(1200);
    check(tag + ' noFlashOnLoad', !(await p.evaluate(() => document.getElementById('levelPct').classList.contains('flash'))), '');
    if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
    const set = pp => p.evaluate(([pp, motion]) => { const S = __bj.S; S.settings.rules.motion = motion; __bj.applyMotion(); S.fenceLast = 1e9; S.presHigh = 0, S.playPres = pp; __bj.hideSheets(); __bj.render(); __bj.hideSheets(); return __bj.rankPct(); }, [pp, motion]);
    const state = () => p.evaluate(() => { const n = document.getElementById('rbN'), f = document.getElementById('rbFill'); return { on: document.getElementById('levelPct').classList.contains('flash'), nAnim: getComputedStyle(n).animationName, fAnim: getComputedStyle(f).animationName, n: n.textContent }; });
    await set(7000); await p.waitForTimeout(1000);
    const a = await set(7000); await p.waitForTimeout(60);
    check(tag + ' sameNoFlash', !(await state()).on, a);
    const up = await set(7400); await p.waitForTimeout(60); const s1 = await state();
    check(tag + ' upFlashes', up > a && s1.on && /rbFlashN/.test(s1.nAnim) && /rbFlashF/.test(s1.fAnim), s1);
    await p.waitForTimeout(950);
    check(tag + ' goneUnderASecond', !(await state()).on, '');
    await set(7100); await p.waitForTimeout(60);
    check(tag + ' downNoFlash', !(await state()).on, '');
    // a purchase: the bar climbs to the new share with no flash or pop of its own; the only flashes are the purchase
    // count's, one per percent (Mike, 2026-12-19: "For the rank percentage animation show flash only with percentage. No additional flashes")
    await set(7000); await p.waitForTimeout(1000);
    await p.evaluate(() => { window.__extra = 0; new MutationObserver(() => { const lp = document.getElementById('levelPct'); if (lp.classList.contains('flash') || lp.classList.contains('rise')) window.__extra++; })
      .observe(document.getElementById('levelPct'), { attributes: true, attributeFilter: ['class'] }); });
    const want = await p.evaluate(() => { const S = __bj.S, p0 = __bj.prestige(); S.rankBonus = (S.rankBonus || 0) + 400; __bj.render(); window.__said = __bj.rankRise(p0, '90 to 360 prestige'); return Math.round(__bj.prestige()).toLocaleString('en-US') + ' / 10,000 prestige'; });   // the bar in points since 2026-12-19
    for (let i = 0; i < 140 && (await state()).n !== want; i++) await p.waitForTimeout(100);
    await p.waitForTimeout(1200);
    const b1 = await state(), extra = await p.evaluate(() => window.__extra);
    check(tag + ' buyLandsWithoutFlash', b1.n === want && !b1.on && extra === 0, { b1, extra, want });
    await ctx.close();
  }
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/rft-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
