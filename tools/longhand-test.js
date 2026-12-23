// Bigger-than-usual results get a remark now and then, ordinary hands none, however many cards they took (Mike, 2026-12-23:
// "How about he doesn't comment on ordinary hands?"; it was most of the time from 2026-11-30, and he then heard the same lines too often).
// Sets up finished hands through the game's own after-hand code, 400 times each at the default level (Sometimes), and counts how
// often the remark comes from the right list; then the ordinary ones again at Every hand, where each must get its remark. Usage: node tools/longhand-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = `window.__bj = { ${require('./page').SUITS}, get S(){ return S; }, setR(x){ R = x; }, hideSheets, render, dealerAfterHand, dealerMem,
  reset(){ dealerEvtAt = 0; dealerEvtPri = 0; clearTimeout(dealerPend); dealerQ = []; dealerHush(); cardsLandAt = 0; bannerAt = 0; } };\n`;
fs.writeFileSync(dir + '/lh-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/lh-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { motion: false, dealerTalk: true, talk: 2, fence: false, stay: false, host: false });
    S.recent = [25, 25, 25, 25, 25, 25, 25, 25, 25, 25]; S.bankroll = 1000; __bj.render(); document.getElementById('banner').hidden = true; });
  // bets at the 6-deck table's $25 minimum (2026-12-19; they were $10)
  // c % 13 is the rank: 0 ace, 1 two ... 9 ten
  const cases = {
    longBust:   { hands: [{ cards: [1, 2, 4, 9], bet: 25, r: 'bust' }], dealer: [9, 7], net: -25, keys: ['bust'] },
    dealerLong: { hands: [{ cards: [9, 7], bet: 25, r: 'win' }], dealer: [5, 2, 3, 9], net: 25, keys: ['dealerBust', 'win'] },
    splitWin:   { hands: [{ cards: [7, 9], bet: 25, r: 'win' }, { cards: [7, 8], bet: 25, r: 'win' }], dealer: [9, 6, 9], net: 50, keys: ['bigWin', 'dealerBust', 'dealerBustBig'] },
    splitLose:  { hands: [{ cards: [7, 5], bet: 25, r: 'lose' }, { cards: [7, 6], bet: 25, r: 'lose' }], dealer: [9, 8], net: -50, keys: ['bigLose'] },
    dblLose:    { hands: [{ cards: [5, 4, 2], bet: 50, r: 'lose', doubled: true }], dealer: [9, 9], net: -50, keys: ['dblLose'] },
    plainWin:   { hands: [{ cards: [9, 8], bet: 25, r: 'win' }], dealer: [9, 6, 9], net: 25, keys: ['win', 'dealerBustBig'] },
  };
  const out = {};
  for (const level of [2, 4]) for (const [name, c] of Object.entries(cases)){
    const r = await p.evaluate(([c, n, level]) => { let hit = 0, any = 0; __bj.S.settings.rules.talk = level;
      for (let i = 0; i < n; i++){
        __bj.reset(); const m = __bj.dealerMem(); m.streak = 0; m.quiet = 0; m.maxWin = 1e9; m.restarted = true;
        document.getElementById('dealerSayT').textContent = '';
        __bj.setR({ hands: c.hands.map(h => ({ ...h, ret: 0, cards: h.cards.map(x => ({ c: x })) })), dealer: c.dealer.map(x => ({ c: x })), phase: 'done', net: c.net });
        __bj.dealerAfterHand();
        const t = document.getElementById('dealerSayT').textContent;
        if (t) any++;
        if (t && c.keys.some(k => __bj.suits(t, k))) hit++;
      }
      return { remark: Math.round(100 * any / n) + '%', rightList: Math.round(100 * hit / n) + '%' };
    }, [c, 400, level]);
    out[name + (level === 4 ? 'EveryHand' : '')] = r;
  }
  out.errors = errs; console.log(JSON.stringify(out, null, 1));
  await b.close(); fs.unlinkSync(dir + '/lh-page.html');
  const pct = s => parseInt(s, 10);
  // an 'ordinary' hand may still bring small talk once in a thousand, so 1% is let through; plainWin has the dealer busting from a ten, unusual about 1 time in 8
  const ok = ['splitWin', 'splitLose', 'dblLose'].every(k => pct(out[k].rightList) >= 14 && pct(out[k].rightList) <= 45) && ['longBust', 'dealerLong'].every(k => pct(out[k].remark) <= 1) && pct(out.plainWin.remark) <= 20
    && Object.keys(cases).every(k => pct(out[k + 'EveryHand'].rightList) === 100) && !errs.length;
  process.exit(ok ? 0 : 1);
})();
