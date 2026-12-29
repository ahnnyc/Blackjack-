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

-- Accounts (Mike, 2026-12-29: "I should just have one account"): one email, one player, the same game on every device.
CREATE TABLE IF NOT EXISTS accounts (
  email TEXT PRIMARY KEY,
  board TEXT NOT NULL UNIQUE,      -- their code in players and weeks, the same on every device
  swapped INTEGER NOT NULL DEFAULT 0,   -- 1 once they've put another device's game in place of the account's: allowed once
  joined INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, hash TEXT NOT NULL, exp INTEGER NOT NULL, tries INTEGER NOT NULL, sent INTEGER NOT NULL, n INTEGER NOT NULL, since INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, email TEXT NOT NULL, at INTEGER NOT NULL);   -- a device that's signed in; only a fingerprint of its key
CREATE INDEX IF NOT EXISTS sessions_email ON sessions (email);
CREATE TABLE IF NOT EXISTS games (email TEXT PRIMARY KEY, ver INTEGER NOT NULL, push TEXT NOT NULL, sealed TEXT NOT NULL, n INTEGER NOT NULL, meta TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS hands (email TEXT NOT NULL, f INTEGER NOT NULL, t TEXT NOT NULL, PRIMARY KEY (email, f));   -- hands played, from number f on
CREATE TABLE IF NOT EXISTS mails (day INTEGER PRIMARY KEY, n INTEGER NOT NULL);
