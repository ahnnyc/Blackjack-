// Reputation and the weekly race (Mike, 2026-12-29): kept from trip to trip, a new race every Monday, the report when you log on and
// what a finished trip added. The real game against the real scoreboard code. Usage: node tools/week-race-test.js [folder for pictures]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url');
const { DatabaseSync } = require('node:sqlite');
const HOOK = 'window.__bj = { get S(){ return S; }, set hist(h){ history = h; }, get hist(){ return history; }, get lb(){ return lb; }, LEVELS, CARD, render, saveLocal, newGame, prestige, repNow, weekRep, weekFix, weekOf, nth, lbWeekRows, lbSync, lbFollow, lbAfterHand, lbReturn, welcomeBack, showDead, showCap, openBank, lastWeek, armSheet };\n';
const shots = process.argv[2];
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'week-')); fs.copyFileSync(__dirname + '/../scoreboard/worker.js', tmp + '/worker.mjs');
  const raw = (await import(pathToFileURL(tmp + '/worker.mjs').href)).default, sql = new DatabaseSync(':memory:'), worker = require('./signed-in').signedIn(raw, sql);
  sql.exec(fs.readFileSync(__dirname + '/../scoreboard/schema.sql', 'utf8'));
  const DB = { prepare(q){ let a = []; const o = { bind(...x){ a = x; return o; }, async all(){ return { results: sql.prepare(q).all(...a) }; }, async first(){ return sql.prepare(q).get(...a) || null; }, async run(){ return sql.prepare(q).run(...a); } }; return o; } };
  const ask = async o => { const r = await worker.fetch(new Request('http://x/', { method:'POST', body: JSON.stringify(o) }), { DB }); return { status: r.status, ...(await r.json()) }; };
  let old = false;   // an older scoreboard, from before the weekly race
  const srv = http.createServer((q, s) => { let t = ''; q.on('data', d => t += d); q.on('end', async () => { if (old){ const o = JSON.parse(t); delete o.wk; t = JSON.stringify(o); }
    const r = await worker.fetch(new Request('http://x/', { method:q.method, ...(q.method === 'POST' ? { body:t } : {}) }), { DB }); s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(await r.text()); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const fails = [], errs = [], check = (n, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const id = c => c.repeat(32), now = Date.now(), W = Math.floor(((now - 5 * 36e5) / 864e5 - 4) / 7);

  // 1. the scoreboard
  const sv = (c, name, wk) => ask({ do:'save', id:id(c), name, p:5, m:5, r:0, at:now, wk });
  await sv('a', 'Lou', { w:W, r:0, p:900 }); await sv('b', 'Tuna', { w:W, r:0, p:300 }); await sv('c', 'Shark One', { w:W, r:4, p:99999 });
  let g = await sv('b', 'Tuna', { w:W, r:0, p:100 });
  check('one race for each level, in order, never dropping', g.week.map(x => x.name + x.p).join() === 'Lou900,Tuna300' && g.week[1].you && !g.week[0].you, g.week);
  check('secret codes never sent', !/[a-c]{32}/.test(JSON.stringify(g)));
  await sv('b', 'Tuna', { w:W, r:4, p:400 }); check('the level you started at stays for the week', sql.prepare("SELECT r, p FROM weeks WHERE id = ?").get(id('b')).r === 0);
  check('no weeks far away, no nonsense', !(await sv('a', 'Lou', { w:W + 5, r:0, p:9 })).week && !(await sv('a', 'Lou', { w:'x', r:0, p:9 })).week && !(await sv('a', 'Lou', { w:W, r:77, p:9 })).week && sql.prepare('SELECT COUNT(*) c FROM weeks').get().c === 3);
  check('every level is taken, up to Moby Dick', (await ask({ do:'save', id:id('d'), name:'Moby', p:1.2e8, m:5, r:9, at:now, wk:{ w:W, r:9, p:7 } })).status === 200 && (await ask({ do:'save', id:id('d'), p:1.2e8, m:5, r:10, at:now })).status === 400); await ask({ do:'leave', id:id('d') });
  sql.prepare('INSERT INTO weeks VALUES (?,?,?,?,?)').run(id('a'), W - 1, 0, 50, now); g = await ask({ do:'look', wk:{ w:W, r:0, lr:0 } }); check('looking: this week and how last week ended', g.week.length === 2 && g.was.length === 1 && g.was[0].p === 50, g);
  check('asked without a week, it answers as before', Object.keys(await ask({ do:'look' })).join() === 'status,rows');
  await ask({ do:'leave', id:id('c') }); check('leaving deletes the weeks too', !sql.prepare('SELECT COUNT(*) c FROM weeks WHERE id = ?').get(id('c')).c);

  // 2. the game
  const file = require('./page')('week-page.html', { hook: HOOK, rules: { fence:false, warn:false } }).slice(7), html = require('./signed-in').accountOff(fs.readFileSync(file, 'utf8'));
  if (!/const LB_URL = [^\n]*/.test(html)) throw new Error('LB_URL not found');
  fs.writeFileSync(file, html.replace(/const LB_URL = [^\n]*/, "const LB_URL = 'http://127.0.0.1:" + srv.address().port + "/';"));
  const b = await chromium.launch(), ctx = await b.newContext({ viewport:{ width:390, height:797 }, deviceScaleFactor:2, isMobile:true, hasTouch:true, reducedMotion:'reduce' });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const open = async (ahead = 0) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(ms => { const n = Date.now; Date.now = () => n() + ms; }, ahead); await p.goto('file://' + file); await p.waitForTimeout(1800); return p; };
  let p = await open(); const pic = n => shots ? p.screenshot({ path: shots + '/' + n + '.png' }) : null, shut = () => p.evaluate(() => document.querySelectorAll('.sheet').forEach(s => s.hidden = true));
  const small = sel => p.evaluate(s => [...document.querySelectorAll(s + ' *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && x.offsetParent && parseFloat(getComputedStyle(x).fontSize) < 16).map(x => x.textContent), sel);
  const fit = sel => p.evaluate(s => { const n = document.querySelector(s + ' .panel'); return n.scrollWidth <= n.clientWidth; }, sel);
  await p.evaluate(() => __bj.saveLocal()); await p.close(); p = await open(); check('opened again before a first hand: the usual Welcome back', !(await p.isVisible('#wkReport')) && !errs.length, errs); await shut();
  // an old save: two finished trips that kept only their level, and one going on
  await p.evaluate(() => { const { S } = __bj, t = Date.now(); delete S.repBase; delete S.week; S.sessions = [{ s:1, start:3000, at:t - 9e8, end:t - 8e8, top:2 }, { s:2, start:3000, at:t - 7e8, end:t - 6e8, top:1 }, { s:3, start:3000, at:t - 5e6 }]; S.session = 3; S.playPres = 640; S.updatedAt = t;
    __bj.hist = [{ t:t - 1000, s:3, b:3000, d:[0, 9], h:[{ c:[0, 9], bet:25, r:'push', n:0 }], w:25, n:0, tb:0 }]; localStorage.setItem('cg.history.v2', JSON.stringify(__bj.hist)); });
  const rep = () => p.evaluate(() => ({ rep: __bj.repNow(), week: __bj.weekRep(), pres: Math.floor(__bj.prestige()) }));
  let r = await rep(); check('an old save: past trips count from the level each reached', r.rep === 6000 + r.pres && r.pres >= 640, r);
  await p.evaluate(() => { __bj.weekFix(); __bj.S.playPres += 200; __bj.render(); __bj.lbAfterHand(); __bj.saveLocal(); }); r = await rep(); check('the race counts from where the week began', r.week === 200, r);
  await p.evaluate(() => __bj.lbSync()); check('never joined: nothing about you is sent', sql.prepare('SELECT COUNT(*) c FROM weeks').get().c === 3);
  let rows = await p.evaluate(() => __bj.lbWeekRows()); check('you, the real players at your level and eight rivals, in one order', rows.length === 11 && rows.every((x, i) => x.n === i + 1 && (!i || rows[i - 1].p >= x.p)) && ['Lou', 'Tuna'].every(n => rows.some(x => x.name === n)) && new Set(rows.map(x => x.name)).size === 11, rows);
  check('no rival is on both boards', await p.evaluate(() => { const { lb } = __bj, a = lb.chase.list.map(x => x.name); return !lb.wchase.list.some(x => a.includes(x.name)); }));

  // starting over keeps it, and the club card
  await p.evaluate(() => { __bj.S.clubCard = { t:5, fp:0, hand:40, up:2 }; }); const was = await rep(); await p.evaluate(() => __bj.newGame(true)); await p.waitForTimeout(1200); r = await rep();
  check('starting over: prestige from nothing, reputation and the week kept', r.pres === 0 && r.rep === was.rep && r.week === was.week, [was, r]);
  check('the club card comes along, its free play once', await p.evaluate(() => __bj.S.clubCard.fp === __bj.CARD.free && __bj.S.bankroll === 3000 + __bj.CARD.free && __bj.S.clubCard.up === 0), await p.evaluate(() => [__bj.S.clubCard, __bj.S.bankroll]));
  await p.evaluate(() => { __bj.newGame(true); __bj.newGame(true); }); await p.waitForTimeout(800); check('starting over again and again adds nothing', (await rep()).rep === was.rep && await p.evaluate(() => __bj.S.bankroll === 3000 + __bj.CARD.free));
  await shut(); await p.evaluate(() => __bj.openBank()); check('it says what is kept', /reputation and record are kept, and so is your players club card/.test(await p.innerText('#bankNote')), await p.innerText('#bankNote'));

  // the report
  await shut(); await p.evaluate(() => { const { S, lb } = __bj; S.playPres = 300; __bj.render(); const me = __bj.weekRep(); lb.wrows.list = []; lb.wchase.list.forEach((x, i) => x.p = [me + 900, me + 60, me + 45, me - 20, me - 40, me - 60, me - 70, me - 80][i]); const a = lb.wchase.list.map(x => x.name); lb.wseen = { w: S.week.w, n: 2, below: [a[1], a[2], ...a.slice(3)] }; lb.wchase.at = Date.now(); lb.wchase.me = me; lb.wchase.hands = __bj.hist.length; __bj.saveLocal(); });
  sql.exec('DELETE FROM weeks'); const two = await p.evaluate(() => { const l = __bj.lb.wchase.list; return [l[2].name, l[1].name]; });
  await p.evaluate(() => { __bj.lbReturn(); __bj.welcomeBack(); }); await p.waitForTimeout(700); const t = (await p.innerText('#fenceSheet')).replace(/\s+/g, ' ');
  check('log on: your place, who passed you, who is next', t.includes('You’re 4th this week') && t.includes('Down from 2nd.') && t.includes(two[1] + ' and ' + two[0] + ' passed you') && t.includes(two[0] + ' 45 ahead') && t.includes('20 behind') && /Chips \$/.test(t), t);
  check('the report: fits, nothing under 16px', await fit('#fenceSheet') && !(await small('#fenceSheet')).length, await small('#fenceSheet')); await pic('report');
  await p.waitForTimeout(600); await p.click('#fenceBtns button >> nth=1'); await p.waitForTimeout(500); check('See the board: on this week, your row in sight', await p.isVisible('#lbSheet') && await p.getAttribute('[data-tab=week]', 'aria-pressed') === 'true' && await p.evaluate(() => { const r = document.querySelector('#lbList .me').getBoundingClientRect(), h = document.querySelector('#lbSheet .phead').getBoundingClientRect(); return r.top >= h.bottom - 1 && r.bottom <= innerHeight; }));
  check('the board: your reputation always in sight, fits, nothing under 16px', /Your reputation: [\d,]+/.test(await p.innerText('#lbSheet .phead')) && await fit('#lbSheet') && !(await small('#lbSheet')).length); await pic('board');
  await p.click('[data-tab=best]'); check('the other tab: best trips, with money', /Best|best trip counts/.test(await p.innerText('#lbNote')) && /\$/.test(await p.innerText('#lbList')) && !(await p.isVisible('#lbRep')));

  // two screens opening close together: neither one's buttons stay dead
  await p.evaluate(() => { __bj.armSheet(document.getElementById('lbSheet')); __bj.armSheet(document.getElementById('fenceSheet')); }); await p.waitForTimeout(900); check('two screens at once: both answer taps after a moment', !(await p.$('.sheet.arming')));

  // joining sends the week; a trip's end says what it added, with the way on always in sight
  await p.click('[data-tab=week]'); await p.click('#lbJoinBtn'); await p.fill('#lbName', 'Sam'); await p.click('#lbGo'); await p.waitForTimeout(700); check('joined: the week goes up', sql.prepare("SELECT weeks.p p FROM weeks JOIN players USING (id) WHERE name = 'Sam'").get().p === (await rep()).week, sql.prepare('SELECT * FROM weeks').all());
  for (const [w, h] of [[390, 797], [320, 568], [844, 390]]){ await p.setViewportSize({ width:w, height:h }); await shut();
    await p.evaluate(() => { const { S } = __bj; S.dead = { t:Date.now(), cut:200, chips:0, owed:1000, sharkOwed:1000, fate:0, hands:8, stuff:0, game:S.session }; __bj.showDead(); }); await p.waitForTimeout(300);
    const d = await p.evaluate(() => { if (innerHeight < 520) document.getElementById('deadStart').scrollIntoView(); const r = document.getElementById('deadStart').getBoundingClientRect(); return { text: document.getElementById('deadTrip').innerText, seen: r.top >= 0 && r.bottom <= innerHeight }; });
    check('trip over ' + w + 'x' + h + ': what it added, Start over in sight', /\+300 reputation · You’re \d+(st|nd|rd|th) this week/.test(d.text) && d.seen && await fit('#deadSheet'), d); await pic('trip-' + w);
    await p.evaluate(() => { const { S } = __bj; S.dead = null; }); await shut(); await p.evaluate(() => __bj.welcomeBack()); check('the report fits ' + w + 'x' + h, await fit('#fenceSheet')); await pic('report-' + w); }
  await p.setViewportSize({ width:390, height:797 }); await shut();

  // Monday: a new race, last week's place kept; reopened from the phone's own save
  await p.evaluate(() => { __bj.saveLocal(); return __bj.lbSync(); }); const end = await rep(); await p.close(); p = await open(7 * 864e5); r = await rep();
  check('Monday: the race starts again, reputation stays', r.week === 0 && r.rep === end.rep, [end, r]);
  check('the report says how last week ended', /Last week you finished \d+(st|nd|rd|th) of 9\. A new race has started/.test(await p.innerText('#fenceSheet')), await p.innerText('#fenceSheet')); await pic('monday');
  check('1st, 2nd, 3rd, 11th, 22nd', await p.evaluate(() => [1, 2, 3, 4, 11, 12, 13, 21, 22, 103, 111].map(__bj.nth).join() === '1st,2nd,3rd,4th,11th,12th,13th,21st,22nd,103rd,111th'));
  check('the week turns at midnight Eastern as Monday starts', await p.evaluate(() => __bj.weekOf(Date.UTC(2026, 11, 28, 4, 59)) + 1 === __bj.weekOf(Date.UTC(2026, 11, 28, 5, 0)) && new Date(Date.UTC(2026, 11, 28)).getUTCDay() === 1));
  // a scoreboard from before the race, then none at all: the rivals still race
  old = true; await shut(); await p.evaluate(() => __bj.lbSync()); rows = await p.evaluate(() => __bj.lbWeekRows()); check('an older scoreboard: you and the rivals', rows.length === 9, rows);
  await ctx.setOffline(true); await p.evaluate(() => document.getElementById('lbLive').click()); await p.waitForTimeout(700); check('offline: still there, and it says so', /You’re offline/.test(await p.innerText('#lbNote')) && (await p.$$('#lbList li')).length === 9, await p.innerText('#lbNote'));
  check('no errors', !errs.length, errs);
  await b.close(); srv.close(); fs.unlinkSync(file); console.log(fails.length ? 'FAIL: ' + fails.join('; ') : 'PASS'); process.exitCode = fails.length ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
