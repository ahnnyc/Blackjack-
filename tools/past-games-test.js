// Past games on the Record page (Mike, 2026-12-04: "Show the game stats on the Record page too", then "Record games."):
// each finished game shows the game-over list, newest first, with Prev and Next; how it ended; highest rank only where it
// was saved (games that ended after this went in); starting over saves the end and the highest rank; the current game is
// not in the list; the totals gain Time played and Biggest bet.
// Usage: node tools/past-games-test.js [shots dir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, get history(){ return history; }, hideSheets, render, applyMotion, newGame, cashList };\n";
const src = fs.readFileSync(dir + '/game.html', 'utf8');
fs.writeFileSync(dir + '/pg-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' + src.replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1 }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + dir + '/pg-page.html'); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  // three games: 1 (old save, no rank saved, lost to the juice man), 2 (played, then started over: rank saved by newGame), 3 = now
  await p.evaluate(() => { const S = __bj.S, H = __bj.history, t0 = Date.UTC(2026, 10, 20, 15);
    S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets();
    S.sessions = [{ s: 1, start: 1000, at: t0 }, { s: 2, start: 1000, at: t0 + 864e5 * 5 }]; S.session = 2;
    H.length = 0;
    for (let i = 0; i < 30; i++) H.push({ t: t0 + i * 60000, s: 1, b: 1000, d: [], h: [{ c: [], bet: 25, r: i % 3 ? 'lose' : 'win', n: 0 }], w: 25, n: i % 3 ? -25 : 25 });
    H.push({ t: t0 + 31 * 60000, s: 1, b: 1000, d: [], h: [{ c: [], bet: 200, r: 'bj', n: 300 }], w: 200, n: 300 });
    __bj.cashList().push({ t: t0 + 32 * 60000, s: 1, a: 0, b: 0, k: 'dead', fate: 2, amt: 5000 });
    for (let i = 0; i < 12; i++) H.push({ t: t0 + 864e5 * 5 + i * 120000, s: 2, b: 1000, d: [], h: [{ c: [], bet: 50, r: 'win', n: 50 }], w: 50, n: 50 });
    S.gifted = 3; S.level = 2; S.dead = null; S.round = null; S.shark = 0; S.card = 0;
    __bj.newGame(false); __bj.hideSheets(); });
  const sess = await p.evaluate(() => ({ cur: __bj.S.session, two: __bj.S.sessions.find(x => x.s === 2) }));
  check('startOverSaves', sess.cur === 3 && sess.two.top === 3 && sess.two.end > 0, sess);
  await p.click('#openMenu'); await p.waitForTimeout(300); await p.click('#openRecord'); await p.waitForTimeout(600);
  const read = () => p.evaluate(() => ({ shown: !document.getElementById('pastGames').hidden, note: document.getElementById('pastNote').textContent,
    rows: [...document.querySelectorAll('#pastStats .er')].map(r => r.querySelector('.what').textContent + '=' + r.querySelector('.amt').textContent),
    pos: document.getElementById('pastPos').textContent, prev: document.getElementById('pastPrev').disabled, next: document.getElementById('pastNext').disabled }));
  const g2 = await read();
  if (shots){ await p.evaluate(() => document.getElementById('pastGames').scrollIntoView()); await p.waitForTimeout(200); await p.screenshot({ path: shots + '/past-games.png' }); }
  check('newestFirst', g2.shown && /^Game 2, .*You started over\.$/.test(g2.note) && g2.pos === '1 of 2' && g2.prev && !g2.next, g2);
  check('game2Rows', g2.rows.join('|') === 'Hands played=12|Time played=22 minutes|Total bet=$600|Biggest bet=$50|Biggest win=$50|Net result=+$600|Blackjacks=0|Highest prestige=Swordfish', g2.rows);
  await p.click('#pastNext'); await p.waitForTimeout(200);
  const g1 = await read();
  check('olderGame', /^Game 1, .*The juice man broke your knees\.$/.test(g1.note) && g1.pos === '2 of 2' && !g1.prev && g1.next, g1);
  check('noRankWhenUnknown', g1.rows.length === 7 && !g1.rows.some(r => /Highest prestige/.test(r)) && g1.rows[0] === 'Hands played=31' && g1.rows.includes('Blackjacks=1') && g1.rows.includes('Biggest bet=$200'), g1.rows);
  const totals = await p.evaluate(() => [...document.querySelectorAll('#stats .stat .k')].map(x => x.textContent));
  check('totalsAdded', totals.includes('Time played') && totals.includes('Biggest bet'), totals);
  await b.close(); fs.unlinkSync(dir + '/pg-page.html');
  console.log(JSON.stringify({ ...out, errors, fails }, null, 1)); process.exit(fails.length || errors.length ? 1 : 0);
})();
