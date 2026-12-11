// Builds a test page from the current game (tools/game.html): the game in a plain page, with an optional hook put
// in just before the game starts (to reach its insides) and optional rule changes (e.g. no offers between hands).
// Added 2026-12-11 because several tests still read the game's old file name, or pages nothing built any more.
// Usage: require('./page')('xx-page.html', { hook: 'window.__bj = {...};', rules: { fence: false } }) returns its file:// address.
const fs = require('fs'), dir = __dirname;
module.exports = (name, { hook = '', rules = null, cover = false } = {}) => {
  const set = rules ? 'Object.assign(DEFAULT_RULES, ' + JSON.stringify(rules) + ');\n' : '';
  const game = fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', hook + '\n' + set + '/* ---------- boot ---------- */');
  fs.writeFileSync(dir + '/' + name, '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1' + (cover ? ',viewport-fit=cover' : '') + '"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' + game + '</body></html>');
  return 'file://' + dir + '/' + name;
};
