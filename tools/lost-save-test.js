// Recreates the iPhone fault: the normal save loses everything after the starting bankroll.
// The sturdier save (IndexedDB) must bring it all back: the same chips, every hand, listed in the Record.
// Usage: node tools/lost-save-test.js [url]
// With no url it copies the site into a fresh temporary folder and serves it over http on a free port.
const { chromium, devices } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');

const ROOT = path.join(__dirname, '..');

// A copy of the site (what sw.js caches, plus sw.js), served like GitHub Pages ("keep for 10 minutes").
function serveCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bj-lostsave-'));
  for (const f of fs.readdirSync(ROOT))
    if (/^(index\.html|sw\.js|manifest\.webmanifest|icon-\d+\.png|offline\.png)$/.test(f)) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  if (fs.existsSync(path.join(ROOT, 'voice'))) fs.symlinkSync(path.join(ROOT, 'voice'), path.join(dir, 'voice'), 'dir');   // read only, never written
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.mp3': 'audio/mpeg' };
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(dir, path.normalize(p));
    if (!f.startsWith(dir + path.sep)) { res.writeHead(404); return res.end(); }
    fs.readFile(f, (err, data) => {
      if (err) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
      res.end(data);
    });
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({
    url: `http://127.0.0.1:${server.address().port}/`, file: path.join(dir, 'index.html'),
    close: () => { if (server.closeAllConnections) server.closeAllConnections(); server.close();
      try { fs.unlinkSync(path.join(dir, 'voice')); } catch (e) {}
      fs.rmSync(dir, { recursive: true, force: true }); }
  })));
}

(async () => {
  const site = process.argv[2] ? { url: process.argv[2], close: () => {} } : await serveCopy();
  const url = site.url;
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() !== 'log' && !m.text().includes('ERR_FAILED')) errs.push(m.type() + ': ' + m.text()); });
    await p.goto(url);
    await p.click('#bankStart');
    await p.waitForTimeout(300);
    const oldState = await p.evaluate(() => localStorage.getItem('cg.state.v2'));   // what the iPhone kept
    let played = 0;
    for (let i = 0; i < 600 && played < 5; i++) {
      if (await p.isVisible('#fenceSheet')) { await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(300); continue; }   // a bill or an offer
      const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (!labels.length) { await p.waitForTimeout(80); continue; }
      if (labels.some(l => l.startsWith('Deal'))) { await p.click('#actions button:has-text("Deal")'); played++; continue; }
      if (labels.some(l => l.startsWith('Rebet'))) { await p.click('#actions button:has-text("Rebet")'); continue; }
      if (labels.some(l => /^(5|25|100|500|1K)$/.test(l))) { await p.click('#actions .chip:not([disabled])'); continue; }
      const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0];
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`); if (await p.isVisible('#warnOk')) await p.click('#warnOk');
    }
    // finish the last hand
    for (let i = 0; i < 100; i++) {
      if (await p.isVisible('#fenceSheet')) { await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(300); continue; }   // a bill or an offer
      const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (labels.some(l => /^(5|25|100|500|1K)$/.test(l) || l.startsWith('Deal') || l.startsWith('Rebet'))) break;
      if (!labels.length) { await p.waitForTimeout(80); continue; }
      const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0];
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`); if (await p.isVisible('#warnOk')) await p.click('#warnOk');
    }
    await p.waitForTimeout(800);
    const before = await p.evaluate(() => ({ bank: document.querySelector('#bankAmt').textContent, hands: JSON.parse(localStorage.getItem('cg.history.v2') || '[]').length }));
    before.idb = await p.evaluate(() => new Promise(res => { const r = indexedDB.open('compulsive-gambler'); r.onsuccess = () => { const t = r.result.transaction(['kv','rounds']); const c = t.objectStore('rounds').count(); const k = t.objectStore('rounds').getAllKeys(); t.oncomplete = () => { res({ rounds: c.result, keys: k.result }); r.result.close(); }; }; }));
    // the fault: normal save rolls back to just after choosing the bankroll
    await p.close();
    const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push(e.message));
    await p2.addInitScript(s => { localStorage.setItem('cg.state.v2', s); localStorage.removeItem('cg.history.v2'); }, oldState);
    await p2.goto(url); await p2.waitForTimeout(1500);
    const rolledBack = oldState;
    const after = await p2.evaluate(() => ({ bank: document.querySelector('#bankAmt').textContent, hands: JSON.parse(localStorage.getItem('cg.history.v2') || '[]').length, bankSheetOpen: !document.querySelector('#bankSheet').hidden }));
    if (await p2.isVisible('#fenceSheet')) { await p2.click('#fenceBtns button:last-child'); await p2.waitForTimeout(300); }   // the Welcome back message
    await p2.click('#openMenu'); await p2.click('#openRecord'); await p2.waitForTimeout(300);
    const listed = await p2.$$eval('#log .entry', es => es.length);
    const res = { played, before, after, listedInRecord: listed, errors: errs };
    console.log(JSON.stringify(res));
    const checks = [
      ['the fault is staged (the save from just after choosing the bankroll exists)', !!oldState],
      ['five hands played', played === 5 && before.hands === 5],
      ['every hand is in the sturdier save before the fault', before.idb.rounds === before.hands],
      ['the chips come back after the save is rolled back', after.bank === before.bank],
      ['every hand comes back after the save is rolled back', after.hands === before.hands],
      ['no "choose your bankroll" screen after the fault', !after.bankSheetOpen],
      ['the Record lists every hand', listed === before.hands],
      ['no page errors or warnings', errs.length === 0],
    ];
    for (const [name, ok] of checks) { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) process.exitCode = 1; }
  } finally {
    await b.close();
    site.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
