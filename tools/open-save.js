// The game's save is scrambled (2026-12-26), so a test that reads it from the phone's storage needs the game's own way of
// opening it. READ is page code: `await p.evaluate(require('./open-save').READ)` gives the saved game, or null.
const src = require('fs').readFileSync(__dirname + '/game.html', 'utf8');
const a = src.indexOf('const SEAL_TAG'), b = src.indexOf('let fromPlain', a);
module.exports.READ = '(() => { const raw = localStorage.getItem("cg.state.v3"); ' + src.slice(a, b) + '\n return raw ? unseal(raw) : null; })()';
