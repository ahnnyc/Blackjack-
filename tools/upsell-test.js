// The dealer sells nothing once you have the players club card, at any level: situations took the place of every offer (Mike, 2027-01-01).
// Before the card he still mentions the card itself, and nothing else. Usage: node tools/upsell-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "CARD_HOLD.on = true; window.__bj = { get S(){ return S; }, dealerUpsell, hideSheets, lines: () => DEALER_UPSELL };\n";
fs.writeFileSync(dir + '/up-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/up-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  const out = await p.evaluate(() => {
    const S = __bj.S; __bj.hideSheets(); S.settings.rules.fence = true;
    const said = n => { const set = new Set(); for (let i = 0; i < n; i++) set.add(__bj.dealerUpsell()); return [...set]; };
    const guppy = said(200);
    const shades = __bj.lines()[0].filter(([id]) => id === 'club').map(x => x[1]);   // the players club card, earned by play (2026-12-11)
    S.clubCard = { t: Date.now(), fp: 0 };   // earned
    const afterOwning = said(200);
    S.settings.rules.fence = false; const offersOff = said(20);
    S.settings.rules.fence = true; S.presHigh = 0; const sold = [0, 1000, 5000, 10000, 25000, 250000, 6000000].flatMap(v => { S.playPres = v; return said(100); }).filter(Boolean);
    return { guppyHeard: guppy.length, guppyLines: __bj.lines()[0].length, shadesBefore: shades.some(t => guppy.includes(t)),
      shadesAfterOwning: shades.some(t => afterOwning.includes(t)), offersOff, onlyTheCard: guppy.every(t => !t || shades.includes(t)), sold };
  });
  out.errors = errs; console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/up-page.html');
  process.exit(out.shadesBefore && !out.shadesAfterOwning && out.offersOff.length === 1 && out.offersOff[0] === '' && out.onlyTheCard && !out.sold.length && !errs.length ? 0 : 1);
})();
