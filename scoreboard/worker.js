// The online home of the leaderboard (Mike, 2026-12-27). A Cloudflare Worker with one D1 database, bound as DB (schema.sql).
// One address, POST only, the body is JSON sent as plain text (so a phone needs no extra permission request first):
//   { do:'look', id? }                  the board
//   { do:'save', id, name?, p, m, r, at }  join (with a name), or bring a player's score up to date
//   { do:'leave', id }                  take a player off, everything about them deleted
// The weekly race (Mike, 2026-12-29): look and save may carry wk:{ w, r, lr?, p? }: which week, the level they started it at, the
// level they started last week at, and (save only) what they've earned this week. The answer then also has week: this week's race
// at that level, and was: how last week's ended.
// Accounts (Mike, 2026-12-29): one email, one player, the same game on every device. A six-digit code by email signs a device in; from
// then on it sends s, its own long random key. EMAIL is Cloudflare's mail sender, LIMIT its rate limiter.
//   { do:'code', email }                    email a code
//   { do:'enter', email, code, board? }     sign in; board is this device's own place on the leaderboard, joined to the account's
//   { do:'ver', s } / { do:'load', s }      which version of the game the account holds / the game itself
//   { do:'put', s, base, push, sealed, meta, from, rounds, swap? }   a newer game. Taken only from the version it was played on from
//        (base), so an older copy on another device never puts back what was lost since. swap: use this device's game instead, once.
//   { do:'out', s } / { do:'erase', s }     sign this device out / delete the account and everything in it
// id is a long random code made on the player's phone. It is what proves a row is theirs, so it is never sent to anyone else.
const TOP = 100, MAX_PLAYERS = 5000;
const HEAD = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEAD });
const goodId = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const weekOf = t => Math.floor(((t - 5 * 36e5) / 864e5 - 4) / 7);   // the same as in the game: a new week as Monday starts, Eastern
const goodWeek = (k, now) => k && typeof k === 'object' && Number.isInteger(k.w) && Math.abs(k.w - weekOf(now)) <= 1 && Number.isInteger(k.r) && num(k.r, 0, 9);
const cleanName = t => typeof t !== 'string' ? '' : [...t.normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();

const goodEmail = t => t.length <= 254 && /^[^\s@<>"(),;:\\[\]]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(t);
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');
const print = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');
const MIN = 6e4, HOUR = 36e5, CODE_LIFE = 10 * MIN, CODE_TRIES = 5, CODES_HOUR = 5, MAILS_DAY = 300, MAX_ACCOUNTS = 20000, PART = 1500000;
const WHO = ['code', 'enter', 'ver', 'load', 'put', 'out', 'erase'];

const whose = async (db, s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s) ? db.prepare('SELECT accounts.email AS email, board, swapped FROM sessions JOIN accounts ON accounts.email = sessions.email WHERE hash = ?').bind(await print(s)).first() : null;

async function sendCode(env, email, now){
  const db = env.DB, old = await db.prepare('SELECT sent, n, since FROM codes WHERE email = ?').bind(email).first();
  if (old && now - old.sent < 30000) return reply({ error: 'slow down' }, 429);
  const fresh = !old || now - old.since > HOUR; if (!fresh && old.n >= CODES_HOUR) return reply({ error: 'slow down' }, 429);
  const day = Math.floor(now / 864e5);
  const count = await db.prepare('INSERT INTO mails (day, n) VALUES (?1, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1 RETURNING n').bind(day).first();
  if (count.n > MAILS_DAY) return reply({ error: 'busy' }, 503);
  let c; do c = crypto.getRandomValues(new Uint32Array(1))[0]; while (c >= 4294000000); const code = String(c % 1000000).padStart(6, '0');
  await db.prepare('INSERT INTO codes (email, hash, exp, tries, sent, n, since) VALUES (?1, ?2, ?3, 0, ?4, 1, ?4) ON CONFLICT (email) DO UPDATE SET hash = ?2, exp = ?3, tries = 0, sent = ?4, n = ?5, since = ?6')
    .bind(email, await print(email + ' ' + code), now + CODE_LIFE, now, fresh ? 1 : old.n + 1, fresh ? now : old.since).run();
  try {
    await env.EMAIL.send({ to: email, from: { email: 'code@playvegaswhale.com', name: 'Vegas Whale' }, subject: code + ' is your Vegas Whale code',
      text: 'Your Vegas Whale code is ' + code + '.\n\nType it in the game to sign in. It works for 10 minutes.\n\nIf you didn\u2019t ask for it, ignore this email.',
      html: '<div style="font-family:Arial,sans-serif;font-size:18px;line-height:1.5;color:#1c1c1c"><p>Your Vegas Whale code is</p><p style="font-size:36px;font-weight:700;letter-spacing:6px;margin:8px 0">' + code + '</p><p>Type it in the game to sign in. It works for 10 minutes.</p><p style="color:#555;font-size:16px">If you didn\u2019t ask for it, ignore this email.</p></div>' });
  } catch (e) { return reply({ error: 'mail' }, 502); }
  if (Math.random() < .05) await db.batch([db.prepare('DELETE FROM codes WHERE since < ?').bind(now - 2 * HOUR), db.prepare('DELETE FROM mails WHERE day < ?').bind(day - 7)]);
  return reply({ ok: true });
}
async function enter(db, email, b, now){
  // each try is counted before it's checked, so many at once can't get extra guesses
  const c = await db.prepare('UPDATE codes SET tries = tries + 1 WHERE email = ?1 AND exp > ?2 AND tries < ?3 RETURNING hash').bind(email, now, CODE_TRIES).first();
  if (!c) return reply({ error: 'old code' }, 400);
  if (typeof b.code !== 'string' || c.hash !== await print(email + ' ' + b.code)) return reply({ error: 'wrong code' }, 400);
  if (!(await db.prepare('DELETE FROM codes WHERE email = ?1 AND hash = ?2 RETURNING email').bind(email, c.hash).first())) return reply({ error: 'old code' }, 400);   // a code works once
  let a = await db.prepare('SELECT board FROM accounts WHERE email = ?').bind(email).first();
  const mine = goodId(b.board) ? b.board : null, taken = mine && await db.prepare('SELECT 1 AS x FROM accounts WHERE board = ? AND email <> ?').bind(mine, email).first();
  if (!a){
    if ((await db.prepare('SELECT COUNT(*) AS c FROM accounts').first()).c >= MAX_ACCOUNTS) return reply({ error: 'full' }, 503);
    a = { board: mine && !taken ? mine : hex(16) };
    await db.prepare('INSERT INTO accounts (email, board, joined) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING').bind(email, a.board, now).run();
    a = await db.prepare('SELECT board FROM accounts WHERE email = ?').bind(email).first();
  } else if (mine && !taken && mine !== a.board){   // this device had its own place on the board: one player, one place, the better score
    const [here, there] = [await db.prepare('SELECT * FROM players WHERE id = ?').bind(mine).first(), await db.prepare('SELECT * FROM players WHERE id = ?').bind(a.board).first()];
    if (here && !there) await db.prepare('UPDATE players SET id = ?2 WHERE id = ?1').bind(mine, a.board).run();
    else if (here){
      if (here.p > there.p) await db.prepare('UPDATE players SET p = ?2, m = ?3, r = ?4, at = MAX(at, ?5) WHERE id = ?1').bind(a.board, here.p, here.m, here.r, here.at).run();
      await db.prepare('DELETE FROM players WHERE id = ?').bind(mine).run();
    }
    await db.batch([db.prepare('UPDATE OR IGNORE weeks SET id = ?2 WHERE id = ?1').bind(mine, a.board), db.prepare('DELETE FROM weeks WHERE id = ?').bind(mine)]);
  }
  const s = hex(32); await db.prepare('INSERT INTO sessions (hash, email, at) VALUES (?, ?, ?)').bind(await print(s), email, now).run();
  const [g, p, w] = [await db.prepare('SELECT ver, n, meta FROM games WHERE email = ?').bind(email).first(), await db.prepare('SELECT name FROM players WHERE id = ?').bind(a.board).first(), await db.prepare('SELECT swapped FROM accounts WHERE email = ?').bind(email).first()];
  return reply({ s, board: a.board, name: p ? p.name : '', swapped: !!w.swapped, game: g ? { ver: g.ver, n: g.n, meta: JSON.parse(g.meta) } : null });
}
async function put(db, a, b, now){
  if (!num(b.base, 0, 1e12) || typeof b.push !== 'string' || !/^[a-f0-9]{16}$/.test(b.push) || typeof b.sealed !== 'string' || b.sealed.length > 900000 || !Number.isInteger(b.from) || b.from < 0 || !Array.isArray(b.rounds) || !b.meta || typeof b.meta !== 'object') return reply({ error: 'bad request' }, 400);
  const meta = JSON.stringify(b.meta); if (meta.length > 400) return reply({ error: 'bad request' }, 400);
  const g = await db.prepare('SELECT ver, n, push FROM games WHERE email = ?').bind(a.email).first(), n = b.from + b.rounds.length;
  if (g && g.push === b.push) return reply({ ver: g.ver, n: g.n });   // it did arrive; only the answer was lost
  if (b.swap ? a.swapped || !g || b.from !== 0 || g.ver !== b.base : g ? g.ver !== b.base || g.n !== b.from : b.base !== 0 || b.from !== 0) return reply({ error: 'newer', ver: g ? g.ver : 0, n: g ? g.n : 0, push: g ? g.push : '' }, 409);
  const ours = ' WHERE EXISTS (SELECT 1 FROM games WHERE email = ?1 AND push = ?2)', all = [];
  all.push(g ? db.prepare('UPDATE games SET ver = ver + 1, push = ?2, sealed = ?3, n = ?4, meta = ?5, at = ?6 WHERE email = ?1 AND ver = ?7').bind(a.email, b.push, b.sealed, n, meta, now, b.base)
    : db.prepare('INSERT INTO games (email, ver, push, sealed, n, meta, at) VALUES (?1, 1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (email) DO NOTHING').bind(a.email, b.push, b.sealed, n, meta, now));
  if (b.swap) all.push(db.prepare('DELETE FROM hands WHERE email = ?1 AND EXISTS (SELECT 1 FROM games WHERE email = ?1 AND push = ?2)').bind(a.email, b.push), db.prepare('UPDATE accounts SET swapped = 1 WHERE email = ?1 AND EXISTS (SELECT 1 FROM games WHERE email = ?1 AND push = ?2)').bind(a.email, b.push));
  if (b.rounds.length) all.push(db.prepare('INSERT INTO hands (email, f, t) SELECT ?1, ?3, ?4' + ours + ' ON CONFLICT (email, f) DO NOTHING').bind(a.email, b.push, b.from, JSON.stringify(b.rounds)));
  await db.batch(all);   // all of it or none
  const after = await db.prepare('SELECT ver, n, push FROM games WHERE email = ?').bind(a.email).first();
  return after.push === b.push ? reply({ ver: after.ver, n: after.n }) : reply({ error: 'newer', ver: after.ver, n: after.n, push: after.push }, 409);
}
async function account(env, req, b, now){
  const db = env.DB;
  if (b.do === 'code' || b.do === 'enter'){
    const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''; if (!goodEmail(email)) return reply({ error: 'email' }, 400);
    if (env.LIMIT && !(await env.LIMIT.limit({ key: b.do + ' ' + (req.headers.get('cf-connecting-ip') || 'none') })).success) return reply({ error: 'slow down' }, 429);
    return b.do === 'code' ? sendCode(env, email, now) : enter(db, email, b, now);
  }
  const a = await whose(db, b.s); if (!a) return reply({ error: 'signed out' }, 401);
  if (b.do === 'put') return put(db, a, b, now);
  if (b.do === 'out'){ await db.prepare('DELETE FROM sessions WHERE hash = ?').bind(await print(b.s)).run(); return reply({ ok: true }); }
  if (b.do === 'erase'){
    await db.batch(['games', 'hands', 'codes', 'sessions', 'accounts'].map(t => db.prepare('DELETE FROM ' + t + ' WHERE email = ?').bind(a.email)).concat(['weeks', 'players'].map(t => db.prepare('DELETE FROM ' + t + ' WHERE id = ?').bind(a.board))));
    return reply({ ok: true });
  }
  const g = await db.prepare('SELECT ver, n, push, sealed FROM games WHERE email = ?').bind(a.email).first();
  if (b.do === 'ver') return reply({ ver: g ? g.ver : 0, n: g ? g.n : 0, push: g ? g.push : '' });
  if (!g) return reply({ ver: 0, n: 0 });
  const rows = (await db.prepare('SELECT t FROM hands WHERE email = ? AND f < ? ORDER BY f').bind(a.email, g.n).all()).results;
  return reply({ ver: g.ver, n: g.n, sealed: g.sealed, rounds: rows.flatMap(x => JSON.parse(x.t)) });
}

async function board(db, id){
  const top = (await db.prepare('SELECT id, name, p, m, r, at FROM players ORDER BY p DESC, m DESC, joined, id LIMIT ?').bind(TOP).all()).results;
  const rows = top.map((x, i) => ({ n: i + 1, name: x.name, p: x.p, m: x.m, r: x.r, at: x.at, you: x.id === id }));
  if (id && !rows.some(x => x.you)){   // below the top 100: your own row still shows, with your real place
    const x = await db.prepare('SELECT id, name, p, m, r, at, joined FROM players WHERE id = ?').bind(id).first();
    if (x){
      const above = await db.prepare('SELECT COUNT(*) AS c FROM players WHERE p > ?1 OR (p = ?1 AND (m > ?2 OR (m = ?2 AND (joined < ?3 OR (joined = ?3 AND id < ?4)))))').bind(x.p, x.m, x.joined, x.id).first();
      rows.push({ n: above.c + 1, name: x.name, p: x.p, m: x.m, r: x.r, at: x.at, you: true });
    }
  }
  return rows;
}

async function race(db, w, r, id){
  const got = (await db.prepare('SELECT weeks.id AS id, name, weeks.p AS p, weeks.at AS at FROM weeks JOIN players ON players.id = weeks.id WHERE w = ? AND weeks.r = ? AND weeks.p > 0 ORDER BY weeks.p DESC, weeks.at LIMIT ?').bind(w, r, TOP).all()).results;
  return got.map(x => ({ name: x.name, p: x.p, at: x.at, you: x.id === id }));
}
async function answer(db, id, k, now){
  const out = { rows: await board(db, id) };
  if (goodWeek(k, now)){ out.week = await race(db, k.w, k.r, id); if (Number.isInteger(k.lr) && num(k.lr, 0, 9)) out.was = await race(db, k.w - 1, k.lr, id); }
  return reply(out);
}

export default {
  async fetch(req, env){
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEAD });
    if (req.method !== 'POST') return reply({ error: 'post only' }, 405);
    let b; try { const t = await req.text(); if (t.length > PART) return reply({ error: 'too long' }, 413); b = JSON.parse(t); if (t.length > 1000 && !(b && b.do === 'put')) return reply({ error: 'too long' }, 413); } catch (e) { return reply({ error: 'bad request' }, 400); }
    if (!b || typeof b !== 'object') return reply({ error: 'bad request' }, 400);
    const db = env.DB, now = Date.now();
    try {
      if (WHO.includes(b.do)) return await account(env, req, b, now);
      if (b.do === 'look') return await answer(db, goodId(b.id) ? b.id : null, b.wk, now);
      if (!goodId(b.id)) return reply({ error: 'bad request' }, 400);
      if (b.do === 'leave'){ await db.prepare('DELETE FROM weeks WHERE id = ?').bind(b.id).run(); await db.prepare('DELETE FROM players WHERE id = ?').bind(b.id).run(); return reply({ rows: await board(db, null) }); }
      if (b.do !== 'save' || !num(b.p, 0, 1e12) || !num(b.m, -1e13, 1e13) || !num(b.r, 0, 9) || !num(b.at, 0, 1e14)) return reply({ error: 'bad request' }, 400);
      const p = Math.floor(b.p), m = Math.round(b.m), r = Math.floor(b.r), at = Math.min(Math.floor(b.at), now);
      const old = await db.prepare('SELECT id FROM players WHERE id = ?').bind(b.id).first();
      if (b.name !== undefined || !old){
        const name = cleanName(b.name);
        if (!name) return reply({ error: old ? 'name' : 'not joined' }, 400);
        const key = name.toLowerCase();
        if (await db.prepare('SELECT 1 AS x FROM players WHERE key = ? AND id <> ?').bind(key, b.id).first()) return reply({ error: 'taken' }, 409);
        if (!old){
          const a = await whose(db, b.s); if (!a || a.board !== b.id) return reply({ error: 'sign in' }, 401);   // since accounts: one player, one place
          if ((await db.prepare('SELECT COUNT(*) AS c FROM players').first()).c >= MAX_PLAYERS) return reply({ error: 'full' }, 403);
          await db.prepare('INSERT INTO players (id, key, name, p, m, r, at, joined) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(b.id, key, name, p, m, r, at, now).run();
        } else await db.prepare('UPDATE players SET key = ?, name = ? WHERE id = ?').bind(key, name, b.id).run();
      }
      // The best game stays: a lower prestige never replaces a higher one, and a late, older report never undoes a newer one.
      if (old) await db.prepare('UPDATE players SET m = CASE WHEN ?1 > p OR (?1 = p AND ?4 >= at) THEN ?2 ELSE m END, r = CASE WHEN ?1 >= p THEN ?3 ELSE r END, p = MAX(p, ?1), at = MAX(at, ?4) WHERE id = ?5').bind(p, m, r, at, b.id).run();
      // this week's race: it only ever goes up, the level it started at stays, and weeks long past are cleared away
      if (goodWeek(b.wk, now) && num(b.wk.p, 1, 1e12)){
        await db.prepare('INSERT INTO weeks (id, w, r, p, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (id, w) DO UPDATE SET p = MAX(p, ?4), at = MAX(at, ?5)').bind(b.id, b.wk.w, b.wk.r, Math.floor(b.wk.p), at).run();
        if (Math.random() < .02) await db.prepare('DELETE FROM weeks WHERE w < ?').bind(weekOf(now) - 8).run();
      }
      return await answer(db, b.id, b.wk, now);
    } catch (e) {
      if (/UNIQUE/i.test(String(e && e.message))) return reply({ error: 'taken' }, 409);   // two people took one name at the same moment
      return reply({ error: 'server' }, 500);
    }
  },
};
