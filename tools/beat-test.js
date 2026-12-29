// Tapping Deal straight after a remark, when a shuffle is due, waits a beat so the remark can be read before the
// shuffle call replaces it (Mike, 2026-11-30). Checks the remark is still up a second after the tap and the shuffle
// call follows; and that with no shuffle due, the deal starts at once. Usage: node tools/beat-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, dealerSay, lines: k => DEALER_LINES[k], get busy(){ return busy; } };\n";
fs.writeFileSync(dir + '/bt2-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto('file://' + dir + '/bt2-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { talk: 2, dealerTalk: true, fence: false, stay: false, warn: false });
    S.talk = Object.assign(S.talk || {}, { restarted: true }); });
  const LINE = 'Bless your heart. You tried so nicely.';
  const text = () => p.textContent('#dealerSayT');
  // 1. a shuffle is due: the remark must still be up a second after tapping Deal
  await p.evaluate(line => { const S = __bj.S; S.shoe = Array(312).fill(1); S.pos = 300; S.shoeDecks = S.settings.decks; S.bet = 25; __bj.render(); __bj.dealerSay(line); }, LINE);
  await p.click('#actions .betrow button:first-child');
  await p.waitForTimeout(1000); const at1s = await text();
  await p.waitForTimeout(2500); const at3s = await text();
  const shuffleCall = await p.evaluate(t => __bj.lines('shuffle').flat().includes(t), at3s);
  await p.waitForFunction(() => !!__bj.S.round, null, { timeout: 15000 }).catch(() => {});
  for (let i = 0; i < 150; i++){ const l = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
    if (l.includes('Stand')) await p.click('#actions button:text-is("Stand")').catch(() => {});
    else if (l.some(x => x.startsWith('No '))) await p.click('#actions button:has-text("No ")').catch(() => {});
    else if (!(await p.evaluate(() => !!__bj.S.round))) break;
    await p.waitForTimeout(150); }
  await p.waitForFunction(() => !__bj.busy, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(800);
  // 2. no shuffle due: the deal starts straight away
  await p.evaluate(line => { const S = __bj.S; __bj.hideSheets(); S.pos = 10; S.bet = 25; __bj.render(); __bj.dealerSay(line); }, LINE);
  const t0 = Date.now(); await p.click('#actions .betrow button:first-child', { timeout: 5000 });
  await p.waitForFunction(() => !!__bj.S.round, null, { timeout: 5000 }).catch(() => {});
  const startedIn = Date.now() - t0;
  const out = { remarkAfter1s: at1s, after3s: at3s, shuffleCall, noShuffleStartedInMs: startedIn, errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/bt2-page.html');
  process.exit(at1s === LINE && shuffleCall && startedIn < 600 && !errs.length ? 0 : 1);
})();
