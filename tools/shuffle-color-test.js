// The shuffle call is a pale blue card, every other remark stays cream (Mike, 2026-12-10: "Make the shuffle message a
// slightly different color so it will stand out"). Forces a shuffle at the deal, reads the card's color, then an ordinary
// remark, and checks the text stays readable (over 4.5:1). Saves pictures of both with SHOTS=1. Usage: node tools/shuffle-color-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, deal, dealerSay, dealerPick, applyMotion, hideSheets, newShoe };\n";
fs.writeFileSync(dir + '/sc-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
const lum = c => { const v = c.match(/\d+/g).slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + dir + '/sc-page.html'); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; S.settings.rules.warn = false; __bj.applyMotion(); __bj.hideSheets(); S.talk = Object.assign(S.talk || {}, { restarted: true }); S.bet = 25; S.pos = 1e9; });   // the shoe is used up: the next deal shuffles
  await p.evaluate(() => __bj.deal()); await p.waitForTimeout(600);
  const look = () => p.evaluate(() => { const e = document.getElementById('dealerSay'), cs = getComputedStyle(e); return { shown: !e.hidden, shuf: e.classList.contains('shuf'), bg: cs.backgroundColor, fg: cs.color, text: e.innerText }; });
  const sh = await look();
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/shuffle.png' });
  check('shuffleIsBlue', sh.shown && sh.shuf && sh.bg === 'rgb(207, 227, 244)', sh);
  check('shuffleReadable', ratio(sh.bg, sh.fg) >= 4.5, +ratio(sh.bg, sh.fg).toFixed(1));
  await p.evaluate(() => __bj.dealerSay(__bj.dealerPick('vegas'), true)); await p.waitForTimeout(300);
  const ord = await look();
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/ordinary.png' });
  check('ordinaryIsCream', ord.shown && !ord.shuf && ord.bg === 'rgb(243, 231, 196)', ord);
  await b.close(); fs.unlinkSync(dir + '/sc-page.html');
  console.log(JSON.stringify({ ...out, errors, fails }, null, 1)); process.exit(fails.length || errors.length ? 1 : 0);
})();
