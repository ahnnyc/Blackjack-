// The online home of the leaderboard (Mike, 2026-12-27). A Cloudflare Worker with one D1 database, bound as DB (schema.sql).
// One address, POST only, the body is JSON sent as plain text (so a phone needs no extra permission request first):
//   { do:'look', id? }                  the board
//   { do:'save', id, name?, p, m, r, at }  join (with a name), or bring a player's score up to date
//   { do:'leave', id }                  take a player off, everything about them deleted
// id is a long random code made on the player's phone. It is what proves a row is theirs, so it is never sent to anyone else.
const TOP = 100, MAX_PLAYERS = 5000;
const HEAD = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEAD });
const goodId = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export const cleanName = t => typeof t !== 'string' ? '' : [...t.normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();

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

export default {
  async fetch(req, env){
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEAD });
    if (req.method !== 'POST') return reply({ error: 'post only' }, 405);
    let b; try { const t = await req.text(); if (t.length > 1000) return reply({ error: 'too long' }, 413); b = JSON.parse(t); } catch (e) { return reply({ error: 'bad request' }, 400); }
    if (!b || typeof b !== 'object') return reply({ error: 'bad request' }, 400);
    const db = env.DB, now = Date.now();
    try {
      if (b.do === 'look') return reply({ rows: await board(db, goodId(b.id) ? b.id : null) });
      if (!goodId(b.id)) return reply({ error: 'bad request' }, 400);
      if (b.do === 'leave'){ await db.prepare('DELETE FROM players WHERE id = ?').bind(b.id).run(); return reply({ rows: await board(db, null) }); }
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
      return reply({ rows: await board(db, b.id) });
    } catch (e) {
      if (/UNIQUE/i.test(String(e && e.message))) return reply({ error: 'taken' }, 409);   // two people took one name at the same moment
      return reply({ error: 'server' }, 500);
    }
  },
};
