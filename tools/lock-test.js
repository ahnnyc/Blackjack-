// Checks the password screen (2026-12-13): the game and the install page are hidden behind it, a wrong word is refused
// in words, the right word (any capitals, spaces around it) opens the page and is remembered, a phone that already has a
// game saved is let straight in, and once unlocked the game still opens offline.
// Uses 127.0.0.1, because the lock is switched off on localhost for the other checks.
// Usage: node tools/lock-test.js [folder for pictures]
const { chromium, devices } = require('playwright');
const PASSWORD = 'testword';   // the check swaps its own word into its copy of lock.js; the real one is not in the code
(async () => {
  const site = await require('./serve')();
  const fs = require('fs'), crypto = require('crypto'), lockFile = site.dir + '/lock.js', asIs = fs.readFileSync(lockFile, 'utf8');
  fs.writeFileSync(lockFile, fs.readFileSync(lockFile, 'utf8').replace(/var KEY = '[0-9a-f]*'/, "var KEY = '" + crypto.createHash('sha256').update(PASSWORD).digest('hex') + "'"));
  const url = site.url.replace('localhost', '127.0.0.1');
  const shots = process.argv[2];
  const b = await chromium.launch();
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };

  // As the site has it now: no password (Mike, 2026-12-28: "remove the password screen"). Everything after this turns it on in the copy.
  const mine = fs.readFileSync(lockFile, 'utf8'); fs.writeFileSync(lockFile, asIs);
  for (const page of ['', 'install/']){ const c = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }); await c.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const q = await c.newPage(); await q.goto(url.replace(/index\.html$/, '') + page); await q.waitForTimeout(1200);
    check(!(await q.$('#vw-lock')) && !(await q.evaluate(() => document.documentElement.classList.contains('vw-locked'))), 'a new phone is not asked for a password: ' + (page || 'game')); await c.close(); }
  fs.writeFileSync(lockFile, mine);

  // A new phone, the game
  let ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  let p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(600);
  check(await p.isVisible('#vw-lock'), 'game: password screen shown');
  check(!(await p.isVisible('#app')), 'game: game hidden behind it');
  if (shots) await p.screenshot({ path: shots + '/lock-game.png' });
  await p.fill('#vw-pw', 'guess'); await p.click('#vw-lock button'); await p.waitForTimeout(300);
  check(/isn.t the password/.test(await p.textContent('#vw-lock .msg')), 'wrong word refused in words');
  check(!(await p.isVisible('#app')), 'wrong word: game still hidden');
  if (shots) await p.screenshot({ path: shots + '/lock-wrong.png' });
  await p.fill('#vw-pw', '  Test ' + PASSWORD.slice(4) + ' '); await p.click('#vw-lock button'); await p.waitForTimeout(500);
  check(!(await p.isVisible('#vw-lock')) && await p.isVisible('#app'), 'right word (capital, spaces inside and around) opens the game');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(600);
  check(!(await p.isVisible('#vw-lock')) && await p.isVisible('#app'), 'remembered after reload');
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(1200);
  check(!(await p.isVisible('#vw-lock')) && await p.isVisible('#app'), 'opens offline once unlocked');
  await ctx.setOffline(false);
  await p.goto(url + 'install/'); await p.waitForTimeout(500);
  check(!(await p.isVisible('#vw-lock')), 'install page open on the same phone');
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await ctx.close();

  // A new phone, the install page
  ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  p = await ctx.newPage();
  await p.goto(url + 'install/'); await p.waitForTimeout(500);
  check(await p.isVisible('#vw-lock') && !(await p.isVisible('main')), 'install page: hidden behind the password');
  check(await p.$eval('#vw-lock img', i => i.naturalWidth > 0), 'install page: icon shows');
  if (shots) await p.screenshot({ path: shots + '/lock-install.png' });
  await p.fill('#vw-pw', PASSWORD); await p.press('#vw-pw', 'Enter'); await p.waitForTimeout(400);
  check(await p.isVisible('main') && !(await p.isVisible('#vw-lock')), 'install page: Enter key opens it');
  await ctx.close();

  // A phone that already had the game before the lock
  ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => { if (!localStorage.getItem('cg.state.v2')) localStorage.setItem('cg.state.v2', '{}'); });
  p = await ctx.newPage();
  await p.goto(url); await p.waitForTimeout(500);
  check(!(await p.isVisible('#vw-lock')), 'existing player let straight in');
  await ctx.close();

  // Text size and contrast on the screen
  ctx = await b.newContext({ ...devices['iPhone SE'] });
  p = await ctx.newPage(); await p.goto(url); await p.waitForTimeout(400);
  const small = await p.$$eval('#vw-lock *', els => els.filter(e => e.textContent.trim() && e.children.length === 0 && parseFloat(getComputedStyle(e).fontSize) < 16).length);
  check(small === 0, 'no text under 16px');
  check(await p.$eval('#vw-lock button', e => e.getBoundingClientRect().bottom <= innerHeight), 'Enter button on screen at iPhone SE size');
  await ctx.close();

  await b.close(); await site.close();
  console.log(fails.length ? 'FAIL (' + fails.length + ')' : 'PASS');
  process.exit(fails.length ? 1 : 0);
})();
