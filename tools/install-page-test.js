// Checks the install page (install/index.html, Mike 2026-12-11): each phone and computer gets its own version, the Install
// button fires the browser's own install prompt, Chrome finds the game installable, text is 16px or more with 4.5:1 contrast,
// and opening the install page never replaces the game's offline copy.
// Usage: node tools/install-page-test.js [folder for pictures]
const { chromium, devices } = require('playwright');
const out = process.argv[2] || null;
(async () => {
  const site = await require('./serve')(), page = site.url + 'install/';
  const b = await chromium.launch();
  const fails = [], errs = [];
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const UA = {
    safari: devices['iPhone 13'].userAgent,
    chrome: devices['iPhone 13'].userAgent.replace(/Version\/[\d.]+ /, 'CriOS/131.0.6778.73 '),
    instagram: devices['iPhone 13'].userAgent + ' Instagram 350.0.0.0 (iPhone14,5; iOS 18_1)',
  };

  async function open(dev, { ua, standalone, setup } = {}) {
    const ctx = await b.newContext({ ...dev, ...(ua ? { userAgent: ua } : {}), deviceScaleFactor: out ? (dev.deviceScaleFactor || 2) : 1 });
    if (!out) await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());   // pictures use the real fonts
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    if (standalone) await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    if (setup) await setup(p);
    await p.goto(page);
    await p.waitForLoadState('load'); if (out) await p.evaluate(() => document.fonts.ready);
    return { ctx, p };
  }

  // Every visible piece of text: at least 16px, and at least 4.5:1 against what is behind it.
  async function readable(p, name) {
    const bad = await p.evaluate(() => {
      const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
      const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(.*,\s*0\)$/.test(c) && c !== 'transparent') return c; } return 'rgb(7, 2, 26)'; };
      const out = [];
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode());) {
        const el = n.parentElement; if (!n.textContent.trim() || !el.getClientRects().length || el.closest('[hidden]')) continue;
        const cs = getComputedStyle(el), size = parseFloat(cs.fontSize);
        const a = lum(cs.color), c = lum(bgOf(el)), ratio = (Math.max(a, c) + .05) / (Math.min(a, c) + .05);
        if (size < 16 || ratio < 4.5) out.push(`"${n.textContent.trim().slice(0, 30)}" ${size}px ${ratio.toFixed(2)}:1`);
      }
      return out;
    });
    check(!bad.length, name + ' text too small or faint: ' + bad.join('; '));
  }
  const shot = async (p, f) => { if (out) await p.screenshot({ path: require('path').join(out, f), fullPage: true }); };
  const common = async (p, name, wantPlay = true) => {
    check(await p.isVisible('text=saved on that phone only'), name + ': no "saved on that phone only" line');
    check(await p.isVisible('#playLink') === wantPlay, name + ': Play in the browser link ' + (wantPlay ? 'missing' : 'shown'));
    check(await p.isVisible('img.icon') && await p.evaluate(() => document.querySelector('img.icon').naturalWidth === 512), name + ': icon missing');
    await readable(p, name);
  };

  // iPhone in Safari: the three Safari steps with a drawn Share symbol.
  { const { ctx, p } = await open(devices['iPhone 13'], { ua: UA.safari });
    check(await p.getAttribute('html', 'data-version') === 'ios', 'Safari iPhone got ' + await p.getAttribute('html', 'data-version'));
    check(await p.locator('[data-for="ios"] ol.steps li').count() === 3, 'Safari: not three steps');
    check(await p.isVisible('[data-for="ios"] [aria-label^="Share symbol"] svg'), 'Safari: no drawn Share symbol');
    check(await p.isVisible('[data-for="ios"] ol.steps >> text=Add to Home Screen'), 'Safari: no Add to Home Screen step');
    await common(p, 'Safari'); await shot(p, 'iphone-safari.png'); await ctx.close(); }

  // iPhone in Chrome or inside Instagram: open it in Safari, with a working Copy link button.
  for (const [who, ua] of [['Chrome on iPhone', UA.chrome], ['Instagram on iPhone', UA.instagram]]) {
    const { ctx, p } = await open(devices['iPhone 13'], { ua });
    check(await p.getAttribute('html', 'data-version') === 'ios-other', who + ' got ' + await p.getAttribute('html', 'data-version'));
    check(await p.isVisible('text=Open this page in Safari'), who + ': no Open in Safari');
    await p.click('[data-for="ios-other"] button[data-copy]');
    await p.waitForTimeout(200);
    const copied = await p.evaluate(() => navigator.clipboard.readText());
    check(copied === page, who + ': Copy link put "' + copied + '" on the clipboard');
    check(/Link copied. Now open Safari and/.test(await p.textContent('[data-for="ios-other"] [data-copied]')), who + ': no "Link copied"');
    await common(p, who); if (who.startsWith('Chrome')) await shot(p, 'iphone-chrome.png'); await ctx.close();
  }

  // Android: written steps until Chrome offers its install, then one big button that fires Chrome's own prompt.
  { const { ctx, p } = await open(devices['Pixel 7']);
    check(await p.getAttribute('html', 'data-version') === 'android', 'Android got ' + await p.getAttribute('html', 'data-version'));
    check(await p.isVisible('#stepsBox') && !(await p.isVisible('#installBtn')), 'Android: steps not shown before the prompt is offered');
    await common(p, 'Android, no prompt'); await shot(p, 'android-steps.png');
    // Does Chrome itself consider the game installable from this page?
    const cdp = await ctx.newCDPSession(p);
    await p.evaluate(() => navigator.serviceWorker.ready);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    check(!installabilityErrors.length, 'Chrome says not installable: ' + JSON.stringify(installabilityErrors));
    const manifest = await cdp.send('Page.getAppManifest');
    check(!manifest.errors.length, 'manifest errors: ' + JSON.stringify(manifest.errors));
    check(/\/manifest\.webmanifest$/.test(manifest.url), 'install page has no manifest');
    // The prompt: headless Chrome never offers it on its own, so hand the page one the way Chrome does and record what it does.
    await p.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true });
      window.__prompted = 0;
      e.prompt = () => { window.__prompted++; return Promise.resolve(); };
      e.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
      dispatchEvent(e); window.__defaultPrevented = e.defaultPrevented;
    });
    check(await p.isVisible('#installBtn') && !(await p.isVisible('#stepsBox')), 'Android: Install button not shown once offered');
    check(await p.evaluate(() => window.__defaultPrevented), 'Android: Chrome\'s own mini-bar not held back for the button');
    await readable(p, 'Android, with button'); await shot(p, 'android-button.png');
    await p.click('#installBtn'); await p.waitForTimeout(200);
    check(await p.evaluate(() => window.__prompted) === 1, 'Android: Install button did not fire the prompt');
    check(await p.isVisible('#doneBox') && await p.isVisible('#doneBox >> text=Open the game'), 'Android: no Installed / Open the game after accepting');
    await shot(p, 'android-installed.png'); await ctx.close(); }

  // Computer: QR code and the Play in browser link.
  { const { ctx, p } = await open({ viewport: { width: 1280, height: 900 } });
    check(await p.getAttribute('html', 'data-version') === 'desktop', 'Computer got ' + await p.getAttribute('html', 'data-version'));
    check(await p.isVisible('svg.qr'), 'Computer: no QR code');
    check(/install\//.test(await p.getAttribute('svg.qr', 'aria-label')), 'Computer: QR code is not for the install page');
    await common(p, 'Computer'); await shot(p, 'computer.png'); await ctx.close(); }

  // Already on the home screen: says so and offers Open the game.
  { const { ctx, p } = await open(devices['iPhone 13'], { ua: UA.safari, standalone: true });
    check(await p.getAttribute('html', 'data-version') === 'installed', 'Home-screen got ' + await p.getAttribute('html', 'data-version'));
    check(await p.isVisible('text=You already have it') && await p.isVisible('[data-for="installed"] >> text=Open the game'), 'Home-screen: no Open the game');
    await common(p, 'Home-screen', false); await shot(p, 'iphone-installed.png'); await ctx.close(); }

  // The game's offline copy survives a visit to the install page, and the install page itself opens offline.
  { const ctx = await b.newContext({ ...devices['Pixel 7'] });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(site.url); await p.evaluate(() => navigator.serviceWorker.ready);
    await p.goto(page); await p.waitForTimeout(500);
    const saved = await p.evaluate(async () => { const c = await caches.keys().then(k => caches.open(k.find(x => x.startsWith('bj-2')))); const r = await c.match(location.origin + '/index.html');  /* where the game's offline copy is kept */ return r ? r.text() : 'NONE ' + (await caches.keys()).join(','); });
    check(/id="app"/.test(saved) && !/Get Vegas Whale on your phone/.test(saved), 'install page replaced the offline game: ' + saved.slice(0, 120));
    await ctx.setOffline(true);
    await p.reload(); check(/Get Vegas Whale/.test(await p.title()), 'install page does not open offline');
    await p.goto(site.url); await p.waitForTimeout(500);
    check(/Vegas Whale/.test(await p.title()) && await p.$('#app') !== null, 'game does not open offline after visiting the install page');
    await ctx.close(); }

  check(!errs.length, 'page errors: ' + errs.join('; '));
  await b.close(); await site.close();
  console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'PASS: iPhone Safari, iPhone Chrome, Instagram, Android (steps, button, prompt fired, installed), computer, home screen, offline copy kept');
  process.exit(fails.length ? 1 : 0);
})();
