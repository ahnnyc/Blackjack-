// Proves the game installs its offline copy and then plays with the connection off.
// Usage: node tools/offline-test.js [url] [screenshot.png]
// With no url it copies the site into a fresh temporary folder and serves it over http on a free port.
// The screenshot goes to the system's temporary folder unless a path is given.
const { chromium, devices } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');

const ROOT = path.join(__dirname, '..');

// A copy of the site (what sw.js caches, plus sw.js), served like GitHub Pages ("keep for 10 minutes").
function serveCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bj-offline-'));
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
// Plays whatever the table asks for until a new bet can be placed (finishes a hand in progress).
async function finishHand(p) {
  for (let i = 0; i < 150; i++) {
    if (await p.isVisible('#fenceSheet')) { await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(300); continue; }
    const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
    if (labels.some(l => /^(5|25|100|500|1K)$/.test(l) || l.startsWith('Deal') || l.startsWith('Rebet'))) return;
    if (!labels.length) { await p.waitForTimeout(80); continue; }
    const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0];
    await p.click(`#actions button:not([disabled]):text-is("${pick}")`); if (await p.isVisible('#warnOk')) await p.click('#warnOk');
  }
}

(async () => {
  const site = process.argv[2] ? { url: process.argv[2], close: () => {} } : await serveCopy();
  const shot = process.argv[3] || path.join(os.tmpdir(), 'offline-test.png');
  const expectTitle = (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/<title>([^<]*)<\/title>/) || [])[1];
  const b = await chromium.launch();
  let res;
  try {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.stack || e.message));
    await p.goto(site.url);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload();
    const controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);
    await p.click('#bankStart');
    await p.waitForTimeout(300);
    const bankOnline = await p.textContent('#bankAmt');

    await ctx.setOffline(true);
    await p.reload();
    await p.waitForTimeout(1200); if (await p.isVisible('#fenceSheet')) { await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(300); }   // the Welcome back message
    const title = await p.title();
    const bank = await p.textContent('#bankAmt');
    // play three hands offline
    let played = 0;
    for (let i = 0; i < 400 && played < 3; i++) {
      if (await p.isVisible('#fenceSheet')) { await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(300); continue; }   // Welcome back, a bill or an offer
      const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (!labels.length) { await p.waitForTimeout(80); continue; }
      if (labels.some(l => l.startsWith('Deal'))) { await p.click('#actions button:has-text("Deal")'); played++; continue; }
      if (labels.some(l => /^(5|25|100|500|1K)$/.test(l))) { await p.click('#actions .chip:not([disabled])'); continue; }
      const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0];
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`); if (await p.isVisible('#warnOk')) await p.click('#warnOk');
    }
    await finishHand(p);   // the third hand was only dealt
    await p.waitForTimeout(3000);
    await p.reload();
    const stillOpens = await p.evaluate(() => !!document.querySelector('#table'));
    const hist = await p.evaluate(() => JSON.parse(localStorage.getItem('cg.history.v2') || '[]').length);
    await p.screenshot({ path: shot });
    res = { controlled, offlineTitle: title, bankOnline, bankAfterOfflineReload: bank, handsDealtOffline: played, handsRecordedOffline: hist, opensAfterPlayingOffline: stillOpens, screenshot: shot, errors: errs };
  } finally {
    await b.close();
    site.close();
  }
  console.log(JSON.stringify(res));
  const checks = [
    ['the offline copy is installed and in charge', res.controlled],
    ['the game opens offline (title "' + expectTitle + '")', !!expectTitle && res.offlineTitle === expectTitle],
    ['the chips survive the offline reload', !!res.bankOnline && res.bankAfterOfflineReload === res.bankOnline],
    ['three hands dealt offline', res.handsDealtOffline === 3],
    ['all three offline hands are recorded after another offline reload', res.handsRecordedOffline >= 3],
    ['still opens after playing offline', res.opensAfterPlayingOffline],
    ['no page errors', res.errors.length === 0],
  ];
  for (const [name, ok] of checks) { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) process.exitCode = 1; }
})().catch(e => { console.error(e); process.exitCode = 1; });
