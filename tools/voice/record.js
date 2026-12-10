// Records dealer lines with ElevenLabs (voice: Bill). Key from the ELEVENLABS_API_KEY environment variable.
// Usage: node record.js <lines.json> <outDir> [spoken.json] [limit]
// lines.json: [{id, text}] ; spoken.json (optional): {id: "text to say instead"} for lines with fill-ins.
// Lines with fill-ins and no spoken version are skipped. Existing files are skipped, so it can be re-run.
const fs = require('fs'), path = require('path');
const [, , linesPath, outDir, spokenPath, limitArg] = process.argv;
const KEY = process.env.ELEVENLABS_API_KEY; if (!KEY) throw new Error('no key');
const VOICE = 'pqHfZKP75CvOlQylNhV4', MODEL = 'eleven_v4_turbo', FORMAT = 'mp3_24000_48';
const lines = JSON.parse(fs.readFileSync(linesPath, 'utf8'));
const spoken = spokenPath && spokenPath !== '-' && fs.existsSync(spokenPath) ? JSON.parse(fs.readFileSync(spokenPath, 'utf8')) : {};
fs.mkdirSync(outDir, { recursive: true });
const sayOf = l => spoken[l.id] || (/\{\w+\}/.test(l.text) ? null : l.text);
let todo = lines.filter(l => sayOf(l) && !fs.existsSync(path.join(outDir, l.id + '.mp3')));
if (limitArg) todo = todo.slice(0, +limitArg);
console.log('to record:', todo.length, 'chars:', todo.reduce((a, l) => a + sayOf(l).length, 0));
let done = 0, failed = [];
async function one(l){
  const text = sayOf(l);
  for (let tries = 1; tries <= 4; tries++){
    try {
      const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=${FORMAT}`, {
        method: 'POST', headers: { 'xi-api-key': KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ text, model_id: MODEL, voice_settings: { stability: 0.5, similarity_boost: 0.75 } }) });
      if (r.status === 429 || r.status >= 500){ await new Promise(s => setTimeout(s, 2000 * tries)); continue; }
      if (!r.ok){ const body = await r.text(); throw new Error(r.status + ' ' + body.slice(0, 200)); }
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 2000) throw new Error('tiny file ' + buf.length);
      fs.writeFileSync(path.join(outDir, l.id + '.mp3'), buf);
      done++; if (done % 100 === 0) console.log('done', done, new Date().toISOString());
      return;
    } catch (e){ if (tries === 4 || /^4\d\d /.test(e.message)){ failed.push([l.id, e.message]); if (/quota|credit|40[123] /.test(e.message)) stop = true; return; } }
  }
  failed.push([l.id, 'gave up']);
}
let stop = false;
(async () => {
  let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (i < todo.length && !stop) await one(todo[i++]); }));
  console.log('finished: recorded', done, 'failed', failed.length);
  if (failed.length) console.log(JSON.stringify(failed.slice(0, 20)));
  if (stop) console.log('STOPPED on an account error');
})();
