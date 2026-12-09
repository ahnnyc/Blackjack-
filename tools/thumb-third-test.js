// Deal, then Hit and Stand, sit a third of the way down the screen, where the thumb rests when the phone is held in one
// hand (Mike, 2026-12-09: "My thumb is at the 1/3 mark from the top"). Checks, while betting and mid-hand: on tall phones the
// row's centre is within 4px of a third of the way down, on a short one within 25px; on every size the cards are not shrunk for it and the felt does
// not scroll more than it did before; Deal and Hit/Stand share the same row. Usage: node tools/thumb-third-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
fs.writeFileSync(dir + '/tt-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const out = {}, fails = [], errs = [];
  for (const [w, h, onThird] of [[430, 932, true], [390, 844, true], [375, 667, false]]){
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + dir + '/tt-page.html'); await p.waitForTimeout(1000);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(500);
    await p.click('.chip.c25'); await p.waitForTimeout(600);
    const m = () => p.evaluate(() => { const row = document.getElementById('actions').firstElementChild, r = row.getBoundingClientRect(), t = document.getElementById('table');
      return { centre: Math.round(r.top + r.height / 2), top: Math.round(r.top), third: Math.round(innerHeight / 3), labels: [...row.querySelectorAll('button')].map(x => x.textContent),
        cw: getComputedStyle(document.documentElement).getPropertyValue('--cw').trim(), scrolls: t.scrollHeight > t.clientHeight + 1 }; });
    const bet = await m();
    await p.click('#actions button:has-text("Deal")');
    let play = null;
    for (let i = 0; i < 100; i++){ const l = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (l.includes('Stand')){ await p.waitForTimeout(400); play = await m(); break; }
      for (const n of ['No insurance', 'No thanks']) if (l.includes(n)) await p.click('#actions button:text-is("' + n + '")');
      if (l.some(x => /^Rebet|^Deal/.test(x))){ await p.click('#actions button:has-text("Rebet"), #actions button:has-text("Deal")'); }
      await p.waitForTimeout(150); }
    const tag = w + 'x' + h; out[tag] = { bet, play };
    for (const [k, s] of [['bet', bet], ['play', play]]){
      if (!s){ fails.push(tag + ' ' + k + ' never reached'); continue; }
      if (onThird && Math.abs(s.centre - s.third) > 4) fails.push(tag + ' ' + k + ' row not at a third');
      if (!onThird && Math.abs(s.centre - s.third) > 25) fails.push(tag + ' ' + k + ' row far from a third');   // short phones: as near as the cards allow
      if (s.cw !== '62px') fails.push(tag + ' ' + k + ' cards shrunk');
      if (s.scrolls) fails.push(tag + ' ' + k + ' felt scrolls');
    }
    if (bet && play && bet.top !== play.top) fails.push(tag + ' Deal and Hit/Stand not in the same row');
    if (bet && !/Deal/.test(bet.labels.join())) fails.push(tag + ' Deal not in the main row');
    if (play && play.labels.join() !== 'Hit,Stand') fails.push(tag + ' Hit and Stand not in the main row');
    await ctx.close();
  }
  out.fails = fails; out.errors = errs; console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/tt-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
