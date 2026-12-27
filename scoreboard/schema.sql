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
