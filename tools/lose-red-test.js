// A losing result is a red box with white words, at every table (Mike, 2026-12-24: "can you make the lose message in red?").
// A win and a push are not red. Usage: node tools/lose-red-test.js [folder for pictures]
const { chromium } = require('playwright'); const fs = require('fs'), os = require('os');
const HOOK = 'window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, get busy(){ return busy; } };\n';
const file = os.tmpdir() + '/lose-red-page.html', shots = process.argv[2];
fs.writeFileSync(file, '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(__dirname + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const lum = c => { const v = c.map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
// ranks are 0-based: dealt you, dealer, you, dealer; then you stand
const CASES = [['lose', [9, 9, 7, 9], 'bad'], ['win', [9, 9, 9, 7], 'good'], ['push', [9, 9, 9, 9], '']];
(async () => {
  const b = await chromium.launch(); const fails = [];
  await Promise.all(CASES.map(async ([name, cards, cls]) => {
    const p = await (await b.newContext({ viewport: { width: 402, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
    p.on('pageerror', e => fails.push(name + ': ' + e.message));
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.goto('file://' + file); await p.waitForTimeout(800); if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    await p.evaluate(cards => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { dealerTalk: false, warn: false, fence: false, stay: false, insurance: false, evenMoney: false });
      S.shoe = cards.concat(Array(300).fill(9)); S.pos = 0; S.shoeDecks = S.settings.decks; S.bet = 25; __bj.render(); }, cards);
    await p.click('#actions .betrow button:first-child'); await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'player', null, { timeout: 8000 });
    await p.click('#actions button:text-is("Stand")'); await p.waitForFunction(() => !document.getElementById('banner').hidden, null, { timeout: 9000 });
    await p.waitForTimeout(700);
    for (const t of name === 'lose' ? [0, 1, 2, 3, 4] : [0]) {
      const m = await p.evaluate(t => { const root = document.documentElement; root.className = root.className.replace(/\bt\d\b/g, '').trim() + ' t' + t;
        const n = s => getComputedStyle(s).backgroundColor.match(/\d+/g).slice(0, 3).map(Number), c = s => getComputedStyle(s).color.match(/\d+/g).slice(0, 3).map(Number), B = document.getElementById('banner'), r = B.getBoundingClientRect();
        return { cls: ['good', 'bad'].find(x => B.classList.contains(x)) || '', text: B.innerText.replace(/\s+/g, ' '), bg: n(B), ink: ['.big', '.amt', '.rk'].map(s => c(B.querySelector(s))), inside: r.left >= 0 && r.right <= innerWidth }; }, t);
      const red = m.bg[0] > 140 && m.bg[1] < 60 && m.bg[2] < 60, least = Math.min(...m.ink.map(i => ratio(i, m.bg)));
      const ok = m.cls === cls && red === (name === 'lose') && least >= 4.5 && m.inside;
      console.log(name, 'table ' + t, m.text, 'red:', red, 'contrast:', least.toFixed(1), ok ? 'ok' : 'WRONG'); if (!ok) fails.push(name + ' table ' + t);
      if (shots) await p.screenshot({ path: `${shots}/lose-red-${name}-${t}.png` });
    }
  }));
  await b.close(); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); process.exitCode = fails.length ? 1 : 0;
})();
