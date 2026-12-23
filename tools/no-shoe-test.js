// A single deck has no shoe (Mike, 2026-12-07: "Don't say shoe with single deck"). Runs every dealer line through the
// game's own noShoe() as if at a 1-deck table and fails naming any that still says "shoe" (footwear "shoes" is fine),
// and checks the lines are left alone at a 6-deck table. Usage: node tools/no-shoe-test.js [--show]
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/game.html', 'utf8');
const grab = (start, end) => { const a = src.indexOf(start); return src.slice(a, src.indexOf(end, a) + end.length); };
const code = grab('const DEALER_LINES = {', "f.split(' '); });\n") + '\n' + grab('const noShoe = ', ";\n") + '\n({ DEALER_LINES, noShoe })';
const S = { settings: { decks: 1 } };
const { DEALER_LINES, noShoe } = new Function('S', 'return eval(' + JSON.stringify(code) + ')')(S);
const all = []; for (const [k, ranks] of Object.entries(DEALER_LINES)) ranks.forEach((r, i) => r.forEach(t => all.push([k + ' ' + i, t])));
const fails = [], changed = [];
for (const [where, t] of all){ const o = noShoe(t); if (/\bshoe\b/i.test(o)) fails.push(where + ': ' + o); if (o !== t) changed.push(o); }
S.settings.decks = 6; const kept = all.every(([, t]) => noShoe(t) === t);
if (process.argv.includes('--show')) console.log([...new Set(changed)].join('\n'));
console.log(JSON.stringify({ lines: all.length, changedAtOneDeck: changed.length, sixDeckUntouched: kept, stillShoe: fails }, null, 1));
if (fails.length || !kept || !changed.length){ console.log('FAIL'); process.exit(1); }
