// The count bar stays on screen, with a switch in Settings (Mike, 2026-12-04: "Keeping count meter onscreen. Add a setting
// to turn it on or off", "remove it from the top bar"). Usage: node tools/count-setting-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
fs.writeFileSync(dir + '/csw-page.html', fs.readFileSync(dir + '/../index.html', 'utf8').replace("navigator.serviceWorker.register('sw.js')", 'Promise.resolve()'));
(async () => {
  const b = await chromium.launch(); const fails = [], out = {}, errs = [];
  const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }); await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/csw-page.html'); await p.waitForTimeout(800); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(500);
  // the top row holds Credit, the rank bar (its rank name is a button, since 2026-12-04) and the menu; no Count button
  check('noCountButton', !(await p.$('#countBtn')) && (await p.$$eval('#top button', bs => bs.map(x => x.id))).join() === 'openCredit,levelBtn,openMenu', await p.$$eval('#top button', bs => bs.map(x => x.id)));
  check('onByDefault', await p.isVisible('#countBox'), '');
  const openSettings = async () => { await p.click('#openMenu'); await p.waitForTimeout(300); await p.click('#openSettings'); await p.waitForTimeout(300); };
  await openSettings();
  const row = await p.evaluate(() => { const b = document.getElementById('sw-count'); return [document.getElementById('rl-count').textContent, b.getAttribute('aria-checked'), b.innerText.trim(), b.closest('.rule').previousElementSibling ? 1 : 0]; });
  check('switchInSettings', row[0] === 'Show the card count' && row[1] === 'true' && row[2] === 'On', row);
  await p.click('#sw-count'); await p.waitForTimeout(200);
  check('switchSaysOff', (await p.getAttribute('#sw-count', 'aria-checked')) === 'false' && (await p.innerText('#sw-count')).trim() === 'Off', await p.innerText('#sw-count'));
  await p.click('#settingsSheet [data-close]'); await p.waitForTimeout(300);
  check('offHides', !(await p.isVisible('#countBox')), '');
  await p.reload(); await p.waitForTimeout(1500);
  const wb = await p.$('.sheet:not([hidden]) .row button:last-child'); if (wb) { await wb.click(); await p.waitForTimeout(400); }
  check('offRemembered', !(await p.isVisible('#countBox')), '');
  await openSettings(); await p.click('#sw-count'); await p.waitForTimeout(200); await p.click('#settingsSheet [data-close]'); await p.waitForTimeout(300);
  check('onShows', await p.isVisible('#countBox'), '');
  check('noErrors', !errs.length, errs);
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'ALL OK');
  await b.close(); fs.unlinkSync(dir + '/csw-page.html'); process.exit(fails.length ? 1 : 0);
})();
