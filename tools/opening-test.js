// The key features video at the opening (Mike, 2026-12-27): plays once on a phone, by itself and silent, with Skip and
// Unmute; waits behind the password; never holds the game up when offline or when the video can't play; no error.
// The test browser can't play the real video's format, so its copy of the site holds opening-test.webm (4 seconds) under
// the real one's name. The real file is only checked to be there and in the format iPhones play.
// The full How to play video from the menu, same day: sound, controls and Close, any number of times, and in words when offline.
// Usage: node tools/opening-test.js [folder for pictures] [another video to use]
const { chromium, devices } = require('playwright'), fs = require('fs'), path = require('path'), crypto = require('crypto');
(async () => {
  const site = await require('./serve')(), url = site.url.replace('localhost', '127.0.0.1'), shots = process.argv[2];
  const vid = site.dir + '/tools/tour/key-features.mp4';
  fs.mkdirSync(path.dirname(vid), { recursive: true });
  const guide = site.dir + '/tools/tour/how-to-play.mp4';
  const good = () => fs.copyFileSync(process.argv[3] || __dirname + '/opening-test.webm', vid); good();
  const KEY = crypto.createHash('sha256').update('testword').digest('hex'), lock = site.dir + '/lock.js';
  fs.writeFileSync(lock, fs.readFileSync(lock, 'utf8').replace(/var KEY = '[0-9a-f]*'/, "var KEY = '" + KEY + "'"));
  const b = await chromium.launch(), fails = [], errs = [];
  const check = (ok, what, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + what + (ok || got === undefined ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(what); };
  const phone = async (opt = {}) => {
    const ctx = await b.newContext({ ...devices['iPhone 13'], ...(opt.view ? { viewport: opt.view } : {}) });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    if (!opt.locked) await ctx.addInitScript(k => { try { localStorage.setItem('vw-unlocked', k); } catch (e) {} }, KEY);
    if (opt.init) await ctx.addInitScript(opt.init);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    return { ctx, p };
  };
  const up = p => p.$('#vw-opening').then(x => !!x);
  const state = p => p.evaluate(() => { const v = document.querySelector('#vw-opening video'); return v && { t: v.currentTime, paused: v.paused, muted: v.muted }; });
  const playing = p => p.waitForFunction(() => { const v = document.querySelector('#vw-opening video'); return v && v.currentTime > .3; }, null, { timeout: 9000 }).then(() => true, () => false);
  const table = p => p.isVisible('#app');
  const jobs = [
    async () => {   // the first opening, to the end, then again, then offline
      const { ctx, p } = await phone(); await p.goto(url);
      check(await playing(p), 'first opening: the video plays by itself', await state(p));
      check((await state(p)).muted, 'it starts silent');
      check(!(await table(p)), 'the table is out of the way');
      if (shots) await p.screenshot({ path: shots + '/opening.png' });
      await p.click('#vw-opening .sound');
      check(!(await state(p)).muted && /^Mute$/.test(await p.textContent('#vw-opening .sound')), 'Unmute turns it on, and says so');
      if (!process.argv[3]) { await p.waitForSelector('#vw-opening', { state: 'detached', timeout: 12000 }).catch(() => {});
        check(!(await up(p)) && await table(p), 'at the end: the table'); }
      await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(1200);
      check(!(await up(p)) && await table(p), 'second opening: no video');
      await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(1200);
      check(await table(p), 'still opens offline');
      const kept = await p.evaluate(async () => { const all = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) all.push(new URL(r.url).pathname); return all; });
      check(kept.includes('/opening.js') && !kept.some(x => /mp4/.test(x)), 'the video is not kept in the offline store', kept);
      await ctx.close();
    },
    async () => {   // Skip, on a small phone; the game works afterwards
      const { ctx, p } = await phone({ view: { width: 320, height: 568 } }); await p.goto(url); await playing(p);
      const fit = await p.$$eval('#vw-opening .btns button', bs => bs.map(x => { const r = x.getBoundingClientRect(), s = getComputedStyle(x); return [r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, r.height, parseFloat(s.fontSize), x.scrollWidth <= x.clientWidth]; }));
      check(fit.length === 2 && fit.every(f => f[0] && f[1] >= 48 && f[2] >= 16 && f[3]), 'small phone: both buttons fit, 16px+', fit);
      if (shots) await p.screenshot({ path: shots + '/opening-small.png' });
      await p.click('#vw-opening .skip'); await p.waitForTimeout(500);
      check(!(await up(p)) && await table(p), 'Skip: straight to the table');
      await p.click('#actions .chip:not([disabled])', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(400);
      check(await p.isEnabled('#actions .betrow button:first-child').catch(() => false), 'and a chip goes down');
      await p.reload(); await p.waitForTimeout(1000); check(!(await up(p)), 'after Skip it does not come back');
      await ctx.close();
    },
    async () => {   // behind the password
      const { ctx, p } = await phone({ locked: true }); await p.goto(url); await p.waitForTimeout(700);
      check(await p.isVisible('#vw-lock') && !(await up(p)), 'password first, no video yet');
      await p.fill('#vw-pw', 'testword'); await p.click('#vw-lock button');
      check(await playing(p), 'after the password: the video'); await ctx.close();
    },
    async () => {   // a phone that won't start a video by itself (battery saver)
      const { ctx, p } = await phone({ init: () => { const real = HTMLMediaElement.prototype.play; let tapped = false; addEventListener('click', () => { tapped = true; }, true);
        HTMLMediaElement.prototype.play = function () { return tapped ? real.call(this) : Promise.reject(new DOMException('no', 'NotAllowedError')); }; } });
      await p.goto(url); await p.waitForTimeout(700);
      check(await p.isVisible('#vw-opening .play'), 'won\'t start by itself: a Play video button');
      if (shots) await p.screenshot({ path: shots + '/opening-play.png' });
      await p.click('#vw-opening .play'); check(await playing(p), 'and a tap plays it'); await ctx.close();
    },
    async () => {   // an update that reloads the game mid-session waits for the next opening
      const { ctx, p } = await phone({ init: () => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); sessionStorage.setItem('vw-updated', '1'); } } });
      await p.goto(url); await p.waitForTimeout(900); check(!(await up(p)) && await table(p), 'reloaded by an update: no video in the middle of playing');
      await p.reload(); check(await playing(p), 'the next opening shows it'); await ctx.close();
    },
    async () => {   // How to play, in the menu
      const { ctx, p } = await phone({ view: { width: 320, height: 568 }, init: () => localStorage.setItem('vw-opening-seen', '1') }); fs.copyFileSync(__dirname + '/opening-test.webm', guide);
      await p.goto(url); await p.waitForTimeout(900);
      for (const time of ['first', 'second']) {
        await p.click('#openMenu'); await p.waitForTimeout(300);
        if (time === 'first') { check(/^How to play$/.test(await p.textContent('#menuSheet .menubtn:not([hidden])')), 'menu: How to play comes first');
          if (shots) await p.screenshot({ path: shots + '/guide-menu.png' }); }
        await p.click('#openGuide'); check(await playing(p), 'menu, ' + time + ' time: the video plays'); if (time === 'first') await p.click('#vw-opening .skip');
      }
      const g = await p.evaluate(() => { const v = document.querySelector('#vw-opening video'); return { src: v.getAttribute('src'), muted: v.muted, controls: v.controls, btns: [...document.querySelectorAll('#vw-opening .btns button')].map(x => x.textContent) }; });
      check(/how-to-play/.test(g.src) && !g.muted && g.controls && g.btns.join() === 'Close', 'the full video, with sound, controls and Close', g);
      if (shots) await p.screenshot({ path: shots + '/guide.png' });
      await p.click('#vw-opening .skip'); await p.waitForTimeout(300); check(!(await up(p)) && await table(p), 'Close: back to the table');
      await p.click('#muteBtn'); await p.click('#openMenu'); await p.click('#openGuide'); await playing(p);
      check((await state(p)).muted, 'the game\'s sound off: the video starts silent too');
      await p.waitForSelector('#vw-opening', { state: 'detached', timeout: 12000 }).catch(() => {}); check(!(await up(p)) && await table(p), 'at the end: back to the table');
      await ctx.setOffline(true); await p.click('#openMenu'); await p.click('#openGuide'); await p.waitForTimeout(400);
      check(await p.isVisible('#vw-opening .msg') && /needs an internet connection/.test(await p.textContent('#vw-opening .msg')), 'offline: says it needs the internet');
      if (shots) await p.screenshot({ path: shots + '/guide-offline.png' });
      await p.click('#vw-opening .skip'); check(await table(p), 'and Close still works'); await ctx.close();
    },
  ];
  await Promise.all(jobs.map(j => j()));
  // the video can't load, or never arrives
  for (const [name, act] of [['missing', () => fs.unlinkSync(vid)], ['not playable', () => fs.writeFileSync(vid, 'not a video')]]) {
    act(); const { ctx, p } = await phone(); await p.goto(url); await p.waitForTimeout(1500);
    check(!(await up(p)) && await table(p), 'video ' + name + ': the game opens as usual');
    check(!(await p.evaluate(() => localStorage.getItem('vw-opening-seen'))), 'video ' + name + ': gets another try next time');
    await ctx.close(); good();
  }
  { const { ctx, p } = await phone(); await ctx.route(/key-features/, () => {}); await p.goto(url); await p.waitForTimeout(800);
    check(await up(p) && await p.isVisible('#vw-opening .skip'), 'video slow: Loading, with Skip'); await p.waitForTimeout(10500);
    check(!(await up(p)) && await table(p), 'video never arrives: the game opens after 10 seconds'); await ctx.close(); }
  for (const name of ['key-features', 'how-to-play']) { const real = fs.readFileSync(path.join(__dirname, 'tour/' + name + '.mp4'));
  check(real.includes('avc1') && real.includes('mp4a') && real.indexOf('moov') < real.indexOf('mdat'), name + ': the real video is there, in the format iPhones play, ready to start before it has all arrived'); }
  check(fs.readFileSync(site.dir + '/index.html', 'utf8').includes('src="opening.js"'), 'the game page asks for it');
  check(!errs.length, 'no page errors', errs);
  await b.close(); await site.close();
  console.log(fails.length ? 'FAILED: ' + fails.length : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})();
