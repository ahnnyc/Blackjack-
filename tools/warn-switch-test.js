// One "Are you sure?" switch for every kind of warning since 2026-12-19 (it was one for each kind (Mike, 2026-12-08: "Break the 'Are you sure?' notifications into
// individual types so I can turn them on and off in settings"). Checks: eight switches under Help, all On, each showing
// the word On or Off; turning off Stand stops only the Stand warning; "Don't ask me again" turns off only that kind and
// the advice is the dealer's bubble plus a ringed button (2026-12-11, no pop-up, so no "Don't show" box any more);
// "Back to standard rules" leaves them alone; a game saved with warnings off
// loads with all eight off. Usage: node tools/warn-switch-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, get busy(){ return busy; } };\n";
fs.writeFileSync(dir + '/ws-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const advice = p => p.evaluate(() => { const b = document.getElementById('dealerSay'), r = document.querySelector('#actions .btn.suggest');
  const t = !b.hidden && r ? document.getElementById('dealerSayT').textContent + ' [' + r.textContent + ']' : ''; b.hidden = true; return t; });
const KEYS = ['warnHit', 'warnStand', 'warnDouble', 'warnSplit', 'warnSurrender', 'warnTake', 'warnEm', 'warnNo'];
(async () => {
  const b = await chromium.launch();
  const mk = async init => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); if (init) await ctx.addInitScript(init.fn, init.arg);
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.goto('file://' + dir + '/ws-page.html'); await p.waitForTimeout(1200); return p; };
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const p = await mk();
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.waitForTimeout(400);
  // the Settings screen: one switch for every kind (Mike, 2026-12-19: one warning switch in place of eight)
  const readSw = () => p.evaluate(keys => { const sw = document.getElementById('sw-warnAll'), l = document.getElementById('rl-warnAll');
    return [l && l.textContent, sw && sw.textContent.trim(), sw && sw.getAttribute('aria-checked'), keys.filter(k => document.getElementById('sw-' + k)).length, keys.map(k => __bj.S.settings.rules[k])]; }, KEYS);
  await p.evaluate(() => { __bj.hideSheets(); }); await p.evaluate(() => document.getElementById('openSettings').click()); await p.waitForTimeout(300);
  const s0 = await readSw();
  check('oneSwitchOn', s0[0] === 'Warn me before a wrong move' && s0[1] === 'On' && s0[2] === 'true' && s0[3] === 0 && !(await p.$('#sw-warn')), s0);
  if (shots){ await p.screenshot({ path: shots + '/warn-switches.png' }); }
  await p.click('#sw-warnAll'); await p.waitForTimeout(200);
  const s1 = await readSw();
  check('allOff', s1[1] === 'Off' && s1[2] === 'false' && s1[4].every(v => v === false), s1);
  await p.click('#sw-warnAll'); await p.waitForTimeout(200);
  const s2 = await readSw();
  check('allOnAgain', s2[1] === 'On' && s2[4].every(v => v === true), s2);
  // one kind off (as "Don't ask me again" did): the switch reads Off until it turns them all back on
  await p.evaluate(() => { __bj.S.settings.rules.warnStand = false; }); await p.evaluate(() => { __bj.hideSheets(); document.getElementById('openSettings').click(); }); await p.waitForTimeout(200);
  const s3 = await readSw(); check('standOff', s3[1] === 'Off' && s3[4][1] === false && s3[4].filter((v, i) => i !== 1).every(v => v), s3);
  await p.evaluate(() => __bj.hideSheets());
  // deal a hard 16 against a 10 (you, dealer, you, dealer; c % 13 is the rank)
  const deal = async order => {
    await p.evaluate(order => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { dealerTalk: false, fence: false, stay: false, insurance: false, evenMoney: false, motion: false });
      S.shoe = order.concat(Array(300).fill(1)); S.pos = 0; S.shoeDecks = S.settings.decks; S.bet = 25; S.round = null; __bj.render(); }, order);
    await p.click('#actions button:has-text("Deal")');
    await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'player', null, { timeout: 8000 });
  };
  const finish = async () => { await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'done', null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(300); await p.evaluate(() => __bj.hideSheets()); };
  await deal([9, 9, 5, 6]);
  await p.click('#actions button:text-is("Stand")'); await p.waitForTimeout(300);
  { const a = await advice(p); check('standNotWarned', !a, a); }
  await finish();
  // a pair of 8s against a 10: Stand still off, but Hit warns (basic strategy says split)
  await deal([7, 9, 7, 6]);
  await p.click('#actions button:text-is("Hit")'); await p.waitForTimeout(300);
  const wt = await advice(p);
  check('hitStillWarns', wt === 'You have a pair of 8s against my 10. Best move: split. [Split]', wt);
  if (shots) await p.screenshot({ path: shots + '/warn-advice.png' });
  await p.click('#actions button:text-is("Hit")'); await finish();   // the next tap plays
  // every kind off in Settings: no advice at all
  await p.evaluate(keys => { for (const k of keys) __bj.S.settings.rules[k] = false; }, KEYS);
  await deal([7, 9, 7, 6]);
  await p.click('#actions button:text-is("Hit")'); await p.waitForTimeout(300);
  { const a = await advice(p); check('hitNowQuiet', !a, a); }
  await finish();
  // switched back on in Settings: a hard 16 against a 10, doubling, warns again, and an unticked box changes nothing
  await p.evaluate(keys => { for (const k of keys) __bj.S.settings.rules[k] = true; }, KEYS);
  await deal([9, 9, 5, 6]);
  await p.click('#actions button:text-is("Double")').catch(() => {}); await p.waitForTimeout(300);
  const dw = !!(await advice(p));
  if (dw) await p.click('#actions button:text-is("Stand")');
  await finish();
  const r2 = await p.evaluate(keys => keys.map(k => __bj.S.settings.rules[k]), KEYS);
  check('doubleWarnsBoxUnticked', dw && r2[2] === true, [dw, r2]);
  // Back to standard rules leaves the warning switches as they were
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.round = null; }); await p.evaluate(() => document.getElementById('openRules').click()); await p.waitForTimeout(200); await p.click('#resetRules'); await p.waitForTimeout(200);
  const r3 = await p.evaluate(keys => keys.map(k => __bj.S.settings.rules[k]), KEYS);
  check('resetKeepsSwitches', r3.join() === r2.join(), r3);
  // a game saved with the old single switch off loads with every kind off; one saved with it on, every kind on
  const saved = await p.evaluate(() => { const s = JSON.parse(JSON.stringify(__bj.S)); for (const k of Object.keys(s.settings.rules)) if (/^warn./.test(k)) delete s.settings.rules[k]; s.updatedAt = Date.now() + 1e6; return s; });
  for (const [name, warn] of [['oldOff', false], ['oldOn', true]]){
    const st = JSON.parse(JSON.stringify(saved)); st.settings.rules.warn = warn;
    const q = await mk({ fn: s => { try { localStorage.setItem('cg.state.v2', s); } catch (e) {} }, arg: JSON.stringify(st) });
    const rr = await q.evaluate(keys => keys.map(k => __bj.S.settings.rules[k]).concat(__bj.S.settings.rules.warn), KEYS);
    check(name, rr.slice(0, 8).every(v => v === warn) && rr[8] === true, rr);
    out[name + 'Errors'] = q.errs;
    if (q.errs.length) fails.push(name + 'Errors');
  }
  out.errors = p.errs; if (p.errs.length) fails.push('errors'); out.fails = fails;
  console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/ws-page.html');
  process.exit(fails.length ? 1 : 0);
})();
