// The leaderboard while you play (Mike, 2026-12-29): your place on the felt, and the open board, both live. Real hands on the real
// game against the real scoreboard code on a throwaway database. Usage: node tools/live-board-test.js [folder for pictures]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const HOOK = 'window.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, set hist(h){ history = h; }, get hist(){ return history; }, get lb(){ return lb; }, render, saveLocal, newGame, lbSync, lbRows, lbWeekRows, weekOf, lbChase, lbLive, CAP };\n';
const shots = process.argv[2];
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'live-')); fs.copyFileSync(__dirname + '/../scoreboard/worker.js', tmp + '/worker.mjs');
  const sql = new DatabaseSync(':memory:'), worker = require('./signed-in').signedIn((await import('file://' + tmp + '/worker.mjs')).default, sql);
  sql.exec(fs.readFileSync(__dirname + '/../scoreboard/schema.sql', 'utf8'));
  const DB = { prepare(q){ let a = []; const o = { bind(...x){ a = x; return o; }, async all(){ return { results: sql.prepare(q).all(...a) }; }, async first(){ return sql.prepare(q).get(...a) || null; }, async run(){ return sql.prepare(q).run(...a); } }; return o; } };
  let calls = 0;
  const srv = http.createServer((q, s) => { let t = ''; q.on('data', d => t += d); q.on('end', async () => { if (q.url !== '/side') calls++;
    const r = await worker.fetch(new Request('http://x/', { method:q.method, ...(q.method === 'POST' ? { body:t } : {}) }), { DB }); s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(await r.text()); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const save = (c, name, p, m) => worker.fetch(new Request('http://x/', { method:'POST', body: JSON.stringify({ do:'save', id:c.repeat(32), name, p, m, r:1, at:Date.now() }) }), { DB });
  await save('a', 'Lucky Lou', 412600, 1284000); await save('b', 'Big Tuna', 9000, 4200);
  const fails = [], errs = [], check = (n, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + Math.round(process.uptime()) + 's ' + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const file = require('./page')('live-page.html', { hook: HOOK, rules: { fence:false, warn:false } }).slice(7), html = require('./signed-in').accountOff(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, html.replace(/const LB_URL = [^\n]*/, "const LB_URL = 'http://127.0.0.1:" + srv.address().port + "/' + location.search.slice(1);").replace('const LB_BOTS = [', 'const LB_BOTS = [], LB_NONE = ['));
  // the ten regulars are off: they climb by the date, so on some days one would sit right where a rival is placed below
  const b = await chromium.launch();
  const open = async (o = {}, q = '') => { const c = await b.newContext({ viewport:{ width:390, height:797 }, deviceScaleFactor:2, isMobile:true, hasTouch:true, reducedMotion:'reduce', ...o }); await c.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('file://' + file + '?' + q); await p.waitForTimeout(1200); return p; };
  const pic = (p, n) => shots ? p.screenshot({ path: shots + '/' + n + '.png' }) : null;
  const chip = p => p.evaluate(() => { const e = document.getElementById('lbLive'); return e.hidden ? '' : [...e.children].map(x => x.textContent).join('|'); });
  const later = async (p, s) => { await p.evaluate(ms => { const n = Date.now; Date.now = () => n() + ms; }, s * 1000); await p.waitForTimeout(1300); };   // the clock moved on
  const shut = p => p.evaluate(() => document.querySelectorAll('.sheet').forEach(s => s.hidden = true));
  const seat = (p, pres) => p.evaluate(v => { const { S } = __bj; S.playPres = v; S.bankroll = 5000; S.updatedAt = Date.now(); __bj.hist = [{ t:Date.now(), s:S.session, b:5000, d:[0, 9], h:[{ c:[0, 9], bet:25, r:'push', n:0 }], w:25, n:0, tb:0 }]; localStorage.setItem('cg.history.v2', JSON.stringify(__bj.hist)); __bj.saveLocal(); __bj.render(); }, pres);
  const tap = async (p, re) => p.evaluate(s => { const x = [...document.querySelectorAll('#actions button')].find(b => new RegExp(s).test(b.innerText) && !b.disabled && b.offsetParent); if (x) x.click(); return !!x; }, re);
  // one hand with the game's own buttons
  const hand = async p => { const n = await p.evaluate(() => __bj.hist.length);
    for (let i = 0; i < 300 && await p.evaluate(n => __bj.hist.length === n || __bj.busy, n); i++){ await shut(p);
      if (await p.evaluate(() => !!__bj.S.round)) await tap(p, '^(Stand|No insurance|No thanks)'); else if (!(await p.evaluate(n => __bj.hist.length > n, n))){ if (!(await tap(p, '^(Repeat|Rebet|Deal \\$)'))) await p.evaluate(() => { const c = document.querySelector('#actions .chip, #actions [data-v], #actions button[aria-label*="$25"]'); if (c) c.click(); }); }
      await p.waitForTimeout(60); }
    return p.evaluate(n => __bj.hist.length === n + 1, n); };

  // two parts at once, on their own pages
  const side = (async () => { let p;
    // with the animations on: nothing changes on the felt until the result is up
    p = await open({ reducedMotion:'no-preference' }, 'side'); await seat(p, 1200); await p.evaluate(() => __bj.lbSync()); await shut(p); await p.waitForTimeout(1500);
    await p.evaluate(() => { window.__early = []; window.__turns = 0; let was = document.getElementById('lbLive').textContent; new MutationObserver(() => { const t = document.getElementById('lbLive').textContent; if (t === was) return; was = t; window.__turns++; const R = __bj.R; if (R && R.phase === 'done' && (R.banHold || R.pacing || __bj.busy)) window.__early.push(t); }).observe(document.getElementById('lbLive'), { subtree:true, childList:true, characterData:true }); });
    await p.evaluate(() => { const h = __bj.hist; h.push = function(x){ __bj.S.playPres += 500; return Array.prototype.push.call(this, x); }; });   // every hand earns, the moment it is settled
    for (let i = 0; i < 3; i++) await hand(p); await p.waitForTimeout(3000);
    const early = await p.evaluate(() => ({ early: window.__early, turns: window.__turns })); check('it moves during play, never before the result', !early.early.length && early.turns > 0, early); await pic(p, 'live-motion');
  
    // the rivals stay fair when they move every three hands, and the pace is still learned
    const far = await p.evaluate(() => { const { lb } = __bj, out = [], keep = lb.chase; __bj.CAP.on = false; __bj.S.level = 6;
      for (const [me0, u] of [[30000, 7900], [300000, 8000], [5015731, 40000]]){ let near = 0, looks = 0, passed = 0, over = 0, drop = 0, pace = 0;
        for (let game = 0; game < 5; game++){ delete lb.chase; let me = me0, hands = 100, now = Date.now(); __bj.lbChase(me, hands, now);
          for (let i = 0; i < 900; i++){ const was = lb.chase.list.map(x => [x.p, x.p > me]); hands++; now += 25000; if (i % 30 === 0) now += 9 * 36e5; me += Math.round(u * 2 * Math.random()); __bj.lbChase(me, hands, now);
            lb.chase.list.forEach((x, k) => { if (x.p < was[k][0]) drop++; if (was[k][1] && x.p <= me) passed++; if (!was[k][1] && x.p > me) over++; }); if (i > 60){ looks++; if (lb.chase.list.some(x => x.p > me && x.p <= me + 30 * u)) near++; } } pace += lb.chase.pace / u / 5; }
        out.push({ me0, near: near / looks, passed, over, drop, pace }); } lb.chase = keep; return out; });
    if (shots) console.log(JSON.stringify(far)); check('rivals hand by hand: always one in reach, both ways, none drop, the pace learned', far.every(x => x.near > .9 && x.passed >= 25 && x.over >= 10 && !x.drop && x.pace > .5 && x.pace < 2), far);
  })();

  // someone brand new: nothing until they've played
  let p = await open(); check('a first visit: no place on the felt, nothing asked for', await chip(p) === '' && !calls, [await chip(p), calls]); await p.context().close();

  // never joined, real hands
  p = await open(); await seat(p, 1200); await shut(p);
  check('a hand can be played', await hand(p), await p.evaluate(() => document.getElementById('actions').innerText)); await p.waitForTimeout(1500);
  check('never joined: your place shows after a hand', /^#\d+\|[\d,.]+[KM]? to\|.+/.test(await chip(p)), await chip(p)); await pic(p, 'live-alone');
  check('and nothing about them was sent', sql.prepare('SELECT COUNT(*) c FROM players').get().c === 2);
  const c0 = calls; for (let i = 0; i < 4; i++) await hand(p); check('quick hands ask the scoreboard at most once in 30 seconds', calls - c0 <= 2, calls - c0);
  await p.waitForTimeout(1200); const agree = await p.evaluate(() => { const r = __bj.lbWeekRows(), i = r.findIndex(x => x.you); return { n: '#' + r[i].n, chip: document.querySelector('#lbLive .n').textContent.split(' ')[0], order: r.every((x, j) => x.n === j + 1) }; });
  check('the felt and the board agree', agree.n === agree.chip && agree.order, agree);

  // passing, and being passed
  await later(p, 5); await later(p, 5); await later(p, 5);
  await p.evaluate(() => { __bj.S.week.base -= 5000; const me = __bj.lbWeekRows().find(x => x.you).p; __bj.lb.wchase.list.forEach((x, i) => x.p = me + (i < 4 ? 300 + i * 90 : -300 - i * 60)); __bj.lb.wchase.list[0].p = me + 5; __bj.lbLive(); }); await later(p, 5); await later(p, 5); await later(p, 5);
  const before = await chip(p), name = await p.evaluate(() => __bj.lb.wchase.list[0].name); check('says who is just ahead and by how much', before.endsWith('|5 to|' + name), before); await pic(p, 'live-before');
  await p.evaluate(() => { __bj.S.playPres += 10; __bj.render(); }); await p.waitForTimeout(1200); check('passing someone is said', new RegExp('▲\\|You passed\\|' + name).test(await chip(p)) && parseInt((await chip(p)).slice(1)) === parseInt(before.slice(1)) - 1, [before, await chip(p)]); await pic(p, 'live-passed');
  await later(p, 5); check('then back to who is next', !/passed/.test(await chip(p)), await chip(p));
  await p.evaluate(() => { __bj.lb.wchase.list[0].p += 40; }); await p.waitForTimeout(1300); check('being passed is said', (await chip(p)).endsWith(' ▼|' + name + '|passed you'), await chip(p)); await pic(p, 'live-passed-you');

  // the open board: another person's new score arrives without touching anything
  // a message left over from the hands above can open over the table at any moment, and rightly takes the tap (2026-12-29)
  for (let i = 0; i < 5; i++){ await shut(p); if (await p.click('#lbLive', { timeout:2000 }).then(() => 1, () => 0)) break; }
  check('a tap opens the board, on this week', await p.isVisible('#lbSheet') && await p.getAttribute('[data-tab=week]', 'aria-pressed') === 'true'); await p.click('[data-tab=best]'); await p.waitForTimeout(600); await pic(p, 'live-board');
  await save('b', 'Big Tuna', 999000, 77000); check('not there yet', !/999,000/.test(await p.innerText('#lbList')));
  await later(p, 16); await p.waitForTimeout(700); check('an open board brings in new scores by itself', /999,000/.test(await p.innerText('#lbList')), await p.innerText('#lbList'));
  await p.click('#lbSheet [data-close]');

  // joined: your own row counts the hand at once, in the right order, even with no connection
  await p.evaluate(() => { const { lb } = __bj; lb.id = 'c'.repeat(32); lb.name = 'Sam'; return __bj.lbSync(); }); await p.context().setOffline(true); await save('d', 'Close By', 1, 1);
  const off = await p.evaluate(() => { const { lb, S } = __bj; const me = lb.rows.find(x => x.you); lb.rows.forEach(x => { if (!x.you && x.n === me.n - 1) x.p = me.p + 30; }); S.playPres += 60; __bj.render(); const r = __bj.lbRows(); return { was: me.p, now: r.filter(x => x.you).map(x => x.p), n: r.every((x, j) => x.n === j + 1), order: r.every((x, j) => !j || r[j - 1].p >= x.p) }; });
  check('joined: your own row moves at once, the order holds', off.now.length === 1 && off.now[0] >= off.was + 59 && off.n && off.order, off); await p.waitForTimeout(1200); check('no connection: the place stays', /^#\d/.test(await chip(p)), await chip(p));
  await p.context().setOffline(false);

  // every table, every size: readable, and clear of the dealer's label and the shoe
  const bad = [];   // measured at rest: the pop when the place changes starts at 80% size, and could start just as it was measured
  for (const [w, h] of [[390, 797], [320, 568], [844, 390], [768, 1024]]){ await p.setViewportSize({ width:w, height:h });
    for (let t = 0; t < 8; t++) for (const label of ['Dealer shows <b>Ace</b>', 'Dealer <b>21, blackjack</b>']){
      const g = await p.evaluate(([t, label]) => { for (let i = 0; i < 8; i++) document.documentElement.classList.toggle('t' + i, i === t); document.getElementById('dealerLabel').innerHTML = label;
        const e = document.getElementById('lbLive'); e.style.animation = 'none'; [...e.children].forEach((x, i) => x.textContent = ['#14 ▼', 'Lucky Pete', 'passed you'][i]); const a = e.getBoundingClientRect(), d = document.getElementById('dealerLabel').getBoundingClientRect(), k = document.getElementById('topRow').getBoundingClientRect();
        return { right: a.right, dl: d.left, w: a.width, h: a.height, in: a.top >= k.top - 2 && a.bottom <= k.bottom + 2, size: Math.min(...[...e.children].map(x => parseFloat(getComputedStyle(x).fontSize))) }; }, [t, label]);
      if (g.right > g.dl || g.w < 44 || g.h < 44 || !g.in || g.size < 16) bad.push([w, t, label, g]); if (label.includes('Ace')) await pic(p, 'felt-' + w + '-t' + t); } }
  check('fits beside the dealer on all eight tables at four sizes, letters 16px or more', !bad.length, bad.slice(0, 3)); await p.context().close();

  await side;
  check('no errors', !errs.length, errs);
  await b.close(); srv.close(); fs.unlinkSync(file); console.log(fails.length ? 'FAIL: ' + fails.join('; ') : 'PASS'); process.exitCode = fails.length ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
