CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,        -- the phone's own secret code, never shown
  key TEXT NOT NULL UNIQUE,   -- the name in lower case, so no two players share one
  name TEXT NOT NULL,
  p INTEGER NOT NULL,         -- prestige points of their best game
  m INTEGER NOT NULL,         -- that game's chips minus debts, whole dollars
  r INTEGER NOT NULL,         -- rank, 0 Guppy to 6 Super Whale
  at INTEGER NOT NULL,        -- when they last played a hand
  joined INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS players_order ON players (p DESC, m DESC);

-- The weekly race (Mike, 2026-12-29): what each player has earned since Monday, among those who started the week at the same level.
CREATE TABLE IF NOT EXISTS weeks (
  id TEXT NOT NULL,           -- the same secret code as in players
  w INTEGER NOT NULL,         -- which week (weekOf in the game)
  r INTEGER NOT NULL,         -- the level they started the week at, 0 Guppy to 9 Moby Dick
  p INTEGER NOT NULL,         -- reputation earned that week
  at INTEGER NOT NULL,        -- when they last played a hand
  PRIMARY KEY (id, w)
);
CREATE INDEX IF NOT EXISTS weeks_order ON weeks (w, r, p DESC);
