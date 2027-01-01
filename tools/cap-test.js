// The game ends in a win at Swordfish (Mike, 2026-12-28), and an emailed 6-digit code carries the same game on (Mike, 2027-01-01). The real
// game against the real services (signup/worker.js counts, scoreboard/worker.js signs in) on throwaway databases; the emails are caught
// here, never sent. Usage: node tools/cap-test.js [folder for pictures, or -] [a, b, c or d, for a quarter of it]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { DatabaseSync } = require('node:sqlite'), { pathToFileURL } = require('url');
const HOOK = 'window.__bj = { get S(){ return S; }, set hist(h){ history = h; }, render, saveLocal, newGame, prestige, levelOf, get queue(){ return sheetQueue; }, queueSheet, fenceSheet, okBtn, get hist(){ return history; }, get acct(){ return acct; }, get lb(){ return lb; }, get R(){ return R; }, get busy(){ return busy; }, touch, saveHistLocal, repNow, pastGames, lbFollow, gameStats, idbSaveRound };\nCAP.on = true;\n';
const shots = process.argv[2] === '-' ? '' : process.argv[2], half = process.argv[3] || '';
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-')); fs.copyFileSync(__dirname + '/../signup/worker.js', tmp + '/worker.mjs');
  const worker = (await import(pathToFileURL(tmp + '/worker.mjs').href)).default, sql = new DatabaseSync(':memory:');
  sql.exec(fs.readFileSync(__dirname + '/../signup/schema.sql', 'utf8'));
  const DB = { prepare(q){ let a = []; const o = { bind(...x){ a = x; return o; }, async first(){ return sql.prepare(q).get(...a) || null; }, async run(){ const m = {}; a.forEach((v, i) => m['?' + (i + 1)] = v); return sql.prepare(q).run(m); } }; return o; } };
  let open = true, down = false; const env = { DB, LIMIT: { limit: async () => ({ success: open }) } };
  const ask = async (o, origin, raw) => { const r = await worker.fetch(new Request('http://x/', { method:'POST', body: raw || JSON.stringify(o), headers: origin ? { origin } : {} }), env); return { status: r.status, ...(await r.json()) }; };
  const srv = http.createServer((q, s) => { let t = ''; q.on('data', d => t += d); q.on('end', async () => { if (down){ s.writeHead(500); return s.end('no'); }
    const r = await worker.fetch(new Request('http://x/', { method:q.method, ...(q.method === 'POST' ? { body:t } : {}) }), env); s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(await r.text()); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  // the accounts and the leaderboard
  fs.copyFileSync(__dirname + '/../scoreboard/worker.js', tmp + '/board.mjs'); const board = (await import(pathToFileURL(tmp + '/board.mjs').href)).default, bq = new DatabaseSync(':memory:'); bq.exec(fs.readFileSync(__dirname + '/../scoreboard/schema.sql', 'utf8'));
  const BDB = { prepare(q){ let a = []; const o = { bind(...x){ a = x; return o; }, async all(){ return { results: bq.prepare(q).all(...a) }; }, async first(){ return bq.prepare(q).get(...a) || null; }, async run(){ return bq.prepare(q).run(...a); }, now(){ return bq.prepare(q).run(...a); } }; return o; },
    async batch(l){ bq.exec('BEGIN'); try { l.forEach(x => x.now()); bq.exec('COMMIT'); } catch (e) { bq.exec('ROLLBACK'); throw e; } } };
  const mail = [], benv = { DB: BDB, EMAIL: { async send(m){ mail.push(m); } } }; let bdown = false;
  const bsrv = http.createServer((q, s) => { let t = ''; q.on('data', d => t += d); q.on('end', async () => { if (bdown) return q.socket.destroy(); const r = await board.fetch(new Request('http://x/', { method:q.method, ...(q.method === 'POST' ? { body:t } : {}) }), benv); s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(await r.text()); }); });
  await new Promise(r => bsrv.listen(0, '127.0.0.1', r));
  const bask = async o => (await board.fetch(new Request('http://x/', { method:'POST', body: JSON.stringify(o) }), benv)).json();
  const code = () => mail[mail.length - 1].subject.slice(0, 6), wrong = () => String((+code() + 1) % 1e6).padStart(6, '0'), later = () => bq.exec('UPDATE codes SET sent = 0, n = 1');
  const fails = [], errs = [], check = (n, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const rows = () => sql.prepare('SELECT email, test FROM signups ORDER BY email').all();

  // 1. the list on its own
  let g = await ask({ email:' Player@Example.com ' }); check('an address is kept, in lower case, as a test', g.ok && rows()[0].email === 'player@example.com' && rows()[0].test === 1, rows());
  g = await ask({ email:'player@example.com' }, 'https://ahnnyc.github.io'); check('again from the real game: one row, now real, same answer', g.ok && rows().length === 1 && rows()[0].test === 0, rows());
  await ask({ email:'player@example.com' }); check('a later preview leaves it real', rows()[0].test === 0);
  let bad = 0; for (const e of ['', 'x', 'a@b', 'a b@c.com', '<x>@c.com', 'a@c.com,b@c.com', 'a@@c.com', 'a@' + 'c'.repeat(260) + '.com', 5, null]) if ((await ask({ email:e })).status !== 400) bad++;
  check('bad addresses refused', bad === 0 && (await ask(null, null, 'nope')).status === 400 && (await ask(null, null, 'null')).status === 400 && rows().length === 1, bad);
  open = false; check('too many tries refused', (await ask({ email:'b@example.com' })).status === 429 && rows().length === 1); open = true;
  check('nothing reads the list back', (await worker.fetch(new Request('http://x/'), env)).status === 405);

  const got = () => sql.prepare('SELECT id, test FROM reached ORDER BY at').all(), one = 'ab'.repeat(16);
  g = await ask({ reached:one }, 'https://ahnnyc.github.io'); await ask({ reached:one }); check('reaching Swordfish is counted, the same phone only once', g.ok && got().length === 1 && got()[0].test === 0, got());
  bad = 0; for (const e of ['', 'x', 5, null, one + 'a', "'; DROP TABLE reached"]) if ((await ask({ reached:e })).status !== 400) bad++; check('a bad count is refused', !bad && got().length === 1, bad);
  sql.exec('DELETE FROM reached');

  // 2. the game
  const file = require('./page')('cap-page' + half + '.html', { hook: HOOK, rules: { fence:false, warn:false } }).slice(7);
  const html = fs.readFileSync(file, 'utf8'); if (!/const SIGNUP_URL = [^\n]*/.test(html)) throw new Error('SIGNUP_URL not found');
  fs.writeFileSync(file, html.replaceAll("location.protocol !== 'file:'", 'false').replace(/const SIGNUP_URL = [^\n]*/, "const SIGNUP_URL = 'http://127.0.0.1:" + srv.address().port + "/';").replace(/const LB_URL = [^\n]*/, "const LB_URL = 'http://127.0.0.1:" + bsrv.address().port + "/';"));
  // opened from a web address, as players do: opened as a file, the browser now and then came back from a reload with nothing saved (2027-01-01)
  const psrv = http.createServer((q, s) => { if (q.url !== '/'){ s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type':'text/html; charset=utf-8', 'cache-control':'no-store' }); s.end(fs.readFileSync(file)); });
  await new Promise(r => psrv.listen(0, '127.0.0.1', r)); const home = 'http://127.0.0.1:' + psrv.address().port + '/';
  const b = await chromium.launch();
  const phone = async (w = 390, h = 797, save = null) => { const c = await b.newContext({ viewport:{ width:w, height:h }, deviceScaleFactor:2, isMobile:true, hasTouch:true, reducedMotion:'reduce' }); if (!shots) await c.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    if (save) await c.addInitScript(s => { if (!localStorage.getItem('cg.state.v3')) for (const k in s) localStorage.setItem(k, s[k]); }, save); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(home); await p.waitForTimeout(1200); return p; };
  const near = p => p.evaluate(() => { const S = __bj.S; S.bankroll = 12000; S.playPres = 9999.9; S.level = S.gifted = 2; S.lineChecked = 2; S.shark = 0; __bj.render(); });
  const vis = (p, id) => p.evaluate(i => !document.getElementById(i).hidden, id);
  const shot = async (p, n) => { if (shots) await p.screenshot({ path: shots + '/' + n + '.png' }); };
  // plays real hands with the real buttons until the ending shows
  // (counts hands really dealt: a tap on Deal the table wasn't ready for used to use up one of the 14 tries on a slow machine, 2027-01-01)
  const play = async (p, max = 14) => { const hands = () => p.evaluate(() => __bj.hist.length), h0 = await hands(), t0 = Date.now(); let n = 0;
    for (; n < max && Date.now() - t0 < 120000; n = await hands() - h0){
      if (await p.evaluate(() => !!__bj.S.dead)) return n;
      await p.evaluate(() => { if (!__bj.S.bet) { const c = [...document.querySelectorAll('.chipbtn, #chips button, .chip')].find(x => x.offsetParent && !x.disabled); if (c) c.click(); } });
      for (let i = 0; i < 60; i++){
        const s = await p.evaluate(() => { const S = __bj.S; if (S.dead) return 'dead'; const f = document.getElementById('fenceSheet'); if (!f.hidden){ const x = [...f.querySelectorAll('#fenceBtns button')].pop(); x && x.click(); return 'msg'; }
          const bs = [...document.querySelectorAll('#actions button')].filter(x => x.offsetParent && !x.disabled), by = r => bs.find(x => r.test(x.textContent.trim()));
          const x = by(/^(No thanks|Decline|No insurance|No$)/i) || by(/^Stand/i) || by(/^(Rebet|Repeat|Deal)/i); if (x){ const d = /^(Rebet|Repeat|Deal)/i.test(x.textContent.trim()); x.click(); return d ? 'deal' : 'move'; } return bs.map(x => x.textContent).join('|'); });
        if (s === 'dead') return n; await p.waitForTimeout(150); if (s === 'deal' && i) break; } }
    return -1; };

  let p, t, saved; if (!half || half === 'a'){
  p = await phone(); await near(p); check('one point short: still playing', await p.evaluate(() => !__bj.S.dead && __bj.levelOf(__bj.prestige()) === 2));
  check('not counted before the end', got().length === 0, got()); down = true;
  const played = await play(p); check('playing real hands wins the game at Swordfish', played >= 0, played);
  await p.waitForFunction(() => !document.getElementById('fenceSheet').hidden, null, { timeout:12000 }).catch(() => {});
  t = await p.evaluate(() => document.getElementById('fenceSheet').innerText); check('it says you made it, and Swordfish', /You made it!/i.test(t) && /Swordfish/i.test(t) && !/\$50,000|credit/i.test(t), t);
  await p.waitForTimeout(shots ? 4000 : 900); await shot(p, '1-you-win');
  check('no connection at the win: not counted yet, and the win still shows', got().length === 0, got()); down = false;
  saved = await p.evaluate(() => __bj.S.dead.chips); await p.reload(); await p.waitForTimeout(1500);
  check('closing the game there comes back to Keep playing', await vis(p, 'capSheet') && !(await vis(p, 'deadSheet')) && await p.evaluate(() => __bj.S.dead.chips) === saved);
  await p.waitForTimeout(800); await shot(p, '2-email');
  check('counted when the game is next opened, and no email goes to the waiting list', got().length === 1 && rows().length === 1, [got(), rows()]);
  await p.reload(); await p.waitForTimeout(1500); check('opening it again doesn’t count twice', got().length === 1, got());
  const box = await p.evaluate(() => { const q = document.querySelector('#capSheet .panel'), small = [...q.querySelectorAll('*')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.textContent); return { wide: q.scrollWidth > q.clientWidth, small }; });
  check('fits the width, no lettering under 16 pixels', !box.wide && !box.small.length, box);
  await p.mouse.click(5, 5); check('a tap outside doesn’t close it', await vis(p, 'capSheet'));
  t = await p.innerText('#capSheet'); check('no more waiting-list words', !/high-roller|coming|when they open|tournament/i.test(t), t);
  check('asks for an email, one main button', await p.isVisible('#acctEmail') && await p.isVisible('#acctSend') && !(await p.isVisible('#capKeep')) && !(await p.isVisible('#acctCode')));
  await p.tap('#capNew'); check('starting a new game takes two taps', await p.evaluate(() => !!__bj.S.dead) && /Tap again/.test(await p.innerText('#capNew')));
  await p.tap('#capNew'); await p.waitForTimeout(600);
  g = await p.evaluate(() => ({ dead: __bj.S.dead, money: __bj.S.bankroll, lvl: __bj.S.level, due: !!__bj.S.capDue })); check('a new game starts from the beginning', !g.dead && g.money === 3000 && g.lvl === 0 && !g.due && !(await vis(p, 'capSheet')), g);

  await near(p); await play(p); await p.waitForTimeout(1200); check('a second win on the same phone doesn’t count twice', await p.evaluate(() => !!__bj.S.dead) && got().length === 1, got());

  // a message already waiting, and the juice man's bill, can't get in ahead of the win
  p = await phone(); await p.evaluate(() => { __bj.queueSheet(() => __bj.fenceSheet('Bill', '', 'x', [__bj.okBtn()])); __bj.S.bankroll = 12000; __bj.S.level = __bj.S.gifted = 2; __bj.S.playPres = 26000; __bj.render(); });
  await p.waitForFunction(() => !document.getElementById('fenceSheet').hidden, null, { timeout:12000 }).catch(() => {});
  await p.waitForTimeout(500); check('another phone counts, at the win itself', got().length === 2, got());
  t = await p.evaluate(() => document.getElementById('fenceH').textContent); g = await p.evaluate(() => [__bj.S.level, __bj.S.dead && __bj.S.dead.cap]); check('the win comes first, even for a jump past Swordfish', t === 'You made it!' && g[0] === 3 && g[1], [t, g]);
  // already Swordfish or higher before this: plays on
  p = await phone(); await p.evaluate(() => { __bj.S.level = __bj.S.gifted = 3; __bj.S.playPres = 24999; __bj.render(); __bj.S.playPres = 25001; __bj.render(); }); await p.waitForTimeout(2500);
  g = await p.evaluate(() => [__bj.S.level, !!__bj.S.dead]); check('a game already at Swordfish plays on to Shark, and isn’t counted', g[0] === 4 && !g[1] && got().length === 2, [g, got()]);
  }

  // 3. carrying on with the same game (Mike, 2027-01-01)
  const err = q => q.evaluate(() => { const e = document.getElementById('acctErr'); return e.hidden ? '' : e.textContent; });
  const jump = async q => { await q.evaluate(() => { __bj.S.bankroll = 12000; __bj.S.level = __bj.S.gifted = 2; __bj.S.playPres = 9999.9; __bj.S.lineChecked = 2; __bj.render(); }); await play(q); };
  // on the ending, as a phone that won there: played once for real, then the same save put on each new phone
  let won = null; const capped = async (w, h) => { if (!won){ const q = await phone(); await jump(q); await q.waitForTimeout(500); won = await q.evaluate(() => ({ 'cg.state.v3': localStorage.getItem('cg.state.v3'), 'cg.history.v2': localStorage.getItem('cg.history.v2'), 'vw.reached': 'sent' })); await q.context().close(); }
    const q = await phone(w, h, won); await q.waitForFunction(() => !document.getElementById('capSheet').hidden, null, { timeout:8000 }); await q.waitForTimeout(900); return q; };
  const atCap = async q => { await q.reload(); await q.waitForFunction(() => !document.getElementById('capSheet').hidden, null, { timeout:8000 }); await q.waitForTimeout(900); };
  const snap = q => q.evaluate(() => { const S = __bj.S; return { chips: S.bankroll, card: S.card, pm: S.pm || 0, shark: S.shark, stash: JSON.stringify((S.stash || []).map(x => x.item)), hands: __bj.hist.length, game: S.session, pres: Math.floor(__bj.prestige()), rep: __bj.repNow(), lvl: S.level, dead: !!S.dead, due: !!S.capDue, wins: S.cash.filter(c => c.k === 'won').length, trips: S.sessions.length }; });
  const same = (a, c) => ['chips', 'card', 'pm', 'shark', 'stash', 'hands', 'game', 'pres', 'rep', 'lvl', 'trips'].every(k => a[k] === c[k]);
  const shut = q => q.evaluate(() => document.querySelectorAll('.sheet').forEach(s => s.hidden = true));
  const hand = async q => { const n = await q.evaluate(() => __bj.hist.length); for (let i = 0; i < 300 && await q.evaluate(() => __bj.hist.length) === n; i++){ await shut(q); await q.evaluate(() => { const bs = [...document.querySelectorAll('#actions button')].filter(x => x.offsetParent && !x.disabled), by = r => bs.find(x => r.test(x.textContent.trim()));
      const x = by(/^(No thanks|Decline|No insurance|No$)/i) || by(/^Stand/i) || by(/^(Rebet|Repeat|Deal)/i); if (x) return x.click(); if (!__bj.S.bet && !__bj.S.round){ const c = [...document.querySelectorAll('.chipbtn, #chips button, .chip')].find(x => x.offsetParent && !x.disabled); if (c) c.click(); } }); await q.waitForTimeout(100); }
    await q.waitForFunction(() => !__bj.busy, null, { timeout:15000 }); return (await q.evaluate(() => __bj.hist.length)) - n; };
  const send = async (q, mailTo) => { later(); await q.fill('#acctEmail', mailTo); await q.tap('#acctSend'); await q.waitForSelector('#acctCode:visible', { timeout:5000 }); };
  const enter = async (q, c) => { await q.fill('#acctCode', c); await q.tap('#acctGo'); };
  const on = q => q.waitForFunction(() => !__bj.S.dead, null, { timeout:6000 }).then(() => true, () => false);
  const upTo = q => q.waitForFunction(() => __bj.acct.s && !__bj.acct.dirty, null, { timeout:8000 }).then(() => true, () => false);
  let was, now;
  if (!half || half === 'b'){
  p = await phone(); await p.evaluate(() => { const S = __bj.S; S.stash = [{ oid:'watch', item:'a Louis Vuitton bag', art:'👜', paid:900, game:S.session, t:Date.now() }]; S.shark = 500; S.sharkNext = 9999; });
  await jump(p); await p.waitForTimeout(500); await atCap(p); was = await snap(p); check('at the ending: one win on the record', was.dead && was.wins === 1 && was.lvl === 3, was); await shot(p, '2-email');
  await p.tap('#acctSend'); check('empty: says so', /doesn’t look like an email/.test(await err(p)), await err(p));
  bdown = true; await p.fill('#acctEmail', 'Win@Example.com'); await p.tap('#acctSend'); await p.waitForTimeout(600); check('no answer: says so, keeps the address, can try again', /didn’t go through/.test(await err(p)) && await p.inputValue('#acctEmail') === 'Win@Example.com' && await p.isEnabled('#acctSend'), await err(p));
  await p.context().setOffline(true); await p.tap('#acctSend'); await p.waitForTimeout(400); check('offline: says so', /You’re offline/.test(await err(p)), await err(p)); await p.context().setOffline(false); bdown = false;
  await send(p, 'win@example.com'); t = await p.innerText('#capSheet'); check('the code step says where it went', /We sent a 6-digit code to win@example\.com/.test(t) && mail.length === 1, t); await p.waitForTimeout(300); await shot(p, '3-code');
  await p.tap('#acctBack'); check('use another email: back to the email step', await p.isVisible('#acctEmail') && !(await p.isVisible('#acctCode')));
  await p.tap('#acctSend'); await p.waitForTimeout(400); check('asked again at once: wait a minute, still on the email step', /Too many tries/.test(await err(p)) && await p.isVisible('#acctSend'), await err(p));
  await send(p, 'win@example.com'); await atCap(p); check('closed between email and code: comes back to where to type it', await p.isVisible('#acctCode') && /win@example\.com/.test(await p.innerText('#acctSent')) && same(was, await snap(p)));
  await enter(p, '12'); check('too short: says so', /all 6 digits/.test(await err(p)));
  await enter(p, wrong()); await p.waitForTimeout(400); check('wrong code: says so, still here, game untouched', /isn’t right/.test(await err(p)) && await p.isVisible('#acctCode') && same(was, await snap(p)) && (await snap(p)).dead, await err(p));
  bdown = true; await enter(p, code()); await p.waitForTimeout(500); check('lost connection on the code: can try again', /didn’t go through/.test(await err(p)) && await p.isEnabled('#acctGo'), await err(p)); bdown = false;
  bq.exec('UPDATE codes SET exp = 1'); await enter(p, code()); await p.waitForTimeout(400); check('expired code: back to asking for a new one, address kept', /run out/.test(await err(p)) && await p.isVisible('#acctSend') && await p.inputValue('#acctEmail') === 'win@example.com', await err(p));
  await send(p, 'win@example.com'); for (let i = 0; i < 5; i++){ await enter(p, wrong()); await p.waitForTimeout(250); } await enter(p, code()); await p.waitForTimeout(400); check('five wrong tries: a new code is needed', /run out/.test(await err(p)) && await p.isVisible('#acctSend'), await err(p));
  await send(p, 'win@example.com'); await enter(p, code()); check('the right code carries on', await on(p)); now = await snap(p);
  check('the same game: chips, debts, things, history, reputation, Swordfish', same(was, now), [was, now]); check('the ending is off the record', !now.dead && !now.due && now.wins === 0, now); check('nothing in the way of playing', !(await vis(p, 'capSheet')) && !(await vis(p, 'acctSheet')));
  check('signed in, and the game is in the account', await upTo(p)); check('still nobody on the waiting list', !rows().some(x => x.email !== 'player@example.com'), rows());
  const h = await hand(p); await p.waitForTimeout(800); g = await snap(p); check('another hand plays', h === 1 && g.hands === was.hands + 1 && !g.dead && g.lvl >= 3, g); await shut(p); await shot(p, '4-playing-on');
  await p.reload(); await p.waitForTimeout(2500); g = await snap(p); check('reloaded: still playing, no second ending', !g.dead && !g.due && g.wins === 0 && g.hands === was.hands + 1 && !(await vis(p, 'capSheet')), g);
  await p.evaluate(() => { __bj.S.playPres = 24999; __bj.render(); __bj.S.playPres = 25001; __bj.render(); }); await p.waitForTimeout(600); g = await snap(p); check('and climbs on to Shark', g.lvl === 4 && !g.dead, g);
  // the leaderboard: one game, and rivals past Swordfish
  g = await p.evaluate(() => { __bj.lb.chase = null; __bj.lbFollow(); const me = Math.floor(__bj.prestige()); return { s: __bj.lb.chase.list.filter(x => x.p > me).length, me }; }); check('rivals wait past Swordfish too', g.s > 0, g);
  await shut(p); await p.evaluate(() => { __bj.S.bankroll = 5; __bj.S.round = null; __bj.render(); }); const end = (await snap(p)).rep; await p.evaluate(() => __bj.newGame(false)); g = await p.evaluate(() => ({ past: __bj.pastGames().length, trips: __bj.S.sessions.length, rep: __bj.repNow(), lb: __bj.lb.best && __bj.lb.best.p })); check('ended for real later: one past game, counted once', g.past === 1 && g.trips === 2 && g.rep === end && g.lb === end, g);

  // signed in already: one button. This is the same player's next game, so it ends at Swordfish again
  await jump(p); await p.waitForTimeout(500); await atCap(p); was = await snap(p); check('the next game ends at Swordfish as usual', was.dead && was.wins === 1, was);
  check('signed in: one Keep playing button, no code', await p.isVisible('#capKeep') && !(await p.isVisible('#acctEmail')) && !(await p.isVisible('#acctCode')) && /win@example\.com/.test(await p.innerText('#capWho'))); await shot(p, '5-signed-in');
  let n = mail.length; bdown = true; await p.tap('#capKeep'); check('it carries on, even offline, with no email', await on(p) && same(was, await snap(p)) && mail.length === n, [was, await snap(p)]); bdown = false; await p.evaluate(() => dispatchEvent(new Event('online'))); check('and goes up once back online', await upTo(p));
  // signed out from elsewhere while on the screen
  await p.evaluate(() => __bj.newGame(false)); await jump(p); await p.waitForTimeout(500); await atCap(p); bq.exec('DELETE FROM sessions'); await p.evaluate(() => dispatchEvent(new Event('online'))); await p.waitForTimeout(700); check('signed out elsewhere: asks for the email again', await p.isVisible('#acctEmail') && /signed out/.test(await err(p)), await err(p));

  // a game that ended here before this existed (no game number kept)
  p = await capped(); await p.evaluate(() => { delete __bj.S.dead.game; __bj.touch(); __bj.saveLocal(); }); await atCap(p); was = await snap(p); await send(p, 'old@example.com'); await enter(p, code()); check('a game already sitting on the ending carries on', await on(p) && same(was, await snap(p)) && (await snap(p)).wins === 0, [was, await snap(p)]);
  // a marker due at the end of the very day it was won isn't forgotten
  p = await capped();
  await p.evaluate(() => { const S = __bj.S, h = __bj.hist[0]; while (__bj.hist.length < 75) __bj.hist.push({ ...h, t: h.t + __bj.hist.length }); S.staySeen = 74; S.debtSeen = 74; S.line = { id:'marker', name:'a casino marker', limit:100000, rate:0 }; S.card = 1000; S.mDue = 1; __bj.saveHistLocal(); __bj.touch(); __bj.saveLocal(); for (let i = 1; i < 75; i++) __bj.idbSaveRound(i, localStorage.getItem('cg.state.v3')); });   // in both of the places real hands are kept
  await p.waitForTimeout(300); await atCap(p); was = await snap(p);
  check('held back while the win stands', was.card === 1000 && was.hands === 75, was); await send(p, 'due@example.com'); await enter(p, code()); await on(p); g = await snap(p); check('a marker due that day is cashed on carrying on', g.card === 0 && g.chips === was.chips - 1000, [was, g]);
  }
  if (!half || half === 'c'){
  // the account already holds another game
  const other = async (to, swapped) => { later(); await bask({ do:'code', email:to }); const s = (await bask({ do:'enter', email:to, code: code() })).s; await bask({ do:'put', s, base:0, push:'ab'.repeat(8), sealed: otherSave.sealed, meta: otherSave.meta, from:0, rounds: otherSave.rounds }); if (swapped) bq.prepare('UPDATE accounts SET swapped = 1 WHERE email = ?').run(to); return s; };
  let q0 = await phone(); later(); await hand(q0); const otherSave = await q0.evaluate(() => ({ sealed: localStorage.getItem('cg.state.v3'), rounds: __bj.hist, meta: { l:0, p:Math.floor(__bj.prestige()), c:__bj.S.bankroll, h:__bj.hist.length, t:Date.now(), R:__bj.repNow() } })), theirs = await snap(q0);
  await other('two@example.com'); p = await capped(); was = await snap(p); await send(p, 'two@example.com'); await enter(p, code()); await p.waitForSelector('#pickSheet:not([hidden])'); t = await p.innerText('#pickSheet'); check('another game in the account: asked which to keep', /Which game do you want to keep/i.test(t) && /Swordfish/.test(t), t); await p.waitForTimeout(800); await shot(p, '6-which-game');
  await p.reload(); await p.waitForTimeout(2600); check('closed on the question: asked again', await vis(p, 'pickSheet') && same(was, await snap(p)));
  await p.waitForTimeout(800); bdown = true; await p.tap('[data-pick=here]'); await p.waitForTimeout(700); check('no connection on the answer: still asked, nothing lost', await vis(p, 'pickSheet') && !(await p.evaluate(() => document.getElementById('pickErr').hidden)) && (await snap(p)).chips === was.chips); bdown = false;
  await p.tap('[data-pick=here]'); check('this device’s game: carries on', await on(p) && same(was, await snap(p)) && (await snap(p)).wins === 0, [was, await snap(p)]); check('and takes the account’s place', await upTo(p) && bq.prepare("SELECT n FROM games WHERE email = 'two@example.com'").get().n === was.hands);
  await other('three@example.com'); p = await capped(); await send(p, 'three@example.com'); await enter(p, code()); await p.waitForSelector('#pickSheet:not([hidden])'); await p.waitForTimeout(800); await p.tap('[data-pick=acct]'); await p.waitForTimeout(3000); g = await snap(p); check('the account’s game: loads, no ending', g.chips === theirs.chips && g.hands === theirs.hands && !g.dead && !(await vis(p, 'capSheet')), [theirs, g]);
  // the account's one replacement is already used: it used to take its own game with no question
  await other('four@example.com', true); p = await capped(); was = await snap(p); await send(p, 'four@example.com'); await enter(p, code()); await p.waitForSelector('#pickSheet:not([hidden])'); await p.waitForTimeout(900); t = await p.innerText('#pickSheet');
  check('replaced once already: says so, the Swordfish game is not lost', /already has a game/i.test(t) && /Use another email/.test(t) && same(was, await snap(p)) && (await snap(p)).dead, t); await shot(p, '6b-used-email');
  await p.reload(); await p.waitForTimeout(2600); check('closed there: same question again', /Use another email/.test(await p.innerText('#pickSheet')) && same(was, await snap(p))); await p.waitForTimeout(800);
  await p.tap('[data-pick=here]'); await p.waitForSelector('#acctEmail:visible'); check('another email: back to the email step, game safe', same(was, await snap(p)) && !(await p.evaluate(() => __bj.acct.s)) && bq.prepare("SELECT n FROM games WHERE email = 'four@example.com'").get().n === theirs.hands);
  await p.waitForTimeout(800); await send(p, 'five@example.com'); await enter(p, code()); check('and it carries on under that one', await on(p) && same(was, await snap(p)));
  // once the account's game is the one that carried on, a second device can't bring the ending back
  later(); const d2 = await phone(); await d2.evaluate(() => document.getElementById('openMenu').click()); await d2.tap('#openAcct'); check('the sign-in screen has its boxes back', await d2.isVisible('#acctSheet #acctEmail') && (await d2.innerText('#acctGo', { timeout:1000 }).catch(() => 'Sign in')) !== 'Keep playing'); await send(d2, 'five@example.com'); await enter(d2, code()); await d2.waitForTimeout(3500); g = await snap(d2); check('a second device gets the carried-on game', g.hands === was.hands && !g.dead && g.lvl === 3, g);
  }
  // small and large phones, for the look
  if (!half || half === 'd') for (const [w, h] of [[320, 568], [375, 667], [430, 932]]){ p = await capped(w, h);
    const q = await p.evaluate(() => { const x = document.querySelector('#capSheet .panel'), n = document.getElementById('capNew'); n.scrollIntoView(); const r = n.getBoundingClientRect(); const o = { wide: x.scrollWidth > x.clientWidth, reach: r.bottom <= innerHeight + 1 }; x.scrollTop = 0; return o; }); check(w + ' wide: fits, and every button can be reached', !q.wide && q.reach, q); await shot(p, '7-' + w);
    // the keyboard takes about 260 points, plus its bar: the box and its button must both still show
    const up = h - 300, seen = (a, c) => p.evaluate(([a, c]) => [a, c].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), [a, c]);
    await p.setViewportSize({ width:w, height:up }); await p.focus('#acctEmail'); await p.waitForTimeout(300); let s = await seen('#acctEmail', '#acctSend'); check(w + ' wide, keyboard up: the email box and its button show', s[0] && s[1], s); await shot(p, '8-' + w + '-keyboard-email');
    later(); await p.fill('#acctEmail', 'w' + w + '@example.com'); await p.tap('#acctSend'); await p.waitForSelector('#acctCode:visible'); await p.waitForTimeout(200); s = await seen('#acctCode', '#acctGo'); check(w + ' wide, keyboard up: the code box and its button show', s[0] && s[1], s); await shot(p, '9-' + w + '-keyboard-code');
    await p.fill('#acctCode', wrong()); await p.evaluate(() => { document.querySelector('#capSheet .panel').scrollTop = 60; document.getElementById('acctGo').click(); }); await p.waitForTimeout(500); s = await seen('#acctCode', '#acctErr'); check(w + ' wide, keyboard up: so does a wrong-code message', s[0] && s[1], s); }
  check('no errors', !errs.length, errs);
  await b.close(); srv.close(); bsrv.close(); psrv.close(); fs.rmSync(file, { force:true }); console.log(fails.length ? 'FAILED: ' + fails.join('; ') : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
