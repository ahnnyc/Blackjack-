// Builds a test page from the current game (tools/game.html): the game in a plain page, with an optional hook put
// in just before the game starts (to reach its insides) and optional rule changes (e.g. no offers between hands).
// Added 2026-12-11 because several tests still read the game's old file name, or pages nothing built any more.
// Usage: require('./page')('xx-page.html', { hook: 'window.__bj = {...};', rules: { fence: false }, autoClose: true }) returns its file:// address.
const fs = require('fs'), dir = __dirname;
// autoClose: answers any message between hands (meal, bill, offer, welcome back) with its last button, for tests that
// drive hands and aren't about those messages. "A new table is open" ends with See tables, which opens the tables list
// over the chips and left the test unable to bet (steady-test stuck this way now and then, depending on the cards,
// 2026-12-11), so that one is answered Not now.
const AUTO = "setInterval(() => { const s = document.getElementById('fenceSheet'); if (!s || s.hidden) return; const bs = [...s.querySelectorAll('#fenceBtns button')].filter(b => b.textContent !== 'See tables'); const x = bs.find(b => b.classList.contains('take')) || bs[bs.length - 1];   /* an offer's Take it / Buy sits on the left since 2026-12-21 */ if (x && !x.disabled) x.click(); }, 250);\n";
module.exports = (name, { hook = '', rules = null, cover = false, autoClose = false } = {}) => {
  // warn:false switches off every kind of advice (the game keeps one switch per kind and always sets warn itself)
  if (rules && rules.warn === false) rules = { ...rules, warnHit: false, warnStand: false, warnDouble: false, warnSplit: false, warnSurrender: false, warnTake: false, warnEm: false, warnNo: false };
  const set = (rules ? 'Object.assign(DEFAULT_RULES, ' + JSON.stringify(rules) + ');\n' : '') + (autoClose ? AUTO : '');
  const game = fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', hook + '\n' + set + '/* ---------- boot ---------- */');
  fs.writeFileSync(dir + '/' + name, '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1' + (cover ? ',viewport-fit=cover' : '') + '"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' + game + '</body></html>');
  return 'file://' + dir + '/' + name;
};

// Waits until a purchase has finished playing out (2026-12-19: no betting from the dealer's remark until the "+N% toward"
// box has gone; the Deal or Rebet row is hidden meanwhile). For tests that drive hands where an offer may get bought.
// It first waits out any offer on screen (autoClose may be about to buy it), then the purchase itself.
module.exports.waitBuy = async p => { await p.waitForTimeout(350);
  await p.waitForFunction(() => { const f = document.getElementById('fenceSheet'); return (!f || f.hidden) && document.getElementById('reveal').hidden && !document.querySelector('#actions .betrow[style*="hidden"]'); }, null, { timeout: 30000 }).catch(() => {}); };

// For a test page's hook: is this text one of that moment's remarks? Either a longer line of its own (blanks filled in) or one of
// the very short ones the moment may use (2026-12-23, when the short ones got lists of their own). suits(text, moment)
// No dollar sign may follow a quote or stand before one in here: it goes in through String.replace.
module.exports.SUITS = String.raw`suits: (t, k) => { const pool = TALK_BASIC[k], all = [...DEALER_LINES[k].flat(), ...(pool ? DEALER_LINES[pool][0] : []), ...(pool === 'simpleWon' ? DEALER_LINES.simpleRight[0] : [])];
  const safe = x => noShoe(x).replace(/[^\w\s]/g, c => '\\' + c);
  return !!t && all.some(l => { const m = t.match(new RegExp('^' + l.split(/\{\w+\}/).map(safe).join('.+'), 'i')); return !!m && m[0] === t; }); }`;
