// One "Are you sure?" switch for each kind of warning (Mike, 2026-12-08: "Break the 'Are you sure?' notifications into
// individual types so I can turn them on and off in settings"). Checks: eight switches under Help, all On, each showing
// the word On or Off; turning off Stand stops only the Stand warning; "Don't ask me again" turns off only that kind and
// the warning says where to turn it back on; "Back to standard rules" leaves them alone; a game saved with warnings off
// loads with all eight off. Usage: node tools/warn-switch-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, get busy(){ return busy; } };\n";
fs.writeFileSync(dir + '/ws-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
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
  // the Settings screen: eight switches under Help, labelled, each saying On
  const readSw = () => p.evaluate(keys => keys.map(k => { const sw = document.getElementById('sw-' + k), l = document.getElementById('rl-' + k);
    return sw && [l.textContent, sw.textContent.trim(), sw.getAttribute('aria-checked')]; }), KEYS);
  await p.evaluate(() => { __bj.hideSheets(); }); await p.evaluate(() => document.getElementById('openSettings').click()); await p.waitForTimeout(300);
  const s0 = await readSw();
  check('eightSwitchesOn', s0.every(x => x && x[1] === 'On' && x[2] === 'true') && !(await p.$('#sw-warn')), s0);
  check('labels', s0.map(x => x && x[0]).join('|') === 'Warn me before hitting|Warn me before standing|Warn me before doubling|Warn me before splitting|Warn me before surrendering|Warn me before taking insurance|Warn me before taking even money|Warn me before turning down insurance or even money', s0.map(x => x && x[0]));
  if (shots){ await p.locator('#rl-warnHit').scrollIntoViewIfNeeded(); await p.evaluate(() => { const g = document.getElementById('rl-warnHit').closest('.rule'); g.parentElement.parentElement.scrollTop = g.offsetTop - 120; });
    await p.waitForTimeout(200); await p.screenshot({ path: shots + '/warn-switches.png' }); }
  // tap Stand's switch: it says Off, and only it
  await p.click('#sw-warnStand'); await p.waitForTimeout(200);
  const s1 = await readSw();
  check('standOff', s1[1][1] === 'Off' && s1[1][2] === 'false' && s1.filter((x, i) => i !== 1).every(x => x[1] === 'On'), s1);
  await p.evaluate(() => __bj.hideSheets());
  // deal a hard 16 against a 10 (you, dealer, you, dealer; c % 13 is the rank)
  const deal = async order => {
    await p.evaluate(order => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { dealerTalk: false, fence: false, stay: false, insurance: false, evenMoney: false, motion: false });
      S.shoe = order.concat(Array(300).fill(1)); S.pos = 0; S.shoeDecks = S.settings.decks; S.bet = 10; S.round = null; __bj.render(); }, order);
    await p.click('#actions button:has-text("Deal")');
    await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'player', null, { timeout: 8000 });
  };
  const finish = async () => { await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'done', null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(300); await p.evaluate(() => __bj.hideSheets()); };
  await deal([9, 9, 5, 6]);
  await p.click('#actions button:text-is("Stand")'); await p.waitForTimeout(300);
  check('standNotWarned', !(await p.isVisible('#warnSheet')), await p.isVisible('#warnSheet'));
  await finish();
  // a pair of 8s against a 10: Stand still off, but Hit warns (basic strategy says split)
  await deal([7, 9, 7, 6]);
  await p.click('#actions button:text-is("Hit")'); await p.waitForTimeout(300);
  const wt = await p.isVisible('#warnSheet') ? (await p.innerText('#warnSheet')).replace(/\n+/g, ' / ') : '';
  check('hitStillWarns', wt === 'You have a pair of 8s against the dealer’s 10. Best move: split. / Close / Don’t show these messages again', wt);
  if (shots) await p.locator('#warnSheet .panel').screenshot({ path: shots + '/warn-dont-ask.png' });
  // tick "Don't show these messages again", close, and hit again: every kind turns off (Mike, 2026-12-10)
  await p.click('#warnStop'); await p.click('#warnOk'); await p.click('#actions button:text-is("Hit")'); await finish();
  const r1 = await p.evaluate(keys => keys.map(k => __bj.S.settings.rules[k]), KEYS);
  check('dontShowTurnsAllOff', r1.every(v => v === false), r1);
  await deal([7, 9, 7, 6]);
  await p.click('#actions button:text-is("Hit")'); await p.waitForTimeout(300);
  check('hitNowQuiet', !(await p.isVisible('#warnSheet')), '');
  await finish();
  // switched back on in Settings: a hard 16 against a 10, doubling, warns again, and an unticked box changes nothing
  await p.evaluate(keys => { for (const k of keys) __bj.S.settings.rules[k] = true; }, KEYS);
  await deal([9, 9, 5, 6]);
  await p.click('#actions button:text-is("Double")').catch(() => {}); await p.waitForTimeout(300);
  const dw = await p.isVisible('#warnSheet');
  if (dw){ await p.click('#warnOk'); await p.click('#actions button:text-is("Stand")'); }   // close, then a move that isn't warned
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
