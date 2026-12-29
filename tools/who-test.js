// The welcome-back message lists every rank from the top with yours marked (Mike, 2026-12-26), then chips and debt, and nothing
// more; it fits without scrolling on phones. The life at a rank (lifeLine), with homes, a chef and deals counted in, is
// checked here too. Usage: node tools/who-test.js [outdir]   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, welcomeBack, hideSheets, render, applyMotion, OFFERS, lifeLine, rankNo, FIRST_DAY_HOLD };\n";
fs.writeFileSync(dir + '/who-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;").replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/who-page.html'); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets(); });
  const out = {}, fails = []; const check = (n, re, got) => { out[n] = got; if (!re.test(got || '')) fails.push(n); };
  const show = async (name, set) => { await p.evaluate(set); await p.evaluate(() => { __bj.hideSheets(); __bj.render(); __bj.welcomeBack(); }); await p.waitForTimeout(300);
    if (shots) await p.screenshot({ path: shots + '/who-' + name + '.png' });
    return (await p.textContent('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / '); };
  const life = () => p.evaluate(() => __bj.lifeLine(__bj.rankNo()));
  const AHEAD = ['Moby Dick / 100,000,000 prestige', 'Leviathan / 40,000,000 prestige', 'Blue Whale / 15,000,000 prestige', 'Super Whale / 5,000,000 prestige', 'Whale / 250,000 prestige', 'Shark / 25,000 prestige', 'Swordfish / 10,000 prestige', 'Barracuda / 5,000 prestige', 'Minnow / 1,000 prestige'];
  const is = (n, want, got) => { out[n] = got; if (got !== want) fails.push(n); };
  is('guppy', 'Welcome back | ' + AHEAD.join(' / ') + ' / ➤ / Guppy / 0 prestige / Chips $3,000', await show('guppy', () => {}));
  check('guppyLife', /^You sleep on a friend’s couch for free and eat at the fast-food counter: \$14 a day in all\.$/, await life());
  is('dayTwo', 'Welcome back | ' + AHEAD.join(' / ') + ' / ➤ / Guppy / Minnow on day 2 / Chips $3,000', await show('dayTwo', () => { __bj.FIRST_DAY_HOLD.on = true; __bj.S.playPres = 1200; }));
  await p.evaluate(() => { __bj.FIRST_DAY_HOLD.on = false; });   // off in the game; the words are still checked
  is('swordfish', 'Welcome back | ' + AHEAD.slice(0, 6).join(' / ') + ' / ➤ / Swordfish / 10,000 prestige / Barracuda / ✓ / Minnow / ✓ / Guppy / ✓ / Chips $1,000 · You owe $3,000',
    (await show('swordfish', () => { const S = __bj.S; S.presHigh = 0, S.playPres = 2000; S.bankroll = 1000; S.card = 3000;   // chips below what's owed, so the debt still holds the rank back (2026-11-30)
      S.line = { id:'card2', name:'a gold card', limit:25000, rate:0.05 };
      S.stash = [{ item:'an apartment', paid:2500, oid:'apartment' }, { item:'a used car', paid:4000, oid:'usedcar' }, { item:'a gold watch', paid:2500, oid:'watch' }]; })).replace(/ \/ Marker due.*$/, ''));
  check('swordfishLife', /^You live in the apartment you own and eat at a café: \$67 a day in all\.$/, await life());
  check('whale', /^Welcome back \| Moby Dick \/ .* \/ Super Whale \/ 5,000,000 prestige \/ ➤ \/ Whale \/ [\d,]+ prestige \/ Shark \/ ✓ .*Chips \$400,000$/,
    await show('whale', () => { const S = __bj.S; S.card = 0; S.presHigh = 0, S.playPres = 250000; S.stash = [{ item:'a personal chef', paid:15000, oid:'chef' }]; S.people = { candy:true, crew:true }; S.bankroll = 400000; }));
  check('whaleLife', /^You pay \$1,008 a night for a villa \(75% comped\) and have the personal chef you employ cook for you: \$1,008 a day in all\.$/, await life());
  check('super', /^Welcome back \| Moby Dick \/ .* \/ Blue Whale \/ 15,000,000 prestige \/ ➤ \/ Super Whale \/ [\d,]+ prestige \/ Whale \/ ✓ .*Guppy \/ ✓ \/ Chips/,
    await show('super', () => { const S = __bj.S; S.presHigh = 0, S.playPres = 6000000; S.stash = []; S.people = {}; }));
  check('superLife', /^You stay in the penthouse and eat anywhere you like, all comped\.$/, await life());
  // the whole message fits, with nothing to scroll, at a middle rank with debt
  await show('fit', () => { const S = __bj.S; S.level = 0; S.gifted = 0; S.presHigh = 0; S.playPres = 14000; S.bankroll = 12000; S.card = 3000; });
  for (const [w, h] of [[320, 568], [375, 667], [390, 797], [844, 390]]){
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
    const f = await p.evaluate(() => { const n = document.querySelector('#fenceSheet .panel'), k = document.querySelector('#fenceBtns button').getBoundingClientRect();
      return { over: n.scrollHeight - n.clientHeight, wide: n.scrollWidth - n.clientWidth, playBottom: Math.round(k.bottom), h: innerHeight }; });
    if (shots) await p.screenshot({ path: shots + '/who-fit-' + w + '.png' });
    out['fit' + w] = f; if (f.wide > 0 || f.over > 1 || f.playBottom > f.h) fails.push('fit' + w);
  }
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/who-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
