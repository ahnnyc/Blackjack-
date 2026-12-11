// Publishes a change while the app is installed and checks ONE reopen shows it,
// then checks the app still opens with the connection off.
// Usage: node tools/update-test.js
// With no arguments it copies the site into a fresh temporary folder, serves it over http
// on a free port, and edits only that copy. The repo's own index.html is never touched.
// Optional: node tools/update-test.js <url> <served index.html> (refuses the repo's own files).
const { chromium, devices } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');

const ROOT = path.join(__dirname, '..');

// A copy of the site (what sw.js caches, plus sw.js), served like GitHub Pages ("keep for 10 minutes").
function serveCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bj-update-'));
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
  let site;
  if (process.argv[2]) {
    const file = path.resolve(process.argv[3] || '');
    if (!process.argv[3] || [path.join(ROOT, 'index.html'), path.join(__dirname, 'game.html')].includes(file)) {
      console.error('Give a served COPY of index.html as the second argument; the repo\'s own files are never edited.');
      process.exitCode = 1; return;
    }
    site = { url: process.argv[2], file, close: () => {} };
  } else site = await serveCopy();

  const file = site.file;
  const original = fs.readFileSync(file, 'utf8');
  const MARK = '<!-- UPDATE-MARKER -->';
  const changed = original.replace('</head>', MARK + '</head>');
  const b = await chromium.launch();
  let res;
  try {
    const ctx = await b.newContext({ ...devices['iPhone 13'] });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(site.url);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload();                                     // now running from the installed copy
    const controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);
    const before = await p.evaluate(() => document.documentElement.outerHTML.includes('UPDATE-MARKER'));
    fs.writeFileSync(file, changed);                      // publish a change
    await p.reload();                                     // one reopen
    const afterOne = await p.evaluate(() => document.documentElement.outerHTML.includes('UPDATE-MARKER'));
    await ctx.setOffline(true);
    await p.reload();
    const offlineOpens = await p.evaluate(() => !!document.querySelector('#table'));
    const offlineHasUpdate = await p.evaluate(() => document.documentElement.outerHTML.includes('UPDATE-MARKER'));
    res = { controlled, markerBefore: before, updateShownAfterOneReopen: afterOne, opensOffline: offlineOpens, offlineCopyIsNewest: offlineHasUpdate, errors: errs };
  } finally {
    fs.writeFileSync(file, original);
    await b.close();
    site.close();
  }
  console.log(JSON.stringify(res));
  const checks = [
    ['the marker could be added to the page copy', changed !== original],
    ['the installed copy is in charge after one reload', res.controlled],
    ['the change is not there before it is published', !res.markerBefore],
    ['ONE reopen shows the change', res.updateShownAfterOneReopen],
    ['the app opens with the connection off', res.opensOffline],
    ['the offline copy is the newest one', res.offlineCopyIsNewest],
    ['no page errors', res.errors.length === 0],
  ];
  for (const [name, ok] of checks) { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) process.exitCode = 1; }
})().catch(e => { console.error(e); process.exitCode = 1; });
