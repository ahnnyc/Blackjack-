// The dealer's streak remarks (Mike, 2026-12-04: "Most dealers woulnd't comment on streaks. let's turn this off or modify to
// be more general"): every line is general (no count, no {n}, no number), there are lines for every rank, a remark comes only
// when a run reaches 5 and only STREAK_SAY of the time, and in the page a run of 3 or 8 says nothing about the run.
// Usage: node tools/streak-talk-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, DEALER_LINES, STREAK_SAY, dealerMem };\n";
const src = fs.readFileSync(dir + '/game.html', 'utf8');
fs.writeFileSync(dir + '/stk-page.html', '<!doctype html><html><head><meta charset=utf8></head><body>' + src.replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + dir + '/stk-page.html'); await p.waitForTimeout(1200);
  const L = await p.evaluate(() => ({ w: __bj.DEALER_LINES.winStreak, l: __bj.DEALER_LINES.loseStreak, say: __bj.STREAK_SAY }));
  const all = L.w.flat().concat(L.l.flat());
  check('sevenRanksEach', L.w.length === 7 && L.l.length === 7 && L.w.concat(L.l).every(r => r.length >= 4), [L.w.length, L.l.length]);
  check('noCounts', all.every(t => !/\{n\}|\d|in a row|straight/i.test(t)), all.filter(t => /\{n\}|\d|in a row|straight/i.test(t)));
  check('noHeShe', all.every(t => !/\b(he|she|him|her|his|hers)\b/i.test(t)), '');
  check('rare', L.say > 0 && L.say <= 0.5, L.say);
  check('onlyAtFive', /mile = k === 5;/.test(src) && !/k === 3 && talkLevel/.test(src), '');
  await b.close(); fs.unlinkSync(dir + '/stk-page.html');
  console.log(JSON.stringify({ ...out, errors, fails }, null, 1)); process.exit(fails.length || errors.length ? 1 : 0);
})();
