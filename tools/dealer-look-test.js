// The dealer's remarks stand out (Mike, 2026-12-04: "i'm not always reading the dealer comments", then "build it like the
// mockup"): a light card with dark text at 20px, contrast well over 4.5:1, a speech icon, in the middle of the table; and the
// longest line fits on a 320px phone without spilling off the card.
// Usage: node tools/dealer-look-test.js [shots dir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, dealerShow, DEALER_LINES };\n";
const src = fs.readFileSync(dir + '/game.html', 'utf8');
fs.writeFileSync(dir + '/dlook-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' + src.replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
const lum = c => { const v = c.match(/\d+/g).slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
(async () => {
  const b = await chromium.launch(), errors = [];
  for (const w of [390, 320]){
    const p = await b.newPage({ viewport: { width: w, height: 700 } }); p.on('pageerror', e => errors.push(String(e)));
    await p.goto('file://' + dir + '/dlook-page.html'); await p.waitForTimeout(1500);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
    const longest = await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets();
      const all = Object.values(__bj.DEALER_LINES).flat(2).filter(t => !/\{/.test(t)); return all.sort((a, b) => b.length - a.length)[0]; });
    await p.evaluate(t => __bj.dealerShow(t), longest); await p.waitForTimeout(500);
    const st = await p.evaluate(() => { const box = document.getElementById('dealerSay'), t = document.getElementById('dealerSayT'), cs = getComputedStyle(box), ic = getComputedStyle(box, '::before');
      const r = box.getBoundingClientRect(), tr = t.getBoundingClientRect();
      return { bg: cs.backgroundColor, fg: cs.color, size: parseFloat(cs.fontSize), weight: cs.fontWeight, icon: ic.content !== 'none' && ic.backgroundImage.includes('svg'), visible: !box.hidden,
        inside: tr.left >= r.left && tr.right <= r.right + 0.5 && tr.bottom <= r.bottom + 0.5, onScreen: r.left >= 0 && r.right <= innerWidth }; });
    const L1 = lum(st.bg), L2 = lum(st.fg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    check('look' + w, st.visible && L1 > 0.6 && st.size >= 20 && +st.weight >= 600 && st.icon && ratio >= 7, { ...st, ratio: Math.round(ratio * 10) / 10 });
    check('fits' + w, st.inside && st.onScreen, { longest, inside: st.inside, onScreen: st.onScreen });
    if (shots) await p.screenshot({ path: shots + '/dealer-look-' + w + '.png' });
    await p.close();
  }
  await b.close(); fs.unlinkSync(dir + '/dlook-page.html');
  console.log(JSON.stringify({ ...out, errors, fails }, null, 1)); process.exit(fails.length || errors.length ? 1 : 0);
})();
