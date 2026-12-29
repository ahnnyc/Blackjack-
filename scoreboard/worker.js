// The online home of the leaderboard (Mike, 2026-12-27). A Cloudflare Worker with one D1 database, bound as DB (schema.sql).
// One address, POST only, the body is JSON sent as plain text (so a phone needs no extra permission request first):
//   { do:'look', id? }                  the board
//   { do:'save', id, name?, p, m, r, at }  join (with a name), or bring a player's score up to date
//   { do:'leave', id }                  take a player off, everything about them deleted
// The weekly race (Mike, 2026-12-29): look and save may carry wk:{ w, r, lr?, p? }: which week, the level they started it at, the
// level they started last week at, and (save only) what they've earned this week. The answer then also has week: this week's race
// at that level, and was: how last week's ended.
// id is a long random code made on the player's phone. It is what proves a row is theirs, so it is never sent to anyone else.
const TOP = 100, MAX_PLAYERS = 5000;
const HEAD = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEAD });
const goodId = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const weekOf = t => Math.floor(((t - 5 * 36e5) / 864e5 - 4) / 7);   // the same as in the game: a new week as Monday starts, Eastern
const goodWeek = (k, now) => k && typeof k === 'object' && Number.isInteger(k.w) && Math.abs(k.w - weekOf(now)) <= 1 && Number.isInteger(k.r) && num(k.r, 0, 9);
const cleanName = t => typeof t !== 'string' ? '' : [...t.normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();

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
    let b; try { const t = await req.text(); if (t.length > 1000) return reply({ error: 'too long' }, 413); b = JSON.parse(t); } catch (e) { return reply({ error: 'bad request' }, 400); }
    if (!b || typeof b !== 'object') return reply({ error: 'bad request' }, 400);
    const db = env.DB, now = Date.now();
    try {
      if (b.do === 'look') return await answer(db, goodId(b.id) ? b.id : null, b.wk, now);
      if (!goodId(b.id)) return reply({ error: 'bad request' }, 400);
      if (b.do === 'leave'){ await db.prepare('DELETE FROM weeks WHERE id = ?').bind(b.id).run(); await db.prepare('DELETE FROM players WHERE id = ?').bind(b.id).run(); return reply({ rows: await board(db, null) }); }
      if (b.do !== 'save' || !num(b.p, 0, 1e12) || !num(b.m, -1e13, 1e13) || !num(b.r, 0, 6) || !num(b.at, 0, 1e14)) return reply({ error: 'bad request' }, 400);
      const p = Math.floor(b.p), m = Math.round(b.m), r = Math.floor(b.r), at = Math.min(Math.floor(b.at), now);
      const old = await db.prepare('SELECT id FROM players WHERE id = ?').bind(b.id).first();
      if (b.name !== undefined || !old){
        const name = cleanName(b.name);
        if (!name) return reply({ error: old ? 'name' : 'not joined' }, 400);
        const key = name.toLowerCase();
        if (await db.prepare('SELECT 1 AS x FROM players WHERE key = ? AND id <> ?').bind(key, b.id).first()) return reply({ error: 'taken' }, 409);
        if (!old){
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
