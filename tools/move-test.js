// The move to playvegaswhale.com (Mike, 2026-12-28): two addresses on this computer, the old one as it is on GitHub and the
// new one through the real site/worker.js. Real hands are played at the old address and must be there at the new one.
// Usage: node tools/move-test.js [chromium|webkit]
const pw = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const kind = process.argv[2] || 'chromium', old = await require('./serve')(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'move-'));
  fs.copyFileSync(__dirname + '/../site/worker.js', tmp + '/worker.mjs');
  const worker = (await import(pathToFileURL(tmp + '/worker.mjs').href)).default; let open = true;
  const srv = http.createServer(async (q, s) => { if (!open){ s.writeHead(302, { location: old.url + 'welcome/', 'access-control-allow-origin':'*' }); return s.end(); }
    const r = await worker.fetch(new Request('https://' + q.headers.host + q.url, { method:q.method, headers: Object.fromEntries(Object.entries(q.headers).filter(([k]) => /^(range|if-)/.test(k))) }), { FROM: old.url.slice(0, -1) });
    const head = Object.fromEntries(r.headers); if (head.location) head.location = head.location.replace('https://localhost', 'http://localhost');   // the real address is always secure; this stand-in isn't
    s.writeHead(r.status, head); s.end(Buffer.from(await r.arrayBuffer())); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const NOW = 'http://localhost:' + srv.address().port + '/', OLD = old.url;
  const mv = old.dir + '/move.js', src = fs.readFileSync(mv, 'utf8'); if (!src.includes("old: 'https://ahnnyc.github.io/Blackjack-/', now: 'https://playvegaswhale.com/'")) throw new Error('addresses not found in move.js');
  fs.writeFileSync(mv, src.replace("old: 'https://ahnnyc.github.io/Blackjack-/', now: 'https://playvegaswhale.com/'", `old: '${OLD}', now: '${NOW}'`));
  const b = await pw[kind].launch(), fails = [], errs = [], check = (n, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok || got === undefined ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const phone = async (opt = {}) => { const c = await b.newContext({ viewport:{ width:390, height:797 }, isMobile: kind !== 'firefox', hasTouch:true, reducedMotion:'reduce' }); await c.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    if (opt.app) await c.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value:true }));
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };
  const settle = async (p, where) => { await p.waitForURL(u => u.href.startsWith(where) && !/carry|arrive/.test(u.pathname), { timeout:15000 }).catch(() => {}); await p.waitForTimeout(1500); return p.url(); };
  const chips = p => p.evaluate(() => document.getElementById('bankAmt').textContent);
  const read = p => p.evaluate(async () => { const o = {}; for (const k of Object.keys(localStorage)) o[k] = localStorage.getItem(k);
    const d = await new Promise(r => { const q = indexedDB.open('compulsive-gambler'); q.onsuccess = () => r(q.result); }); const n = await new Promise(r => { const t = d.transaction('rounds').objectStore('rounds').count(); t.onsuccess = () => r(t.result); }); d.close();
    return { o, hands: JSON.parse(o['cg.history.v2'] || '[]').length, deep: n }; });
  const hand = async p => { for (let i = 0; i < 160; i++){ const s = await p.evaluate(() => { const vis = x => x.offsetParent && !x.disabled, f = document.getElementById('fenceSheet'); if (f && !f.hidden){ const x = [...f.querySelectorAll('#fenceBtns button')].pop(); if (x) x.click(); return ''; }
      const bs = [...document.querySelectorAll('#actions button')].filter(vis), by = r => bs.find(x => r.test(x.textContent.trim())); const x = by(/^(No thanks|Decline|No insurance|No$)/i) || by(/^Stand/i); if (x){ x.click(); return 'move'; } const d = by(/^(Rebet|Repeat|Deal)/i); if (d){ d.click(); return 'deal'; } const c = [...document.querySelectorAll('#actions .chip')].find(vis); if (c) c.click(); return ''; });
      await p.waitForTimeout(200); if ((await p.evaluate(() => JSON.parse(localStorage.getItem('cg.history.v2') || '[]').length)) >= 3) return; } };

  // before the new address is up, nothing changes at the old one
  open = false; let p = await phone(); await p.goto(OLD); await p.waitForTimeout(1500); check('before the switch: the old address plays as always', p.url() === OLD && await p.isVisible('#app'), p.url());
  await hand(p); await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(1500);   // reopened, so nothing is still settling when the chips are read
  await p.evaluate(() => { localStorage.setItem('vw.board', '{"id":"abc","name":"Tester"}'); localStorage.setItem('vw.signup', 'me@example.com'); });
  const had = await read(p), money = await chips(p); check('real hands played there', had.hands >= 3 && had.deep >= 3, [had.hands, had.deep]);

  // after it
  open = true; await p.goto(OLD + '?utm=x'); check('then the old address goes to the new one, keeping what followed the ?', (await settle(p, NOW)) === NOW + '?utm=x', p.url());
  let got = await read(p); check('the chips are the same', await chips(p) === money && /\$/.test(money), [money, await chips(p)]);
  check('every hand came', got.hands === had.hands && got.hands >= 3, [got.hands, got.deep]);
  check('so did the leaderboard name and the sign-up', JSON.parse(got.o['vw.board']).name === 'Tester' && got.o['vw.signup'] === 'me@example.com', got.o['vw.board']);
  check('it plays on', await p.isVisible('#app') && await p.evaluate(() => getComputedStyle(document.documentElement).visibility) === 'visible');
  await p.goto(NOW); await p.waitForTimeout(1200); check('and is there on the next visit, asked only once', p.url() === NOW && await chips(p) === money, p.url());
  const c = p.context(), kept = await c.newPage(); open = false; await kept.goto(OLD); await kept.waitForTimeout(1500);
  check('the old address still has it all', kept.url() === OLD && (await read(kept)).hands === had.hands && await chips(kept) === money, kept.url()); await kept.close(); open = true;
  await p.goto(NOW + 'arrive/#key=' + 'a'.repeat(32) + '&d=jeyJrZWVwIjp7ImNnLnN0YXRlLnYyIjoieCJ9fQ'); await settle(p, NOW); check('a made-up link can’t replace a game', await chips(p) === money && (await read(p)).hands === had.hands);

  // straight to the new address
    p = await phone(); await p.goto(OLD + 'icon-180.png'); await p.evaluate(([a, h]) => { for (const k in a) localStorage.setItem(k, a[k]); }, [had.o]);   // planted from a picture's page, where no game is running to write over it
  await p.goto(NOW); await settle(p, NOW); check('coming to the new address first also brings the game', await chips(p) === money, [money, await chips(p)]);
  // a slow answer: the game mustn't start meanwhile, and save a new game in the way of the one coming
  p = await phone(); await p.goto(OLD + 'icon-180.png'); await p.evaluate(([a, h]) => { for (const k in a) localStorage.setItem(k, a[k]); }, [had.o]);
  await p.route('**/carry/**', async r => { await new Promise(x => setTimeout(x, 3000)); await r.continue(); }); p.goto(NOW).catch(() => {}); await p.waitForTimeout(2200);
  const early = await p.evaluate(() => [!!document.getElementById('app'), !!localStorage.getItem('cg.state.v3')]).catch(() => 'moving'); check('a slow answer: the game waits for it', !early[0] && !early[1] || early === 'moving', early);
  await settle(p, NOW); await p.waitForTimeout(3500); check('and still brings the game', await chips(p) === money && (await p.evaluate(() => JSON.parse(localStorage.getItem('cg.history.v2') || '[]').length)) === had.hands, [money, await chips(p)]);
  p = await phone(); await p.goto(NOW + '?fbclid=1'); check('a new player just gets a new game', (await settle(p, NOW)) === NOW + '?fbclid=1' && await chips(p) === '$3,000', [p.url(), await chips(p)]);
  check('and the old address holds nothing that could break it', await (async () => { const k = await p.context().newPage(); open = false; await k.goto(OLD); await k.waitForTimeout(1200); const r = await k.evaluate(() => new Promise(r => { const q = indexedDB.open('compulsive-gambler'); q.onsuccess = () => { const n = q.result.objectStoreNames.length; q.result.close(); r(n); }; })); open = true; return r === 2; })());
  p = await phone(); await p.goto(NOW + 'arrive/#key=' + 'a'.repeat(32) + '&d=jeyJrZWVwIjp7ImNnLnN0YXRlLnYyIjoieCJ9fQ'); await settle(p, NOW); check('a made-up link can’t put a game on a new phone', (await p.evaluate(() => localStorage.getItem('cg.state.v2'))) === null);

  // a long history. In Chromium more than the quick store holds, so the sturdier one is used; WebKit on Windows is far too slow at that one
  const N = kind === 'chromium' ? 40000 : 12000;
  p = await phone(); await p.goto(OLD + 'icon-180.png');
  const big = await p.evaluate(async ([a, N]) => { for (const k in a) if (k !== 'cg.history.v2') localStorage.setItem(k, a[k]); const h = JSON.parse(a['cg.history.v2']), all = []; for (let i = 0; i < N; i++) all.push({ ...h[i % h.length], t: (h[0].t || 0) + i * 7919 % 86400000, x: Math.random().toString(36) });
    try { localStorage.setItem('cg.history.v2', JSON.stringify(all)); } catch (e) { localStorage.removeItem('cg.history.v2'); }
    if (N === 12000) return JSON.stringify(all).length;
    const d = await new Promise(r => { const q = indexedDB.open('compulsive-gambler', 1); q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('rounds'); }; q.onsuccess = () => r(q.result); }); await new Promise(r => { const t = d.transaction(['kv', 'rounds'], 'readwrite'); all.forEach((x, i) => t.objectStore('rounds').put(x, i)); t.objectStore('kv').put(a['cg.state.v3'], 'sealed'); t.oncomplete = r; }); d.close(); return JSON.stringify(all).length; }, [had.o, N]);
  const t0 = Date.now(); await p.goto(OLD); await p.waitForURL(u => u.hash === '' && u.href.startsWith(NOW) && !/carry|arrive/.test(u.pathname), { timeout:30000 }).catch(() => {}); const took = Date.now() - t0; await settle(p, NOW);
  // (WebKit: only the quick store is counted; the game is still copying to the slow one)
  got = N === 12000 ? { deep:0, hands: await p.evaluate(() => JSON.parse(localStorage.getItem('cg.history.v2') || '[]').length) } : await read(p);
  check(N.toLocaleString('en-US') + ' hands (' + (big / 1e6).toFixed(1) + ' million letters) come across, in ' + (took / 1000).toFixed(1) + ' s', Math.max(got.hands, got.deep) === N && await chips(p) === money, [got.hands, got.deep, await chips(p), p.url().slice(0, 80)]);

  // a copy on the home screen stays put; the other pages move too
  p = await phone({ app:true }); await p.goto(OLD); await p.waitForTimeout(1500); check('a home-screen copy at the old address stays there', p.url() === OLD && await p.isVisible('#app'), p.url());
  p = await phone({ app:true }); await p.goto(NOW); await p.waitForTimeout(1500); check('a home-screen copy at the new address opens straight away', p.url() === NOW && await p.isVisible('#app'), p.url());
  p = await phone(); await p.goto(OLD + 'install/'); check('the install page moves', (await settle(p, NOW)) === NOW + 'install/', p.url());
  await p.goto(OLD + 'welcome/'); check('the listing page moves', (await settle(p, NOW)) === NOW + 'welcome/', p.url());
  await p.click('#playTop'); await settle(p, NOW); check('and its Play button opens the game at the new address', p.url() === NOW, p.url());
  if (kind === 'chromium'){ await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(1200); await p.context().setOffline(true); await p.reload(); await p.waitForTimeout(1200); check('the new address opens with no connection', await p.isVisible('#app')); }

  // the site itself
  const w = (u, o) => worker.fetch(new Request(u, o), { FROM: OLD.slice(0, -1) });
  let r = await w('https://www.playvegaswhale.com/install/?a=1'); check('www goes to the plain address', r.status === 301 && r.headers.get('location') === 'https://playvegaswhale.com/install/?a=1');
  r = await w('http://www.playvegaswhale.com/?a=1'); check('without https too: one address, one saved game', r.status === 301 && r.headers.get('location') === 'https://playvegaswhale.com/?a=1');
  r = await w('https://playvegaswhale.com/'); check('no visitor counter gets added to the page', /no-transform/.test(r.headers.get('cache-control')));
  r = await w('https://playvegaswhale.com/install'); check('/install goes to /install/', r.headers.get('location') === 'https://playvegaswhale.com/install/');
  r = await w('https://playvegaswhale.com/nothing.html'); check('a page that isn’t there says so', r.status === 404); r = await w('https://playvegaswhale.com/', { method:'POST' }); check('nothing can be sent to it', r.status === 405);
  check('no errors', !errs.length, errs);
  await b.close(); srv.close(); await old.close(); fs.rmSync(tmp, { recursive:true, force:true }); console.log(fails.length ? 'FAILED: ' + fails.join('; ') : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
