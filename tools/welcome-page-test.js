// The public listing page, welcome/ (Mike, 2026-12-20: "update the web page so it has the same features as an app page in the
// app store", then "show that this game is still in development"). Checks, on a copy of the site served on this computer:
//  - it never loads the password screen (lock.js) and both Play buttons open the game at the site's root;
//  - "In development" shows by the name, with the line saying it's still being built;
//  - all 7 screenshots and the 1200x630 share picture load, and the share tags point at the picture;
//  - no ratings, reviews, stars or download counts anywhere;
//  - every visible piece of text is 16px or more at 4.5:1 or better, on a phone, a small phone and a computer, with the
//    Download app steps and a full-size screenshot open too; nothing spills sideways on a phone;
//  - the buttons read Play online and Download app (Mike, 2026-12-20: "can you make the options play online or download app?");
//  - Download app shows the iPhone steps first on an iPhone (Safari only) and the Android steps first on Android;
//  - on Android, Chrome finds the game installable from this page, and Download app fires the phone's own one-tap install
//    (the game's start address, so it is the game that installs), then says Installed;
//  - short (Mike, 2026-12-20: "1/3 of the amount of copy"): the five highlights he named (Guppy to Whale, realistic rules,
//    1 to 6 decks, plays offline, online tournaments coming soon), and no how-to-play, What's New, Privacy or Information;
//  - with the game already on the phone (its offline helper running), a visit to the page stores nothing in the game's
//    offline store (this fails without the welcome/ line in sw.js: the page and all 7 pictures were kept there), the offline
//    game is untouched, and a changed screenshot shows on the next visit.
// Usage: node tools/welcome-page-test.js [shotsdir]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const out = process.argv[2];
let fails = 0; const check = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const site = await require('./serve')();
  const W = site.url + 'welcome/';
  const b = await chromium.launch();
  const open = async (vp, q = '', mobile = true) => {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    p.reqs = []; p.on('request', r => p.reqs.push(r.url()));
    await p.goto(W + q); await p.waitForLoadState('load'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
    return { ctx, p };
  };
  async function readable(p, name) {
    const bad = await p.evaluate(() => {
      const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
      const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(.*,\s*0\)$/.test(c) && c !== 'transparent') return c; } return 'rgb(7, 2, 26)'; };
      const outl = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode());) {
        const el = n.parentElement; if (!n.textContent.trim() || el.closest('script,style') || !el.getClientRects().length || el.closest('[hidden]')) continue;
        if (getComputedStyle(el).visibility === 'hidden') continue;
        const cs = getComputedStyle(el), size = parseFloat(cs.fontSize);
        const a = lum(cs.color), c = lum(bgOf(el)), ratio = (Math.max(a, c) + .05) / (Math.min(a, c) + .05);
        if (size < 16 || ratio < 4.5) outl.push(`"${n.textContent.trim().slice(0, 30)}" ${size}px ${ratio.toFixed(2)}:1`);
      }
      return outl;
    });
    check(!bad.length, name + ': all text 16px+ at 4.5:1+' + (bad.length ? ' — too small or faint: ' + bad.join('; ') : ''));
  }
  const shot = async (p, f, full = true) => { if (out) await p.screenshot({ path: path.join(out, f), fullPage: full }); };

  // ---- phone ----
  let { ctx, p } = await open({ width: 390, height: 844 });
  check(!p.reqs.some(u => /lock\.js/.test(u)) && !(await p.$('#vw-lock')), 'the password screen is not loaded');
  const plays = await p.$$eval('a.btn.play', as => as.map(a => a.href));
  check(plays.length >= 2 && plays.every(h => h === site.url), 'every Play button opens the game at the site root: ' + plays.join(', '));
  const labels = await p.$$eval('a.btn.play, [data-add]', bs => bs.map(x => x.textContent.trim()));
  check(labels.filter(l => l === 'Play online').length === 3 && labels.filter(l => l === 'Download app').length === 1 && !labels.includes('Play'), 'buttons read Play online and Download app: ' + labels.join(' / '));
  check(await p.isVisible('#devBadge') && (await p.innerText('#devBadge')).trim() === 'In development', '"In development" badge by the name');
  check(/early test version/.test(await p.innerText('#devNote')) && /changes/.test(await p.innerText('#devNote')), 'the line saying it is an early test version (Mike, 2026-12-20: the link goes to testers; "It shouldn\'t try to appeal like a finished product")');
  const imgs = await p.$$eval('#shots img', is => is.map(i => i.getAttribute('src')));
  for (const i of await p.$$('#shots img')) await i.scrollIntoViewIfNeeded();
  await p.waitForTimeout(600);
  const sizes = await p.$$eval('#shots img', is => is.map(i => i.naturalWidth + 'x' + i.naturalHeight));
  check(imgs.length === 7 && sizes.every(s => s === '780x1688'), '7 screenshots load at 780x1688: ' + sizes.join(' '));
  const kb = imgs.reduce((a, f) => a + fs.statSync(path.join(__dirname, '..', 'welcome', f)).size, 0) / 1024;
  check(kb < 700, 'screenshots weigh ' + Math.round(kb) + ' KB in all (under 700)');
  const og = await p.$eval('meta[property="og:image"]', m => m.content), tw = await p.$eval('meta[name="twitter:card"]', m => m.content);
  check(/^https:\/\/ahnnyc\.github\.io\/Blackjack-\/welcome\/share\.jpg(\?|$)/.test(og) && tw === 'summary_large_image', 'share tags point at welcome/share.jpg, large card');
  check(/early test version/i.test(await p.$eval('meta[property="og:description"]', m => m.content)), 'the share text says it is an early test version');
  const share = await p.evaluate(u => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth + 'x' + i.naturalHeight); i.onerror = () => r('missing'); i.src = u; }), W + 'share.jpg');
  check(share === '1200x630', 'share picture is 1200x630: ' + share);
  const text = await p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('meta')].map(m => m.content).join(' '));
  check(!/\brating|\breview|\bstars?\b|★|\d[\d,.]*\s*[KkMm+]*\s*(downloads|installs|players)\b|testimonial|\b\d(\.\d)? out of 5/i.test(text), 'no ratings, reviews, stars or download counts');
  const words = await p.evaluate(() => document.querySelector('main').innerText.split(/\s+/).filter(Boolean).length + document.querySelector('.sky').innerText.split(/\s+/).filter(Boolean).length);
  check(words <= 400, 'short: ' + words + ' words on the page (Mike, 2026-12-20: a third of the 1,160 it had)');
  const said = await p.evaluate(() => document.body.innerText);
  check(['Guppy to Whale', 'Realistic rules', '1 to 6 decks', 'Plays offline', 'Online tournaments', 'Planned'].every(x => said.includes(x)), 'the five highlights Mike asked for, tournaments marked Planned');
  check(!/How to play|What's New|Privacy|Information/.test(said), 'no how-to-play rules, What\'s New, Privacy or Information table');
  check(!(await p.evaluate(() => document.scrollingElement.scrollWidth > innerWidth)), 'nothing spills sideways on a phone');
  await readable(p, 'phone');
  await shot(p, 'welcome-phone.png');
  await p.click('[data-add]'); await p.waitForTimeout(300);
  check((await p.innerText('#addH')) === 'Download the app' && await p.isVisible('#stepsBox'), 'with no one-tap install offered, Download app shows the steps');
  await readable(p, 'phone, Download app steps');
  await shot(p, 'welcome-add.png', false);
  await p.click('#addSheet [data-close]');
  await p.click('#shots .shot button'); await p.waitForTimeout(400);
  check(await p.isVisible('#zoomSheet') && /A blackjack/.test(await p.innerText('#zoomCap')), 'tapping a screenshot shows it bigger');
  await p.click('[data-zoom="1"]'); await p.waitForTimeout(200);
  check(/2 of 7/.test(await p.innerText('#zoomCap')), 'and steps to the next one');
  await readable(p, 'phone, screenshot full size');
  await shot(p, 'welcome-zoom.png', false);
  check(!p.errs.length, 'no script errors: ' + p.errs.join('; '));
  await ctx.close();

  // ---- the right steps first for each phone ----
  for (const [q, first] of [['?show=ios', 'iPhone'], ['?show=android', 'Android']]) {
    ({ ctx, p } = await open({ width: 390, height: 844 }, q));
    await p.click('[data-add]'); await p.waitForTimeout(200);
    const order = await p.$$eval('#addSheet .os h3', hs => hs.map(h => h.textContent));
    check(order[0] === first, q + ': ' + first + ' steps first (' + order.join(', ') + ')');
    if (first === 'iPhone') check(/only Safari can add it/.test(await p.innerText('#addSheet')), 'iPhone: says only Safari can add it');
    await ctx.close();
  }

  // ---- Android: the phone's own one-tap install ----
  ({ ctx, p } = await open({ width: 390, height: 844 }, '?show=android'));
  { const cdp = await ctx.newCDPSession(p);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    check(!installabilityErrors.length, 'Chrome finds the game installable from this page ' + JSON.stringify(installabilityErrors));
    const m = await cdp.send('Page.getAppManifest');
    check(/\/manifest\.webmanifest$/.test(m.url) && !m.errors.length && !m.url.includes('welcome'), 'it uses the game\'s own home-screen settings: ' + m.url); }
  // headless Chrome never offers the prompt on its own: hand the page one the way Chrome does and record what it does
  await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); window.__prompted = 0;
    e.prompt = () => { window.__prompted++; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
    dispatchEvent(e); window.__held = e.defaultPrevented; });
  check(await p.evaluate(() => window.__held), 'Chrome\'s own install bar is held back for the button');
  await p.click('[data-add]'); await p.waitForTimeout(300);
  check(await p.evaluate(() => window.__prompted) === 1, 'Download app fires the phone\'s own install');
  check(await p.isVisible('#doneBox') && !(await p.isVisible('#stepsBox')), 'then says Installed');
  await readable(p, 'Android, installed'); await shot(p, 'welcome-installed.png', false);
  await ctx.close();

  // ---- a small phone and a computer ----
  ({ ctx, p } = await open({ width: 320, height: 568 }));
  check(!(await p.evaluate(() => document.scrollingElement.scrollWidth > innerWidth)), 'nothing spills sideways at 320px');
  await readable(p, 'small phone'); await ctx.close();
  ({ ctx, p } = await open({ width: 1280, height: 900 }, '', false));
  await readable(p, 'computer');
  check(await p.isVisible('[data-step="1"]'), 'arrows beside the screenshots on a computer');
  await shot(p, 'welcome-desktop.png'); await ctx.close();

  // ---- with the game installed: the offline helper leaves the page alone ----
  ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  p = await ctx.newPage();
  await p.goto(site.url); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(800);
  check(await p.evaluate(() => !!navigator.serviceWorker.controller), 'the game\'s offline helper is running');
  await p.goto(W); await p.waitForTimeout(800);
  const keys = await p.evaluate(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname); return out; });
  check(!keys.some(k => k.includes('welcome')), 'nothing from welcome/ is kept in the game\'s offline store (' + keys.join(', ') + ')');
  const game = await p.evaluate(async () => { const k = (await caches.keys())[0]; const r = await (await caches.open(k)).match(location.origin + '/index.html'); return r ? (await r.text()).includes('vw-build') : false; });
  check(game, 'the offline game is still the game');
  // a new picture on the site shows at once
  const f = path.join(site.dir, 'welcome/shots/1-blackjack.webp');
  fs.copyFileSync(path.join(site.dir, 'welcome/shots/2-table.webp'), f);
  await p.reload(); await p.waitForTimeout(800);
  const same = await p.evaluate(async () => { const a = await (await fetch('shots/1-blackjack.webp')).arrayBuffer(), b = await (await fetch('shots/2-table.webp')).arrayBuffer(); return a.byteLength === b.byteLength; });
  check(same, 'a changed screenshot shows on the next visit, not an old saved copy');
  await ctx.close();

  await b.close(); await site.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
