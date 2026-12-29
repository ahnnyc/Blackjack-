// The free game ends in a win at Swordfish, with an email sign-up (Mike, 2026-12-28): the real game against the real sign-up code
// (signup/worker.js) on a throwaway database. Usage: node tools/cap-test.js [folder for pictures]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { DatabaseSync } = require('node:sqlite'), { pathToFileURL } = require('url');
const HOOK = 'window.__bj = { get S(){ return S; }, set hist(h){ history = h; }, render, saveLocal, newGame, prestige, levelOf, get queue(){ return sheetQueue; }, queueSheet, fenceSheet, okBtn };\nCAP.on = true;\n';
const shots = process.argv[2];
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
  const file = require('./page')('cap-page.html', { hook: HOOK, rules: { fence:false, warn:false } }).slice(7);
  const html = fs.readFileSync(file, 'utf8'); if (!/const SIGNUP_URL = [^\n]*/.test(html)) throw new Error('SIGNUP_URL not found');
  fs.writeFileSync(file, html.replace(/const SIGNUP_URL = [^\n]*/, "const SIGNUP_URL = 'http://127.0.0.1:" + srv.address().port + "/';"));
  const b = await chromium.launch();
  const phone = async (w = 390, h = 797) => { const c = await b.newContext({ viewport:{ width:w, height:h }, deviceScaleFactor:2, isMobile:true, hasTouch:true, reducedMotion:'reduce' }); if (!shots) await c.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(pathToFileURL(file).href); await p.waitForTimeout(1200); return p; };
  const near = p => p.evaluate(() => { const S = __bj.S; S.bankroll = 12000; S.playPres = 9999.9; S.level = S.gifted = 2; S.lineChecked = 2; S.shark = 0; __bj.render(); });
  const vis = (p, id) => p.evaluate(i => !document.getElementById(i).hidden, id);
  const shot = async (p, n) => { if (shots) await p.screenshot({ path: shots + '/' + n + '.png' }); };
  // plays real hands with the real buttons until the ending shows
  const play = async (p, max = 14) => { for (let n = 0; n < max; n++){
      if (await p.evaluate(() => !!__bj.S.dead)) return n;
      await p.evaluate(() => { if (!__bj.S.bet) { const c = [...document.querySelectorAll('.chipbtn, #chips button, .chip')].find(x => x.offsetParent && !x.disabled); if (c) c.click(); } });
      for (let i = 0; i < 60; i++){
        const s = await p.evaluate(() => { const S = __bj.S; if (S.dead) return 'dead'; const f = document.getElementById('fenceSheet'); if (!f.hidden){ const x = [...f.querySelectorAll('#fenceBtns button')].pop(); x && x.click(); return 'msg'; }
          const bs = [...document.querySelectorAll('#actions button')].filter(x => x.offsetParent && !x.disabled), by = r => bs.find(x => r.test(x.textContent.trim()));
          const x = by(/^(No thanks|Decline|No insurance|No$)/i) || by(/^Stand/i) || by(/^(Rebet|Repeat|Deal)/i); if (x){ const d = /^(Rebet|Repeat|Deal)/i.test(x.textContent.trim()); x.click(); return d ? 'deal' : 'move'; } return bs.map(x => x.textContent).join('|'); });
        if (s === 'dead') return n; await p.waitForTimeout(150); if (s === 'deal' && i) break; } }
    return -1; };

  let p = await phone(); await near(p); check('one point short: still playing', await p.evaluate(() => !__bj.S.dead && __bj.levelOf(__bj.prestige()) === 2));
  check('not counted before the end', got().length === 0, got()); down = true;
  const played = await play(p); check('playing real hands wins the game at Swordfish', played >= 0, played);
  await p.waitForFunction(() => !document.getElementById('fenceSheet').hidden, null, { timeout:12000 }).catch(() => {});
  let t = await p.evaluate(() => document.getElementById('fenceSheet').innerText); check('it says you made it, and Swordfish', /You made it!/i.test(t) && /Swordfish/i.test(t) && !/\$50,000|credit/i.test(t), t);
  await p.waitForTimeout(shots ? 4000 : 900); await shot(p, '1-you-win');
  check('no connection at the win: not counted yet, and the win still shows', got().length === 0, got()); down = false;
  const saved = await p.evaluate(() => __bj.S.dead.chips); await p.reload(); await p.waitForTimeout(1500);
  check('closing the game there comes back to the sign-up', await vis(p, 'capSheet') && !(await vis(p, 'deadSheet')) && await p.evaluate(() => __bj.S.dead.chips) === saved);
  await p.waitForTimeout(800); await shot(p, '2-sign-up');
  check('counted when the game is next opened, with no email given', got().length === 1 && rows().length === 1, [got(), rows()]);
  await p.reload(); await p.waitForTimeout(1500); check('opening it again doesn’t count twice', got().length === 1, got());
  const box = await p.evaluate(() => { const q = document.querySelector('#capSheet .panel'), small = [...q.querySelectorAll('*')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.textContent); return { wide: q.scrollWidth > q.clientWidth, small }; });
  check('fits the width, no lettering under 16 pixels', !box.wide && !box.small.length, box);
  await p.mouse.click(5, 5); check('a tap outside doesn’t close it', await vis(p, 'capSheet'));
  const err = () => p.evaluate(() => { const e = document.getElementById('capErr'); return e.hidden ? '' : e.textContent; });
  await p.tap('#capGo'); check('empty: asks for it', /Type your email/.test(await err()), await err());
  await p.fill('#capEmail', 'mike@'); await p.tap('#capGo'); check('not an email: says so', /doesn’t look like/.test(await err()), await err());
  down = true; await p.fill('#capEmail', 'New.Player@Example.com'); await p.tap('#capGo'); await p.waitForTimeout(500); check('no answer: says so, keeps the address', /didn’t go through/.test(await err()) && await p.inputValue('#capEmail') === 'New.Player@Example.com' && await vis(p, 'capForm'), await err()); down = false;
  await p.tap('#capGo'); await p.waitForFunction(() => !document.getElementById('capDone').hidden, null, { timeout:4000 }).catch(() => {});
  check('signed up, and on the list', await vis(p, 'capDone') && !(await vis(p, 'capForm')) && rows().some(x => x.email === 'new.player@example.com'), rows()); await shot(p, '3-signed-up');
  await p.reload(); await p.waitForTimeout(1500); check('remembered', await vis(p, 'capDone') && !(await vis(p, 'capForm')));
  await p.waitForTimeout(800); await p.tap('#capNew'); await p.waitForTimeout(600);
  g = await p.evaluate(() => ({ dead: __bj.S.dead, money: __bj.S.bankroll, lvl: __bj.S.level, due: !!__bj.S.capDue })); check('a new game starts from the beginning', !g.dead && g.money === 3000 && g.lvl === 0 && !g.due && !(await vis(p, 'capSheet')), g);

  await near(p); await play(p); await p.waitForTimeout(1200); check('a second win on the same phone doesn’t count twice', await p.evaluate(() => !!__bj.S.dead) && got().length === 1, got());

  // a message already waiting, and the juice man's bill, can't get in ahead of the win
  p = await phone(); await p.evaluate(() => { __bj.queueSheet(() => __bj.fenceSheet('Bill', '', 'x', [__bj.okBtn()])); __bj.S.bankroll = 12000; __bj.S.level = __bj.S.gifted = 2; __bj.S.playPres = 26000; __bj.render(); });
  await p.waitForFunction(() => !document.getElementById('fenceSheet').hidden, null, { timeout:12000 }).catch(() => {});
  check('another phone counts, at the win itself', got().length === 2, got());
  t = await p.evaluate(() => document.getElementById('fenceH').textContent); g = await p.evaluate(() => [__bj.S.level, __bj.S.dead && __bj.S.dead.cap]); check('the win comes first, even for a jump past Swordfish', t === 'You made it!' && g[0] === 3 && g[1], [t, g]);
  // already Swordfish or higher before this: plays on
  p = await phone(); await p.evaluate(() => { __bj.S.level = __bj.S.gifted = 3; __bj.S.playPres = 24999; __bj.render(); __bj.S.playPres = 25001; __bj.render(); }); await p.waitForTimeout(2500);
  g = await p.evaluate(() => [__bj.S.level, !!__bj.S.dead]); check('a game already at Swordfish plays on to Shark, and isn’t counted', g[0] === 4 && !g[1] && got().length === 2, [g, got()]);
  // small and large phones, for the look
  for (const [w, h] of [[320, 568], [430, 932]]){ p = await phone(w, h); await p.evaluate(() => { __bj.S.bankroll = 12000; __bj.S.level = __bj.S.gifted = 2; __bj.S.playPres = 10000; __bj.render(); }); await p.reload(); await p.waitForTimeout(2300);
    const q = await p.evaluate(() => { const x = document.querySelector('#capSheet .panel'), n = document.getElementById('capNew'); n.scrollIntoView(); const r = n.getBoundingClientRect(); const o = { wide: x.scrollWidth > x.clientWidth, reach: r.bottom <= innerHeight + 1 }; x.scrollTop = 0; return o; }); check(w + ' wide: fits, and every button can be reached', !q.wide && q.reach, q); await shot(p, '4-' + w); }
  check('no errors', !errs.length, errs);
  await b.close(); srv.close(); fs.rmSync(file, { force:true }); console.log(fails.length ? 'FAILED: ' + fails.join('; ') : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
