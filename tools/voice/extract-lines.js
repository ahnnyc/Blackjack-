// Pulls every line the Vegas Whale dealer can say out of tools/game.html.
// Usage: node extract-lines.js <path to tools/game.html> <out.json>
// Each entry: { id, text, deck } where id = fnv1a(text) (8 hex), text = the line as written in the game
// (fill-ins like {bet} still in it), deck = true for the 1-deck wording variant made by the game's noShoe().
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
function grab(name){
  const i = src.indexOf('const ' + name + ' =');
  if (i < 0) throw new Error('missing ' + name);
  let j = src.indexOf('=', i) + 1;
  while (/\s/.test(src[j])) j++;
  const open = src[j], close = open === '{' ? '}' : ']';
  let d = 0, k = j, q = null;
  for (; k < src.length; k++){
    const c = src[k];
    if (q){ if (c === '\\'){ k++; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`'){ q = c; continue; }
    if (c === '/' && src[k + 1] === '/'){ k = src.indexOf('\n', k); continue; }
    if (c === '{' || c === '[') d++;
    else if (c === '}' || c === ']'){ d--; if (d === 0) break; }
  }
  return eval('(' + src.slice(j, k + 1) + ')');
}
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
// same as the game's noShoe(), for a 1-deck table
const noShoe = t => t.replace(/\bof shoe left/g, 'of cards left').replace(/\bshoes pay\b/g, 'decks pay').replace(/\bShoe\b/g, 'Deck').replace(/\bshoe\b/g, 'deck');
const L = grab('DEALER_LINES'), U = grab('DEALER_UPSELL');
const texts = new Set();
for (const key of Object.keys(L)) for (const rank of L[key]) for (const t of rank) texts.add(t);
for (const rank of U) for (const [, t] of rank) texts.add(t);
const out = [], ids = new Map();
const add = (text, deck) => {
  const id = fnv(text);
  if (ids.has(id) && ids.get(id) !== text) throw new Error('hash clash: ' + text + ' / ' + ids.get(id));
  if (ids.has(id)) return; ids.set(id, text); out.push({ id, text, deck });
};
for (const t of texts){ add(t, false); const d = noShoe(t); if (d !== t) add(d, true); }
fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
const fill = out.filter(x => /\{\w+\}/.test(x.text));
console.log(JSON.stringify({ lines: out.length, deckVariants: out.filter(x => x.deck).length, withFillIns: fill.length,
  chars: out.reduce((a, x) => a + x.text.length, 0), fillChars: fill.reduce((a, x) => a + x.text.length, 0), keys: Object.keys(L).length }));
