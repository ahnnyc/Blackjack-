// The dealer repeats less (Mike, 2026-12-10: "it feels like I'm seeing the same dealer comments"). The moments that come up
// most (a big win or loss, the dealer busting, a strong card busting, a big bet called to the pit, insurance, change) have at
// least 10 lines at every rank; a run of them says each line once before any comes back; and a bust from an ace shows only
// lines that fit an ace, in the same no-repeat order. Usage: node tools/dealer-variety-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, DEALER_LINES, dealerPick };\n";
fs.writeFileSync(dir + '/dv-page.html', '<!doctype html><html><head><meta charset=utf8></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
const OFTEN = ['bigWin', 'bigLose', 'dealerBust', 'dealerBustBig', 'colorPlay', 'checksPlay', 'insOpen', 'change', 'win', 'lose', 'bust', 'push', 'bj', 'betUp', 'betDown', 'vegas'];
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('file://' + dir + '/dv-page.html'); await p.waitForTimeout(1500);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  const short = await p.evaluate(OFTEN => OFTEN.flatMap(k => __bj.DEALER_LINES[k].map((r, i) => r.length < 10 ? k + ' ' + i + ': ' + r.length : null)).filter(Boolean), OFTEN);
  check('tenOrMoreLines', short.length === 0, short);
  // at each rank, as many big wins in a row as there are lines: every one different
  const runs = await p.evaluate(() => { const S = __bj.S, bad = [];
    for (let r = 0; r < 7; r++){ S.presHigh = 0, S.playPres = [0, 1000, 5000, 10000, 25000, 250000, 5000000][r]; S.level = r; S.talk = { streak: 0, quiet: 0, minRun: 0 };
      for (const k of ['bigWin', 'bigLose', 'dealerBust']){ const n = __bj.DEALER_LINES[k][Math.min(r, __bj.DEALER_LINES[k].length - 1)].length, said = new Set();
        for (let i = 0; i < n; i++) said.add(__bj.dealerPick(k)); if (said.size !== n) bad.push(k + ' at rank ' + r + ': ' + said.size + ' of ' + n); } }
    return bad; });
  check('eachLineOnceFirst', runs.length === 0, runs);
  // a bust with an ace up: never a line about a ten, and no repeat until every line that fits has been said
  const ace = await p.evaluate(() => { const S = __bj.S, bad = [];
    for (let r = 0; r < 7; r++){ S.presHigh = 0, S.playPres = [0, 1000, 5000, 10000, 25000, 250000, 5000000][r]; S.level = r; S.talk = { streak: 0, quiet: 0, minRun: 0 };
      const fit = __bj.DEALER_LINES.dealerBustBig[r].filter(t => !/\bten\b/i.test(t)).length, said = [];
      for (let i = 0; i < fit; i++) said.push(__bj.dealerPick('dealerBustBig', { up: 'ace' }));
      if (said.some(t => /\bten\b/i.test(t))) bad.push('rank ' + r + ' named a ten');
      if (new Set(said).size !== fit) bad.push('rank ' + r + ': ' + new Set(said).size + ' different of ' + fit); }
    return bad; });
  check('aceBustNoRepeat', ace.length === 0, ace);
  await b.close(); fs.unlinkSync(dir + '/dv-page.html');
  console.log(JSON.stringify({ ...out, errors, fails }, null, 1)); process.exit(fails.length || errors.length ? 1 : 0);
})();
