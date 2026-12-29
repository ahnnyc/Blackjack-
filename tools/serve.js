// Serves a copy of the game on this computer (http://localhost:PORT/), the way a phone gets it from the web, so the
// offline copy (sw.js) can install. The page, sw.js, manifest and icons are copied to a temporary folder, so a test
// may change them without touching the real ones.
// Added 2026-12-11 so offline-test, update-test and lost-save-test run with no setup.
// Usage: const site = await require('./serve')(); ... site.url, site.dir (the copy), await site.close()
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const root = path.join(__dirname, '..');
const FILES = ['index.html', 'sw.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'install/index.html', 'move.js', 'carry/index.html', 'arrive/index.html', 'lock.js', 'opening.js'];
// the public listing page and its pictures (2026-12-20)
FILES.push('welcome/index.html', 'welcome/share.jpg', ...fs.readdirSync(path.join(root, 'welcome/shots')).map(f => 'welcome/shots/' + f));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
module.exports = () => new Promise(resolve => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-site-'));
  FILES.forEach(f => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(dir, f)); });
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
    if (p.endsWith('/')) p += 'index.html';   // install/ is the install page
    const file = path.join(dir, p);
    if (p.includes('..') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
  server.listen(0, '127.0.0.1', () => resolve({
    url: 'http://localhost:' + server.address().port + '/', dir,
    close: () => new Promise(r => server.close(() => { fs.rmSync(dir, { recursive: true, force: true }); r(); }))
  }));
});
