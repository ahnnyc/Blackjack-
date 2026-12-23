// Every dealer remark is one sentence (Mike, 2026-12-04: "write all the dealer comments so that they're only one
// sentence long ... keep the joke and or combine the sentences ... shorter is better").
// Reads DEALER_LINES (with DEALER_CARD_LINES joined on) and DEALER_UPSELL from tools/game.html and fails naming any remark with a sentence break in it
// (a . ! or ? followed by more words). Usage: node tools/one-sentence-test.js
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/game.html', 'utf8');
const grab = (start, end) => { const a = src.indexOf(start); return src.slice(a, src.indexOf(end, a) + end.length); };
const code = grab('const DEALER_LINES = {', "f.split(' '); });\n") + '\n' + grab('const DEALER_UPSELL = [', '\n];') + '\n({ DEALER_LINES, DEALER_UPSELL })';
const { DEALER_LINES, DEALER_UPSELL } = new Function('return eval(' + JSON.stringify(code) + ')')();
const said = [];
for (const [k, ranks] of Object.entries(DEALER_LINES)) ranks.forEach((r, i) => r.forEach(t => said.push([k + ' ' + i, t])));
DEALER_UPSELL.forEach((r, i) => r.forEach(([, t]) => said.push(['upsell ' + i, t])));
const bad = said.filter(([, t]) => /[.!?…][’”"]?\s+\S/.test(t) || !/[.!?][’”"]?$/.test(t));
console.log(JSON.stringify({ remarks: said.length, moreThanOne: bad.length, examples: bad.slice(0, 10) }));
process.exit(bad.length ? 1 : 0);
