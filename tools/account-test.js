// One account, the same game on every device (Mike, 2026-12-29). Two devices, the real game and the real scoreboard code; the emails are
// caught here instead of sent. Usage: node tools/account-test.js [folder for pictures, or -] [a or b, for half of it]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url'), { DatabaseSync } = require('node:sqlite');
const shots = process.argv[2] === '-' ? '' : process.argv[2], half = process.argv[3] || '';   // half: 'a' or 'b' runs just that part
const HOOK = 'window.__bj = { get S(){ return S; }, get hist(){ return history; }, set hist(h){ history = h; }, get lb(){ return lb; }, get acct(){ return acct; }, get R(){ return R; }, get busy(){ return busy; }, prestige, repNow, weekRep, weekFix, render, touch, saveLocal, saveHistLocal, acctPush, acctCheck, acctMark, lbSync, newGame, hideSheets, lbWeekRows, lbFollow };\n';
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acct-')); fs.copyFileSync(__dirname + '/../scoreboard/worker.js', tmp + '/worker.mjs');
  const worker = (await import(pathToFileURL(tmp + '/worker.mjs').href)).default, sql = new DatabaseSync(':memory:'); sql.exec(fs.readFileSync(__dirname + '/../scoreboard/schema.sql', 'utf8'));
  const DB = { prepare(q){ let a = []; const o = { bind(...x){ a = x; return o; }, async all(){ return { results: sql.prepare(q).all(...a) }; }, async first(){ return sql.prepare(q).get(...a) || null; }, async run(){ return sql.prepare(q).run(...a); }, now(){ return sql.prepare(q).run(...a); } }; return o; },
    async batch(l){ sql.exec('BEGIN'); try { l.forEach(x => x.now()); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; } } };
  const mail = []; let mailOk = true; const env = { DB, EMAIL: { async send(m){ if (!mailOk) throw new Error('no'); mail.push(m); } } };
  const ask = async o => { const r = await worker.fetch(new Request('http://x/', { method:'POST', body: JSON.stringify(o) }), env); return { status: r.status, ...(await r.json()) }; };
  const code = () => mail[mail.length - 1].subject.slice(0, 6), later = e => sql.prepare('UPDATE codes SET sent = sent - 40000 WHERE email = ?').run(e);
  let down = false, dropAnswers = 0;
  const srv = http.createServer((q, s) => { let t = ''; q.on('data', d => t += d); q.on('end', async () => { if (down) return q.socket.destroy(); const r = await worker.fetch(new Request('http://x/', { method:q.method, ...(q.method === 'POST' ? { body:t } : {}) }), env), out = await r.text();
    if (dropAnswers && /"do":"put"/.test(t)){ dropAnswers--; return q.socket.destroy(); } s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(out); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const fails = [], errs = [], check = (n, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };

  // 1. the service on its own
  check('a code is emailed, 6 digits', (await ask({ do:'code', email:' Ann@Example.com ' })).ok && /^\d{6}$/.test(code()) && mail[0].to === 'ann@example.com' && mail[0].text.includes(code()));
  check('the code itself is not kept', !JSON.stringify(sql.prepare('SELECT * FROM codes').all()).includes('"' + code() + '"'));
  check('asking again at once: wait', (await ask({ do:'code', email:'ann@example.com' })).error === 'slow down');
  const bad = String((+code() + 1) % 1e6).padStart(6, '0'); let g;
  for (let i = 0; i < 5; i++) g = await ask({ do:'enter', email:'ann@example.com', code: bad }); check('wrong codes refused', g.error === 'wrong code');
  check('after five tries even the right one is refused', (await ask({ do:'enter', email:'ann@example.com', code: code() })).error === 'old code');
  later('ann@example.com'); await ask({ do:'code', email:'ann@example.com' }); const c1 = code(); g = await ask({ do:'enter', email:'ann@example.com', code: c1 }); const ann = g.s;
  check('the right code signs in', /^[a-f0-9]{64}$/.test(ann) && g.game === null && /^[a-f0-9]{32}$/.test(g.board), g);
  check('a code works once', (await ask({ do:'enter', email:'ann@example.com', code: c1 })).error === 'old code');
  check('the device key is not kept, only its fingerprint', !JSON.stringify(sql.prepare('SELECT * FROM sessions').all()).includes(ann));
  later('ann@example.com'); await ask({ do:'code', email:'ann@example.com' }); sql.exec("UPDATE codes SET exp = 1"); check('a code runs out', (await ask({ do:'enter', email:'ann@example.com', code: code() })).error === 'old code');
  for (let i = 0; i < 6; i++){ later('ann@example.com'); g = await ask({ do:'code', email:'ann@example.com' }); } check('five codes an hour at most', g.error === 'slow down', g);
  check('nonsense addresses refused', (await ask({ do:'code', email:'nope' })).error === 'email' && (await ask({ do:'code' })).error === 'email');
  mailOk = false; check('an email that can’t be sent says so', (await ask({ do:'code', email:'bob@example.com' })).error === 'mail'); mailOk = true;
  const p = (base, from, rounds, x = {}) => ask({ do:'put', s: ann, base, push: require('crypto').randomBytes(8).toString('hex'), sealed:'S' + base, meta:{ p:1 }, from, rounds, ...x });
  check('first save', (await p(0, 0, [1, 2])).ver === 1); check('next save', (await p(1, 2, [3])).ver === 2);
  g = await p(1, 2, [9]); check('from an older version: refused, nothing changed', g.status === 409 && g.ver === 2 && (await ask({ do:'load', s: ann })).rounds.join() === '1,2,3', g);
  const again = { do:'put', s: ann, base:2, push:'ab'.repeat(8), sealed:'Sx', meta:{}, from:3, rounds:[4] }; await ask(again); g = await ask(again); check('the same save sent twice counts once', g.ver === 3 && (await ask({ do:'load', s: ann })).rounds.join() === '1,2,3,4', g);
  g = await p(3, 0, [7, 8], { swap: true }); check('putting another game in its place', g.ver === 4 && (await ask({ do:'load', s: ann })).rounds.join() === '7,8', g);
  check('only once', (await p(4, 0, [1], { swap: true })).status === 409);
  check('nobody else’s key works', (await ask({ do:'load', s:'0'.repeat(64) })).error === 'signed out' && (await ask({ do:'load' })).error === 'signed out');
  check('the leaderboard takes only signed-in players', (await ask({ do:'save', id:'e'.repeat(32), name:'Eve', p:5, m:5, r:0, at:1 })).error === 'sign in' && (await ask({ do:'save', id:'e'.repeat(32), s: ann, name:'Eve', p:5, m:5, r:0, at:1 })).error === 'sign in');
  sql.prepare("INSERT INTO players VALUES (?, 'old', 'Old', 50, 5, 0, 1, 1)").run('f'.repeat(32)); check('someone already on it stays', (await ask({ do:'save', id:'f'.repeat(32), p:60, m:5, r:0, at:2 })).status === 200);
  await ask({ do:'erase', s: ann }); check('deleting leaves nothing behind', ['accounts', 'sessions', 'games', 'hands', 'codes'].every(t => !sql.prepare('SELECT COUNT(*) c FROM ' + t + " WHERE email = 'ann@example.com'").get().c));

  // 2. two devices
  const file = require('./page')('account-page' + half + '.html', { hook: HOOK, rules: { fence:false, warn:false } }).slice(7), html = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, html.replace(/const LB_URL = [^\n]*/, "const LB_URL = 'http://127.0.0.1:" + srv.address().port + "/';"));
  const all = [], device = async (w, h) => { const b = await chromium.launch(); all.push(b); const c = await b.newContext({ viewport:{ width:w, height:h }, deviceScaleFactor:2, hasTouch:true, reducedMotion:'reduce' }); await c.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); return c; };
  const open = async c => { const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('file://' + file); await p.waitForTimeout(1500); return p; };
  const phone = await device(390, 797), pc = await device(1280, 800), pic = (p, n) => shots ? p.screenshot({ path: shots + '/' + n + '.png' }) : null;
  const st = p => p.evaluate(() => ({ chips: __bj.S.bankroll, n: __bj.hist.length, rep: __bj.repNow(), wk: (__bj.weekFix(), __bj.weekRep()), ver: __bj.acct.ver, dirty: __bj.acct.dirty, name: __bj.lb.name, board: __bj.lb.id, rivals: __bj.lb.wchase ? __bj.lb.wchase.list.map(x => x.name).join() : '' }));
  const shut = p => p.evaluate(() => document.querySelectorAll('.sheet').forEach(s => s.hidden = true));
  const tap = (p, re) => p.evaluate(s => { const x = [...document.querySelectorAll('button')].find(b => new RegExp(s).test((b.innerText || '').trim()) && !b.disabled && b.offsetParent && !b.closest('.sheet')); if (x) x.click(); return !!x; }, re);
  const play = async (p, more) => { const to = (await st(p)).n + more; for (let i = 0; i < 700 && (await st(p)).n < to; i++){ await shut(p); if (!(await tap(p, '^(Stand|No insurance|No thanks)')) && !(await tap(p, '^(Deal|Repeat)'))) await p.evaluate(() => { const x = [...document.querySelectorAll('#ctl button')].find(b => /\$25\b|^25$/.test((b.innerText + ' ' + (b.getAttribute('aria-label') || '')).trim()) && !b.disabled); if (x) x.click(); }); await p.waitForTimeout(60); } await p.waitForFunction(() => !__bj.busy); await p.waitForTimeout(300); };
  const saved = p => p.waitForFunction(() => __bj.acct.s && !__bj.acct.dirty, null, { timeout: 8000 }).then(() => true, () => false);
  const signIn = async (p, email) => { await shut(p); await p.click('#openMenu'); await p.click('#openAcct'); await p.fill('#acctEmail', email); await p.click('#acctSend'); await p.waitForSelector('#acctCode:visible'); };
  const small = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s + ' *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && x.offsetParent && parseFloat(getComputedStyle(x).fontSize) < 16).map(x => x.textContent), sel);
  const fit = (p, sel) => p.evaluate(s => { const n = document.querySelector(s + ' .panel'); return n.scrollWidth <= n.clientWidth; }, sel);
  let A = await open(phone); await play(A, 3);
  await shut(A); await A.click('#openMenu'); await pic(A, '1-menu'); await A.click('#openAcct'); await pic(A, '2-email'); check('sign in: fits, nothing under 16px', await fit(A, '#acctSheet') && !(await small(A, '#acctSheet')).length);
  await A.fill('#acctEmail', 'nope'); await A.click('#acctSend'); check('a mistyped address says so', /doesn’t look like an email/.test(await A.innerText('#acctErr')));
  await shut(A); await signIn(A, 'mike@example.com'); await pic(A, '3-code'); check('it says where the code went', /mike@example.com/.test(await A.innerText('#acctSent')));
  await A.fill('#acctCode', String((+code() + 1) % 1e6).padStart(6, '0')); await A.click('#acctGo'); await A.waitForTimeout(400); check('a wrong code says so', /isn’t right/.test(await A.innerText('#acctErr')), await A.innerText('#acctErr'));
  await A.fill('#acctCode', code()); await A.click('#acctGo'); check('signed in, the game goes up', await saved(A)); await A.waitForTimeout(300); await pic(A, '4-signed-in');
  check('your account: who, and that it is saved', /mike@example.com/.test(await A.innerText('#acctIn')) && /Your game is saved/.test(await A.innerText('#acctIn')) && !(await small(A, '#acctSheet')).length, await A.innerText('#acctSheet'));
  // the second device has a game of its own, further along
  let B = await open(pc), x;
  if (half !== 'b'){ await play(B, 2); await B.evaluate(() => { __bj.S.playPres = 1500; __bj.S.bankroll = 4321; __bj.touch(); __bj.saveLocal(); __bj.render(); }); await shut(B); const bs = await st(B), as = await st(A);
  sql.exec("UPDATE codes SET sent = 0"); await signIn(B, 'mike@example.com'); await B.fill('#acctCode', code()); await B.click('#acctGo'); await B.waitForSelector('.pickgame:visible'); await pic(B, '5-pick');
  const pick = (await B.innerText('#pickSheet')).replace(/\s+/g, ' '); check('two games: asked which to keep, both shown', /Which game do you want to keep/.test(pick) && /3 hands/.test(pick) && /2 hands/.test(pick) && /\$4,321/.test(pick), pick);
  await B.setViewportSize({ width:320, height:568 }); check('the question fits a small phone', await fit(B, '#pickSheet') && !(await small(B, '#pickSheet')).length); await B.setViewportSize({ width:1280, height:800 });
  await B.evaluate(() => __bj.hideSheets()); const gone = Date.now(), back = await B.waitForSelector('#pickSheet:visible', { timeout: 15000 }).then(() => Date.now() - gone, () => 0); console.log('back after', back, 'ms'); check('closed by something else, it comes back', back > 0, await B.evaluate(() => [...document.querySelectorAll('.sheet')].filter(x => !x.hidden).map(x => x.id).join()));   // the game looks once a second; a slow machine can take longer than the 1.6 seconds this used to allow await B.reload(); await B.waitForTimeout(3000); check('closed on the question: asked again, both games safe', await B.isVisible('#pickSheet') && (await st(B)).n === bs.n && sql.prepare('SELECT n FROM games').get().n === as.n, await st(B));
  await B.waitForTimeout(800); await B.click('[data-pick=acct]'); await B.waitForTimeout(3500); x = await st(B);
  check('the account’s game is now on both', x.chips === as.chips && x.n === as.n, [x, as]); check('reputation: the higher of the two, not both added', x.rep === Math.max(as.rep, bs.rep) && x.wk === as.wk, [as, bs, x]); check('the same rivals', x.rivals === as.rivals && x.rivals, [x.rivals, as.rivals]);
  await saved(B); await A.evaluate(() => __bj.acctCheck()); await A.waitForTimeout(3000); check('and back on the first', (await st(A)).rep === x.rep && (await st(A)).board === x.board, await st(A));
  // play on one, carry on with the other
  await play(A, 2); await saved(A); const a2 = await st(A); await B.reload(); await B.waitForTimeout(3500); x = await st(B); check('play on the phone, open the computer: the same game', x.n === a2.n && x.chips === a2.chips && x.rep === a2.rep, [a2, x]);
  // a hand in progress comes along, so a bad deal can't be left behind
  await shut(A); await A.evaluate(() => __bj.acctCheck()); await A.waitForTimeout(500); await shut(A);
  let mid = false; for (let i = 0; i < 300 && !mid; i++){ await shut(A); if (!(await tap(A, '^(Deal|Repeat)'))) await A.evaluate(() => { const x = [...document.querySelectorAll('#ctl button')].find(b => /\$25\b|^25$/.test((b.innerText + ' ' + (b.getAttribute('aria-label') || '')).trim()) && !b.disabled); if (x) x.click(); }); await A.waitForTimeout(60); mid = await A.evaluate(() => !!__bj.R && __bj.R.phase === 'player' && !__bj.busy); }
  await saved(A); const cards = p => p.evaluate(() => __bj.S.round ? JSON.stringify([__bj.S.round.dealer[0], __bj.S.round.hands.map(h => h.cards)].map(x => JSON.stringify(x))) : ''); await B.reload(); await B.waitForTimeout(3500);
  check('a hand half played is there too, the same cards (the face-down one is dealt again, as on any reopening)', mid && await cards(A) !== '' && await cards(B) === await cards(A), [mid, await cards(A), await cards(B)]);
  await shut(B); await play(B, 1); await saved(B); const b3 = await st(B); await tap(A, '^Stand');
  // the dealer draws first, then the page starts again with the other game: how long depends on the cards, so wait for the message itself, not a set time
  for (let i = 0; i < 80; i++){ if (await A.evaluate(() => !document.getElementById('fenceSheet').hidden && /another device/.test(document.getElementById('fenceSheet').innerText)).catch(() => false)) break; await A.waitForTimeout(250); }
  x = await st(A); check('finished on one: the other can’t finish it its own way', x.n === b3.n && x.chips === b3.chips, [b3, x]);
  check('and is told', /You played on another device/.test(await A.innerText('#fenceSheet')), await A.innerText('#fenceSheet')); await pic(A, '6-other-device');
  } else { sql.exec('UPDATE codes SET sent = 0'); await signIn(B, 'mike@example.com'); await B.fill('#acctCode', code()); await B.click('#acctGo'); await B.waitForTimeout(3500); check('a device with nothing played takes the account’s game, nothing asked', (await st(B)).n === (await st(A)).n && !(await B.isVisible('#pickSheet')), await st(B)); }
  if (half !== 'a'){
  // going broke can't be undone from the other device
  await shut(A); await shut(B); await B.evaluate(() => { window.stay = 1; }); await A.evaluate(() => { __bj.S.bankroll = 7; __bj.touch(); __bj.saveLocal(); __bj.newGame(true); }); await saved(A); const fresh = await st(A);
  await B.evaluate(() => { __bj.S.bankroll = 99999; __bj.touch(); __bj.saveLocal(); }); await B.waitForTimeout(4500); x = await st(B); check('an older copy never puts back what was lost', x.chips === fresh.chips && x.n === fresh.n, [fresh, x]);
  // offline
  down = true; await play(A, 2); const off = await st(A); check('offline: plays on, not saved yet', off.dirty === true && off.n === fresh.n + 2, off); await A.close(); A = await open(phone); check('closed and opened offline: nothing lost', (await st(A)).n === off.n);
  await shut(A); await A.click('#openMenu'); await A.click('#openAcct'); await A.waitForTimeout(400); check('and it says so', /Not saved to your account yet|Saving/.test(await A.innerText('#acctIn')));
  down = false; await A.evaluate(() => dispatchEvent(new Event('online'))); check('back online: it goes up', await saved(A)); await B.reload(); await B.waitForTimeout(3500); check('and is on the other device', (await st(B)).n === off.n, [off, await st(B)]);
  dropAnswers = 1; await A.evaluate(() => { __bj.touch(); __bj.saveLocal(); }); await A.waitForTimeout(700); await A.evaluate(() => { __bj.S.bankroll += 1; __bj.touch(); __bj.saveLocal(); __bj.acctPush(); }); check('an answer lost on the way: no harm', await saved(A) && (await st(A)).n === off.n, await st(A));
  await A.evaluate(() => { const h = __bj.hist, r = h[0]; for (let i = 0; i < 4000; i++) h.push({ ...r, t: r.t + i }); __bj.touch(); __bj.saveHistLocal(); __bj.saveLocal(); }); check('thousands of hands go up in parts', await saved(A) && sql.prepare("SELECT n FROM games WHERE email = 'mike@example.com'").get().n === off.n + 4000);
  await B.reload(); await B.waitForTimeout(4500); check('and come down whole', (await st(B)).n === off.n + 4000, (await st(B)).n);
  // the leaderboard: one player, one place
  await shut(A); await A.evaluate(() => { document.getElementById('openMenu').click(); document.getElementById('openBoard').click(); }); await A.fill('#lbName', 'Mike'); await A.click('#lbGo'); await A.waitForTimeout(700); await B.evaluate(() => __bj.lbSync()); await B.waitForTimeout(400);
  check('join on one, joined on both, one row', (await st(B)).name === 'Mike' && sql.prepare("SELECT COUNT(*) c FROM players WHERE name = 'Mike'").get().c === 1, [await st(B), sql.prepare('SELECT * FROM players').all()]);
  const guest = await device(390, 797), C = await open(guest); await play(C, 1); await shut(C); await C.click('#openMenu'); await C.click('#openBoard'); await C.waitForTimeout(300); check('not signed in: joining asks you to sign in', /To join the leaderboard, sign in first/.test(await C.innerText('#acctSheet')), await C.innerText('#acctSheet')); await pic(C, '7-join');
  // choosing this device's game instead, though the other device has played on since the question came up
  sql.exec('UPDATE codes SET sent = 0'); await C.evaluate(() => { __bj.S.bankroll = 1234; __bj.touch(); __bj.saveLocal(); }); await shut(C); await signIn(C, 'mike@example.com'); await C.fill('#acctCode', code()); await C.click('#acctGo'); await C.waitForSelector('.pickgame:visible'); const top = (await st(A)).rep;
  await A.evaluate(() => { __bj.touch(); __bj.saveLocal(); }); await saved(A); await C.waitForTimeout(800); await C.click('[data-pick=here]'); await C.waitForSelector('#acctIn:visible'); await saved(C); x = await st(C); check('keeping this device’s game: up it goes, the higher reputation with it', x.chips === 1234 && x.n === 1 && x.rep === top && sql.prepare('SELECT n FROM games').get().n === 1, [x, top]);
  await A.evaluate(() => __bj.acctCheck()); await A.waitForTimeout(3500); check('and the other device follows', (await st(A)).chips === 1234 && (await st(A)).n === 1, await st(A));
  // signing out, deleting
  await shut(B); await B.click('#openMenu'); await B.click('#openAcct'); await B.click('#acctOut'); check('signing out takes two taps', /Tap again/.test(await B.innerText('#acctOut'))); await B.click('#acctOut'); await B.waitForTimeout(3000); x = await st(B); check('signed out: a new game here, the account keeps its own', x.n === 0 && !x.name && sql.prepare('SELECT COUNT(*) c FROM games').get().c === 1, x);
  await shut(A); await A.click('#openMenu'); await A.click('#openAcct'); await A.click('#acctErase'); await A.click('#acctErase'); await A.waitForTimeout(800); check('deleted: account, game and place gone; the game here stays', !sql.prepare('SELECT COUNT(*) c FROM accounts').get().c && !sql.prepare('SELECT COUNT(*) c FROM hands').get().c && !sql.prepare("SELECT COUNT(*) c FROM players WHERE name = 'Mike'").get().c && (await st(A)).n === 1, await st(A));
  }
  check('no errors', !errs.length, errs);
  for (const b of all) await b.close(); srv.close(); fs.unlinkSync(file); console.log(fails.length ? 'FAIL: ' + fails.join('; ') : 'PASS'); process.exitCode = fails.length ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
