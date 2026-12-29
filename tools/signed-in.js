// For tests about the leaderboard, not about signing in: a player's code there counts as signed in, as if they'd typed the emailed code.
// account-test.js checks signing in itself. Pages under test also need ACCT_OFF, so joining asks for a name straight away.
const { createHash } = require('crypto'), print = t => createHash('sha256').update(t).digest('hex');
exports.signedIn = (worker, sql) => ({ async fetch(req, env){
  if (req.method !== 'POST') return worker.fetch(req, env);
  const t = await req.text(); let b = null; try { b = JSON.parse(t); } catch (e) {}
  if (b && b.do === 'save' && !b.s && typeof b.id === 'string' && /^[a-f0-9]{32}$/.test(b.id)){
    b.s = print('key ' + b.id); const mail = b.id + '@test.example';
    sql.prepare('INSERT OR IGNORE INTO accounts (email, board, joined) VALUES (?, ?, 1)').run(mail, b.id); sql.prepare('INSERT OR IGNORE INTO sessions (hash, email, at) VALUES (?, ?, 1)').run(print(b.s), mail);
    return worker.fetch(new Request(req.url, { method:'POST', body: JSON.stringify(b) }), env);
  }
  return worker.fetch(new Request(req.url, { method:'POST', body: t }), env);
} });
exports.accountOff = html => { const a = 'const ACCT_ON = /^https?:/.test(LB_URL)'; if (!html.includes(a)) throw new Error('ACCT_ON not found'); return html.replace(a, 'const ACCT_ON = false'); };
