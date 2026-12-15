// Builds a test page from the current game (tools/game.html): the game in a plain page, with an optional hook put
// in just before the game starts (to reach its insides) and optional rule changes (e.g. no offers between hands).
// Added 2026-12-11 because several tests still read the game's old file name, or pages nothing built any more.
// Usage: require('./page')('xx-page.html', { hook: 'window.__bj = {...};', rules: { fence: false }, autoClose: true }) returns its file:// address.
const fs = require('fs'), dir = __dirname;
// autoClose: answers any message between hands (meal, bill, offer, welcome back) with its last button, for tests that
// drive hands and aren't about those messages. "A new table is open" ends with See tables, which opens the tables list
// over the chips and left the test unable to bet (steady-test stuck this way now and then, depending on the cards,
// 2026-12-11), so that one is answered Not now.
const AUTO = "setInterval(() => { const s = document.getElementById('fenceSheet'); if (!s || s.hidden) return; const bs = [...s.querySelectorAll('#fenceBtns button')].filter(b => b.textContent !== 'See tables'); const x = bs[bs.length - 1]; if (x && !x.disabled) x.click(); }, 250);\n";
// Since 2026-12-15 every message after a hand waits for the result's moment and the sweep of the cards (Mike: "the cards go off
// the table, then display the message"), about 2 to 3 seconds. Tests not about that get it at once (realClear: true keeps the
// real pause; tools/msg-clear-test.js and tools/offer-clear-test.js use it).
const QUICK = "clearForOffer = function(then){ busy = true; setTimeout(() => { dealerHush(); if (R && R.phase === 'done') sweptForMsg = true; clearTableIfDone(); busy = false; render(); if (S.round || S.dead) return pumpSheets(0); then(); }, 0); };\n";
module.exports = (name, { hook = '', rules = null, cover = false, autoClose = false, realClear = false } = {}) => {
  // warn:false switches off every kind of advice (the game keeps one switch per kind and always sets warn itself)
  if (rules && rules.warn === false) rules = { ...rules, warnHit: false, warnStand: false, warnDouble: false, warnSplit: false, warnSurrender: false, warnTake: false, warnEm: false, warnNo: false };
  const set = (rules ? 'Object.assign(DEFAULT_RULES, ' + JSON.stringify(rules) + ');\n' : '') + (autoClose ? AUTO : '') + (realClear ? '' : QUICK);
  const game = fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', hook + '\n' + set + '/* ---------- boot ---------- */');
  fs.writeFileSync(dir + '/' + name, '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1' + (cover ? ',viewport-fit=cover' : '') + '"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' + game + '</body></html>');
  return 'file://' + dir + '/' + name;
};
module.exports.QUICK = QUICK;
