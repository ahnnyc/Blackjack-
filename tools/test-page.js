// Builds a fresh test copy of the game (tools/game.html) so a test never depends on a page another test left behind.
// testPage(name, hook, edit): writes tools/<name> from game.html, with `hook` (script text) placed just before the
// game boots, so a test can reach inside (for example "window.__bj = { get S(){ return S; } };\n"), and `edit`
// (optional) applied to the game's text first. Returns the page's file:// address.
const fs = require('fs'), path = require('path');
module.exports = function testPage(name, hook = '', edit = s => s){
  const file = path.join(__dirname, name);
  const game = edit(fs.readFileSync(path.join(__dirname, 'game.html'), 'utf8'));
  if (hook && !game.includes('/* ---------- boot ---------- */')) throw new Error('test-page: the boot marker is gone from game.html');
  fs.writeFileSync(file, '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">'
    + '<style>[hidden]{display:none!important}body{margin:0}</style></head><body>'
    + game.replace('/* ---------- boot ---------- */', hook + '/* ---------- boot ---------- */') + '</body></html>');
  return 'file://' + file;
};
