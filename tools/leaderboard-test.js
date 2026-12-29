// The leaderboard (Mike, 2026-12-27): the real game against the real scoreboard code (scoreboard/worker.js) on a throwaway
// database, so only Cloudflare itself is missing. Usage: node tools/leaderboard-test.js [folder for pictures]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const HOOK = 'window.__bj = { get S(){ return S; }, get R(){ return R; }, set hist(h){ history = h; }, get hist(){ return history; }, get lb(){ return lb; }, render, saveLocal, newGame, prestige, welcomeBack, lbSession, lbSync, lbBest, lbTry(){ lbRender(); $("lbSheet").hidden = false; lbToMe(); }, lbBots, lbChase, CAP, lbRows, lbAfterHand };\n';
const shots = process.argv[2];
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'board-')); fs.copyFileSync(__dirname + '/../scoreboard/worker.js', tmp + '/worker.mjs');
  const sql = new DatabaseSync(':memory:'), worker = require('./signed-in').signedIn((await import('file://' + tmp + '/worker.mjs')).default, sql);
  sql.exec(fs.readFileSync(__dirname + '/../scoreboard/schema.sql', 'utf8'));
  const DB = { prepare(q){ let a = []; const o = { bind(...x){ a = x; return o; }, async all(){ return { results: sql.prepare(q).all(...a) }; }, async first(){ return sql.prepare(q).get(...a) || null; }, async run(){ return sql.prepare(q).run(...a); } }; return o; } };
  let calls = 0;
  const ask = async (o, raw) => { const r = await worker.fetch(new Request('http://x/', { method:'POST', body: raw || JSON.stringify(o) }), { DB }); return { status: r.status, ...(await r.json()) }; };
  const srv = http.createServer((q, s) => { let t = ''; q.on('data', d => t += d); q.on('end', async () => { calls++;
    const r = await worker.fetch(new Request('http://x/', { method:q.method, ...(q.method === 'POST' ? { body:t } : {}) }), { DB }); s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(await r.text()); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const fails = [], errs = [], check = (n, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const id = c => c.repeat(32), day = 864e5, now = Date.now();

  // 1. the scoreboard on its own
  const sv = (c, name, p, m, at, r = 1) => ask({ do:'save', id:id(c), ...(name ? { name } : {}), p, m, r, at });
  await sv('a', 'Lucky Lou', 412600, 1284000, now, 5); await sv('b', 'Big Tuna', 6810, -4200, now - 5 * day, 2);
  let g = await sv('c', 'Jo', 2075, 8650, now - day);
  check('ordered by prestige', g.rows.map(x => x.name).join() === 'Lucky Lou,Big Tuna,Jo', g);
  check('secret codes never sent', !/[a-c]{32}/.test(JSON.stringify(g)) && g.rows[2].you && !g.rows[0].you, g);
  check('same name refused', (await sv('d', 'lucky  LOU', 1, 1, now)).error === 'taken');
  g = await sv('c', null, 50, 3000, now); check('a worse game leaves the best one', g.rows[2].p === 2075 && g.rows[2].m === 8650 && g.rows[2].at >= now - 1000, g.rows[2]);
  g = await sv('c', null, 2075, 1, now - 2 * day); check('a late older report changes nothing', g.rows[2].m === 8650, g.rows[2]);
  g = await sv('c', null, 2100, 700, now); check('a better game takes over with its money', g.rows[2].p === 2100 && g.rows[2].m === 700, g.rows[2]);
  check('no name, no joining', (await sv('e', null, 5, 5, now)).error === 'not joined');
  check('nonsense refused', (await ask({ do:'save', id:id('e'), name:'x', p:'9', m:0, r:0, at:1 })).status === 400 && (await ask({ do:'save', id:'1', name:'x', p:1, m:0, r:0, at:1 })).status === 400 && (await ask(null, 'nope')).status === 400 && (await ask(null, 'null')).status === 400);
  g = await sv('e', '<b>\u202eA very long name indeed', 1, 1, now + 9 * day); check('names cleaned, future dates held to now', g.rows[3].name.length <= 16 && !/[<>\u202e]/.test(g.rows[3].name) && g.rows[3].at <= Date.now(), g.rows[3]);
  await ask({ do:'leave', id:id('e') }); check('leaving deletes the row', sql.prepare('SELECT COUNT(*) c FROM players').get().c === 3);
  for (let i = 0; i < 105; i++) sql.prepare('INSERT INTO players VALUES (?,?,?,?,?,?,?,?)').run('f' + i, 'f' + i, 'F' + i, 3000 + i, 1, 1, now, now);
  g = await ask({ do:'look', id:id('c') }); check('below the top 100 you still see your own place', g.rows.length === 101 && g.rows[100].n === 108 && g.rows[100].name === 'Jo', g.rows[100]);
  sql.exec("DELETE FROM players WHERE id LIKE 'f%'");

  // 2. the game
  const file = require('./page')('lb-page.html', { hook: HOOK, rules: { fence:false, warn:false } }).slice(7), html = require('./signed-in').accountOff(fs.readFileSync(file, 'utf8')).replace("let lbTab = 'week'", "let lbTab = 'best'");   // this one checks the Best trips board; week-race-test.js has the weekly race and the report
  if (!html.includes("let lbTab = 'best'")) throw new Error('lbTab not found');
  if (!/const LB_URL = [^\n]*/.test(html)) throw new Error('LB_URL not found');
  // the computer players are off for the checks of the real board, and checked on their own at the end
  const page = (u, bots) => { fs.writeFileSync(file, html.replace(/const LB_URL = [^\n]*/, "const LB_URL = '" + u + "';").replace('const LB_BOTS = [', bots ? 'const LB_BOTS = [' : 'const LB_BOTS = [], LB_NONE = [').replace('const LB_RIVALS = [', bots ? 'const LB_RIVALS = [' : 'const LB_RIVALS = [], LB_NOBODY = [')); return 'file://' + file; };
  const b = await chromium.launch(), ctx = await b.newContext({ viewport:{ width:390, height:797 }, deviceScaleFactor:2, isMobile:true, hasTouch:true, reducedMotion:'reduce' });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const open = async u => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(u); await p.waitForTimeout(1200); return p; };
  let p = await open(page('')); await p.click('#openMenu'); check('no address: the button stays away', !(await p.isVisible('#openBoard'))); await p.close();
  const URL = page('http://127.0.0.1:' + srv.address().port + '/'), c0 = calls;
  const c2 = await b.newContext({ viewport:{ width:390, height:797 }, isMobile:true, hasTouch:true, reducedMotion:'reduce' }); await c2.route(/fonts/, r => r.abort());
  const q = await c2.newPage(); q.on('pageerror', e => errs.push(e.message)); await q.goto(URL); await q.waitForTimeout(2000);
  check('a first visit opens straight at the table, nothing asked for', calls === c0 && !(await q.isVisible('#lbSheet')), calls - c0); await c2.close();
  p = await open(URL);
  const pic = n => shots ? p.screenshot({ path: shots + '/' + n + '.png' }) : null;
  const fit = sel => p.evaluate(s => { const n = document.querySelector(s + ' .panel'); return n.scrollWidth <= n.clientWidth; }, sel);
  await p.evaluate(t => { const { S } = __bj; S.playPres = 17240; S.bankroll = 40000; S.card = 8500; S.shark = 0; S.updatedAt = Date.now(); __bj.hist = [{ t, s:S.session, b:40000, d:[0, 9], h:[{ c:[0, 9], bet:25, r:'push', n:0 }], w:25, n:0, tb:0 }]; localStorage.setItem('cg.history.v2', JSON.stringify(__bj.hist)); __bj.render(); __bj.saveLocal(); }, now);
  if (await p.isVisible('.sheet:not([hidden]) [data-close]')) await p.click('.sheet:not([hidden]) [data-close]');
  await p.evaluate(() => document.querySelectorAll('.sheet').forEach(s => s.hidden = true));
  await p.click('#openMenu'); await pic('menu'); await p.click('#openBoard'); check('not joined: asked for a name', await p.isVisible('#lbJoinSheet')); 
  await p.click('#lbGo'); check('empty name explained', /Type a name/.test(await p.innerText('#lbErr')));
  await p.fill('#lbName', 'jo'); await p.click('#lbGo'); await p.waitForTimeout(500); check('taken name explained', /already has that name/.test(await p.innerText('#lbErr')), await p.innerText('#lbErr'));
  check('join screen fits', await fit('#lbJoinSheet')); await p.fill('#lbName', 'Sam'); await pic('join'); await p.click('#lbGo'); await p.waitForTimeout(600);
  const me = () => p.evaluate(() => { const x = document.querySelector('#lbList .me'); return x ? x.innerText.replace(/\s+/g, ' ') : ''; });
  check('joined, with prestige and money minus debts', /^2 Sam ?You Swordfish · 17,240 \$31,500 played today$/.test(await me()), await me());
  check('others show too, and a debt reads below zero', /Big Tuna.*Barracuda · 6,810.*−\$4,200.*played 5 days ago/s.test((await p.innerText('#lbList')).replace(/\n/g, ' ')), await p.innerText('#lbList')); check('board fits', await fit('#lbSheet')); await pic('board');
  const small = await p.evaluate(() => [...document.querySelectorAll('#lbSheet *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && parseFloat(getComputedStyle(x).fontSize) < 16).length); check('no lettering under 16px', small === 0, small);

  // a new session: the game opened again, then back after 10 minutes away
  await p.close(); p = await open(URL); await p.waitForTimeout(800);
  check('reopening: the report, one screen', await p.isVisible('#wkReport') && !(await p.isVisible('#lbSheet')));
  await p.waitForTimeout(900); await p.click('#fenceBtns button >> nth=1'); await p.waitForTimeout(900); check('See the board opens it', await p.isVisible('#lbSheet')); await p.click('[data-tab=best]'); check('with me on it', /Sam/.test(await me())); await pic('session');
  await p.waitForTimeout(800); await p.click('#lbSheet [data-close]'); check('Done closes it', !(await p.isVisible('#lbSheet')));
  const hide = v => p.evaluate(v => { Object.defineProperty(document, 'visibilityState', { configurable:true, get: () => v }); dispatchEvent(new Event('visibilitychange')); }, v);
  await hide('hidden'); await p.evaluate(() => { const n = Date.now; Date.now = () => n() + 11 * 60 * 1000; }); await hide('visible'); await p.waitForTimeout(800);
  check('back after 10 minutes: the report again', await p.isVisible('#wkReport')); await p.waitForTimeout(800); await p.click('#fenceBtns button'); await p.waitForTimeout(900); check('Play goes straight to the table', !(await p.isVisible('#lbSheet')) && !(await p.isVisible('#fenceSheet')));
  await p.evaluate(() => { __bj.lbSession(); __bj.hist.push({ ...__bj.hist[0] }); }); await p.waitForTimeout(900); check('a hand already played: it doesn’t interrupt', !(await p.isVisible('#lbSheet'))); await p.evaluate(() => { __bj.hist.pop(); });

  // offline: nothing breaks, the old scores show with a note, and the score goes up by itself when the connection is back
  const row = () => sql.prepare("SELECT p, m FROM players WHERE key = 'sam' OR key = 'sammy'").get();
  await ctx.setOffline(true); await p.evaluate(() => { __bj.S.playPres = 20000; __bj.S.bankroll = 60000; });
  await p.click('#openMenu'); await p.click('#openBoard'); await p.waitForTimeout(500); check('offline: last scores, and it says so', /You’re offline/.test(await p.innerText('#lbNote')) && /Lucky Lou/.test(await p.innerText('#lbList')), await p.innerText('#lbNote')); await pic('offline'); await p.click('#lbSheet [data-close]');
  check('offline: the scoreboard still has the old score', row().p === 17240, row());
  await ctx.setOffline(false); await p.waitForTimeout(900); check('back online: sent by itself', row().p === 20000 && row().m === 51500, row());

  // starting over keeps the best game
  await p.evaluate(() => __bj.newGame(true)); await p.waitForTimeout(1500); check('starting over: the leaderboard comes up', await p.isVisible('#lbSheet') && /Sam ?Your best Swordfish · 20,000/.test((await p.innerText('#lbList')).replace(/\s+/g, ' ')) && /This game Guppy · 0 /.test(await me()), await me()); await p.evaluate(() => __bj.lbSync()); check('starting over keeps the best game', row().p === 20000 && row().m === 51500, row());
  await p.evaluate(() => { __bj.S.playPres = 26000; __bj.S.bankroll = 1234; return __bj.lbSync(); }); check('a better new game takes its place', row().p === 26000 && row().m === 1234, row());

  // a new name, then off the board
  await p.evaluate(() => document.querySelectorAll('.sheet').forEach(s => s.hidden = true)); await p.click('#openMenu'); await p.click('#openBoard'); await p.click('#lbRename'); await p.fill('#lbName', '<i>Sammy'); await p.click('#lbGo'); await p.waitForTimeout(500);
  check('name changed, no tags let through', /iSammy|Sammy/.test(await me()) && !(await p.$('#lbList i')), await me());
  await p.click('#lbLeave'); check('leaving asks once more', /Tap again/.test(await p.innerText('#lbLeave'))); await p.evaluate(() => { document.getElementById('lbLeave').click(); __bj.lbSync(); }); await p.waitForTimeout(700);
  check('off the board for good', sql.prepare('SELECT COUNT(*) c FROM players').get().c === 3 && await p.isVisible('#lbJoinBtn'), sql.prepare('SELECT name FROM players').all());
  await p.evaluate(() => __bj.lbAfterHand()); await p.waitForTimeout(200); check('nothing sent once off it', sql.prepare('SELECT COUNT(*) c FROM players').get().c === 3);

  // 3. the computer players
  await p.close(); p = await open(page('http://127.0.0.1:' + srv.address().port + '/', true));
  const w = await p.evaluate(() => { const T = Date.UTC(2026, 11, 28, 3), H = 36e5, out = { same: JSON.stringify(__bj.lbBots(T)) === JSON.stringify(__bj.lbBots(T)), bad: [], moved: 0, year: 0 }; let was = __bj.lbBots(T);
    for (let h = 6; h <= 24 * 60; h += 6){ const now = __bj.lbBots(T + h * H); now.forEach((x, i) => { const y = was[i]; if (x.p < y.p || x.at < y.at || x.at > T + h * H || !Number.isFinite(x.m) || x.r < y.r) out.bad.push([h, x, y]); if (x.p > y.p) out.moved++; if (x.at === y.at && (x.p !== y.p || x.m !== y.m)) out.bad.push(['moved without playing', x]); }); was = now; }
    const t0 = performance.now(); __bj.lbBots(T + 5 * 365 * 24 * H); out.year = performance.now() - t0; return out; });
  check('same scores on every phone', w.same); check('they only move when they play, prestige never drops', !w.bad.length && w.moved > 200, w); check('quick, even after five years', w.year < 200, w.year);
  await p.evaluate(() => document.querySelectorAll('.sheet').forEach(s => s.hidden = true)); await p.click('#openMenu'); await p.click('#openBoard'); await p.click('#lbSheet:not([hidden]) #lbJoinBtn, #lbGo').catch(() => {}); await p.waitForTimeout(500);
  if (!(await p.isVisible('#lbJoinSheet'))) await p.click('#lbJoinBtn');
  await p.fill('#lbName', 'big  SAL'); await p.click('#lbGo'); check('a computer player’s name is taken', /already has that name/.test(await p.innerText('#lbErr')));
  await p.fill('#lbName', 'Sam'); await p.click('#lbGo'); await p.waitForTimeout(700);
  const all = await p.evaluate(() => __bj.lbRows()); check('everyone in one order, counted 1 to 22', all.length === 22 && all.every((x, i) => x.n === i + 1 && (!i || all[i - 1].p >= x.p)) && all.filter(x => x.you).length === 1, all.map(x => [x.n, x.name, x.p])); check('full board fits', await fit('#lbSheet')); await pic('bots');
  check('it says computer rivals play here', /Computer rivals play here too/.test(await p.innerText('#lbSheet .phead')));
  await p.click('#lbRename'); await p.fill('#lbName', 'lucky pete'); await p.click('#lbGo'); check('a rival’s name is taken too', /already has that name/.test(await p.innerText('#lbErr')));
  // a player's rivals over 40 sittings of 30 hands, at every stage of the game: close enough to catch, and close enough to catch you
  const far = await p.evaluate(() => { const out = [], lb = __bj.lb, keep = lb.chase; for (const [me0, u, free] of [[0, 11, 1], [1500, 15, 1], [6000, 14, 1], [30000, 530, 0], [300000, 8000, 0], [5015731, 9000, 0], [5015731, 40000, 0]]){
      __bj.S.level = free ? 0 : 6; __bj.CAP.on = !!free; let near = 0, heels = 0, looks = 0, passed = 0, overtaken = 0, drop = 0, over = 0;
      for (let game = 0; game < 5; game++){ delete lb.chase; let me = me0, hands = 100, now = Date.now(); __bj.lbChase(me, hands, now);   // five games each: they move by chance
      for (let s = 0; s < 40; s++){ now += 9 * 36e5; __bj.lbChase(me, hands, now); let l = lb.chase.list; const cap = free && me > 9000;
        if (!cap){ looks++; if (l.some(x => x.p > me && x.p <= me + 20 * lb.chase.pace)) near++; if (l.some(x => x.p <= me && x.p >= me - 25 * lb.chase.pace) || me < 60) heels++; }
        for (let k = 0; k < 3; k++){ const b = l.map(x => [x.name, x.p, x.p > me]); hands += 10; me += Math.round(10 * u * (.6 + .8 * Math.random())); if (free) me = Math.min(me, 10020); now += 4 * 60000; __bj.lbChase(me, hands, now); l = lb.chase.list;
          l.forEach((x, i) => { if (x.p < b[i][1]) drop++; if (b[i][2] && x.p <= me) passed++; if (!b[i][2] && x.p > me) overtaken++; if (free && x.p > 10020) over++; }); } } }
      out.push({ me0, u, near: near / looks, heels: heels / looks, passed, overtaken, drop, over, names: new Set(lb.chase.list.map(x => x.name)).size }); } lb.chase = keep; __bj.CAP.on = false; return out; });
  if (shots) console.log(JSON.stringify(far, null, 1));
  check('rivals: someone within reach ahead, someone on your heels, every time you sit down', far.every(x => x.near > .95 && x.heels > .9), far);
  check('rivals: you pass some and some pass you, at every stage', far.every(x => x.passed >= 25 && x.overtaken >= 10), far);
  check('rivals: never drop, never wait past the end of the free game, eight different names', far.every(x => !x.drop && !x.over && x.names === 8), far);
  // it opens at the player's own row, with the title and Done still in sight
  const whole = () => p.evaluate(() => { const y = document.querySelector('#lbSheet .phead').getBoundingClientRect().bottom; return ![...document.querySelectorAll('#lbList li')].some(x => { const r = x.getBoundingClientRect(); return r.top < y - 2 && r.bottom > y + 2; }); });
  const seen = () => p.evaluate(() => { const pn = document.querySelector('#lbSheet .panel').getBoundingClientRect(), hd = document.querySelector('#lbSheet .phead').getBoundingClientRect(), rows = [...document.querySelectorAll('#lbList li')], i = rows.findIndex(x => x.className === 'me'),
    ok = x => { const r = x.getBoundingClientRect(); return r.top >= hd.bottom - 1 && r.bottom <= pn.bottom; }, d = document.querySelector('#lbSheet [data-close]').getBoundingClientRect(); return { at: i, of: rows.length, near: rows.slice(Math.max(0, i - 2), i + 3).every(ok), done: d.top >= pn.top && document.elementFromPoint(d.left + d.width / 2, d.top + d.height / 2).closest('[data-close]') !== null, top: document.querySelector('#lbSheet .panel').scrollTop }; });
  const shut = () => p.evaluate(() => document.querySelectorAll('.sheet').forEach(s => s.hidden = true)), show = async () => { await shut(); await p.click('#openMenu'); await p.click('#openBoard'); };
  for (const [w, h] of [[390, 797], [320, 568], [844, 390]]){ await p.setViewportSize({ width:w, height:h }); await p.waitForTimeout(300); await show(); const a = await seen(); await p.waitForTimeout(700); const c = await seen();
    check('opens at your own row, Done in sight, ' + w + 'x' + h, [a, c].every(x => x.at > 8 && x.done && (h > 700 ? x.near : x.top > 0)) && await p.evaluate(() => { const r = document.querySelector('#lbList .me').getBoundingClientRect(), pn = document.querySelector('#lbSheet .panel').getBoundingClientRect(), hd = document.querySelector('#lbSheet .phead').getBoundingClientRect(); return r.top >= hd.bottom - 1 && r.bottom <= pn.bottom; }), [a, c]); check('no row cut in half under the title, ' + w + 'x' + h, await whole()); await pic('row-' + w); }
  await p.setViewportSize({ width:390, height:797 }); await p.waitForTimeout(300);
  await show(); await p.evaluate(() => { document.querySelector('#lbSheet .panel').scrollTop = 40; }); await p.waitForTimeout(700); check('scrolled already: the new scores don’t move it', (await seen()).top === 40, await seen());
  await p.click('#lbSheet [data-close]'); check('Done closes it from there', !(await p.isVisible('#lbSheet')));
  // a brand-new player, last but a few: the list ends below them
  await p.evaluate(() => { const { lb } = __bj, me = lb.rows.find(x => x.you); lb.was = me.p; me.p = 9; __bj.S.dead = true; /* only the scoreboard's row: a game going on would bring its own score */ lb.chase.list.forEach((x, i) => x.p = [600, 240, 120, 60, 40, 7, 5, 3][i]); document.querySelectorAll('.sheet').forEach(s => s.hidden = true); }); await p.evaluate(() => __bj.lbTry());
  { const a = await seen(); check('a new player near the bottom: in sight, no row cut in half', a.at > 13 && a.done && a.near && await whole(), a); await pic('row-new'); await p.evaluate(() => { __bj.S.dead = false; }); }
  // every kind of player finds others near the game they're playing now: a new game after a much better one, then never joined
  const near = async () => { await show(); if (await p.isVisible('#lbJoinSheet')) await p.click('#lbLook'); await p.waitForTimeout(700); return p.evaluate(() => { const rows = __bj.lbRows(), i = rows.findIndex(x => x.you && (x.now || !rows.some(y => y.now))), me = rows[i], el = document.querySelector('#lbList .me'), r = el.getBoundingClientRect(), hd = document.querySelector('#lbSheet .phead').getBoundingClientRect(), pn = document.querySelector('#lbSheet .panel').getBoundingClientRect();
    return { me: me.p, text: el.innerText.replace(/\s+/g, ' '), best: document.querySelector('#lbList').innerText.includes('Your best'), close: rows.filter(x => !x.you && Math.abs(x.p - me.p) <= 90 * 14).length, ahead: rows.filter(x => x.p > me.p && x.p < me.p + 25 * 14).length, one: document.querySelectorAll('#lbList .me').length === 1, seen: r.top >= hd.bottom - 1 && r.bottom <= pn.bottom, n: rows.every((x, j) => x.n === j + 1) }; }); };
  await p.evaluate(() => __bj.newGame(true)); await p.waitForTimeout(1500); await p.evaluate(() => { __bj.S.playPres = 1500; });
  let nr = await near(); check('a new game after a better one: rivals near this game, its own row, best kept', nr.me === 1500 && nr.close >= 5 && nr.ahead >= 1 && nr.one && nr.seen && nr.n && nr.best && /This game/.test(nr.text), nr); await pic('near-newgame');
  check('the scoreboard still has the best game', sql.prepare("SELECT p FROM players WHERE key = 'sam'").get().p === 26000, sql.prepare("SELECT name, p FROM players").all());
  await p.evaluate(() => { const lb = __bj.lb; lb.old = [lb.name, lb.id]; lb.name = ''; lb.id = ''; delete lb.best; delete lb.chase; });
  nr = await near();
  check('never joined: your own row, seen only here, with others near it', nr.me === 1500 && nr.close >= 5 && nr.n && /You .*only you see this/.test(nr.text), nr); await pic('near-alone');
  await p.evaluate(() => { const lb = __bj.lb; [lb.name, lb.id] = lb.old; });
  check('the scoreboard itself holds only people', sql.prepare('SELECT COUNT(*) c FROM players').get().c === 4);
  check('no errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(fails.length ? 'FAIL: ' + fails.join('; ') : 'PASS'); process.exitCode = fails.length ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
